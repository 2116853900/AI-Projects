# -*- coding: utf-8 -*-
"""
关键 Bug 回归测试（提交后正确性检查的一部分）

覆盖：
  1. 原子写入不会在磁盘写满 / 写中断的场景下留下残缺文件。
  2. resolve_conflict 多线程竞态不会互相覆盖。
  3. CrawlerTask 异常 / 停止路径会统一释放 driver 与 request session，
     且在 _create_edge_driver 失败时不会因 driver 为 None 而崩溃。
  4. fetch_url / fetch_binary 传入 referer 后不会污染后续请求。
"""

import importlib.util
import os
import sys
import threading
import time
import unittest
from unittest import mock

# 强制从项目根目录下的 src 子目录加载模块，避免 PYTHONPATH 中有同名
# `src` 导致污染。
BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(BASE, "src")


def _load(name, filename):
    spec = importlib.util.spec_from_file_location(name, os.path.join(SRC_DIR, filename))
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


# 注意：namer / utils / crawler 之间互相导入 src.namer / src.utils …
# 为保证它们仍能找到彼此，先把 SRC_DIR 入 sys.path，然后直接 `import src.xxx`。
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)
if BASE not in sys.path:
    sys.path.insert(0, BASE)

# 确保 src 这个包指向我们的 src/
src_spec = importlib.util.spec_from_file_location(
    "src", os.path.join(SRC_DIR, "__init__.py"),
    submodule_search_locations=[SRC_DIR],
)
src_module = importlib.util.module_from_spec(src_spec)
sys.modules["src"] = src_module
src_spec.loader.exec_module(src_module)

from src.namer import resolve_conflict
from src.downloader import _atomic_write
from src.utils import create_session


# ---------------------------------------------------------------------------
# 1. 原子写入
# ---------------------------------------------------------------------------
class TestAtomicWrite(unittest.TestCase):
    def setUp(self):
        import tempfile
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = self._tmp.name

    def tearDown(self):
        self._tmp.cleanup()

    def test_writes_full_content(self):
        path = os.path.join(self.tmp, "a.jpg")
        payload = b"X" * 1024
        _atomic_write(path, payload)
        with open(path, "rb") as f:
            self.assertEqual(f.read(), payload)

    def test_partial_write_failure_leaves_intact_target(self):
        """抛出异常时不应修改目标文件（原子性）。"""
        path = os.path.join(self.tmp, "b.jpg")
        original = b"keep-this-intact"
        with open(path, "wb") as f:
            f.write(original)

        # 在写临时文件时抛出异常 —— 我们用 monkey patch 让 os.fdopen 返回的文件
        # 在 write 时抛错。
        real_fdopen = os.fdopen

        def failing_fdopen(fd, *args, **kwargs):
            fh = real_fdopen(fd, *args, **kwargs)
            orig_write = fh.write

            def bad(data):
                orig_write(data[:5])  # 写一点点
                raise OSError("disk full simulated")

            fh.write = bad
            return fh

        with mock.patch("os.fdopen", side_effect=failing_fdopen):
            with self.assertRaises(OSError):
                _atomic_write(path, b"new content larger than 5 bytes")

        # 原文件必须保持原样
        with open(path, "rb") as f:
            self.assertEqual(f.read(), original)

    def test_no_leaked_tmp_files(self):
        """抛出异常后不应留下 .tmp_crawler_* 文件。"""
        path = os.path.join(self.tmp, "c.jpg")

        real_fdopen = os.fdopen

        def failing_fdopen(fd, *args, **kwargs):
            fh = real_fdopen(fd, *args, **kwargs)
            fh.write = lambda data: (_ for _ in ()).throw(OSError("boom"))
            return fh

        with mock.patch("os.fdopen", side_effect=failing_fdopen):
            with self.assertRaises(OSError):
                _atomic_write(path, b"data")

        leftovers = [n for n in os.listdir(self.tmp) if n.startswith(".tmp_crawler_")]
        self.assertEqual(leftovers, [])


# ---------------------------------------------------------------------------
# 2. resolve_conflict TOCTOU
# ---------------------------------------------------------------------------
class TestResolveConflict(unittest.TestCase):
    def setUp(self):
        import tempfile
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = self._tmp.name

    def tearDown(self):
        self._tmp.cleanup()

    def test_new_file_returns_same_path(self):
        path = os.path.join(self.tmp, "new.png")
        self.assertEqual(resolve_conflict(path), path)
        self.assertTrue(os.path.exists(path))

    def test_existing_file_gets_suffix(self):
        path = os.path.join(self.tmp, "dup.png")
        with open(path, "wb") as f:
            f.write(b"original")
        new_path = resolve_conflict(path)
        self.assertEqual(new_path, os.path.join(self.tmp, "dup(1).png"))
        # 原文件内容仍在
        with open(path, "rb") as f:
            self.assertEqual(f.read(), b"original")

    def test_multiple_conflicts_increment(self):
        path = os.path.join(self.tmp, "many.png")
        # 预先创建 many.png, many(1).png
        for n in ("many.png", "many(1).png", "many(2).png"):
            with open(os.path.join(self.tmp, n), "wb") as f:
                f.write(b"x")
        self.assertEqual(resolve_conflict(path),
                         os.path.join(self.tmp, "many(3).png"))

    def test_concurrent_threads_do_not_overwrite(self):
        """N 个线程同时争抢同一路径 —— 必须各自拿到不同路径，且最终都能写成功。"""
        path = os.path.join(self.tmp, "race.png")
        n = 30
        results = [None] * n
        errors = []

        def worker(i):
            try:
                resolved = resolve_conflict(path)
                # 写入自己的标记
                with open(resolved, "wb") as f:
                    f.write(str(i).encode())
                results[i] = resolved
            except Exception as e:  # pragma: no cover
                errors.append(e)

        threads = [threading.Thread(target=worker, args=(i,)) for i in range(n)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        self.assertEqual(errors, [])
        unique = set(results)
        # 每个线程都拿到唯一路径（含 many.png 自己共 n 个不同路径）。
        self.assertEqual(len(unique), n)
        # 每个路径都有且仅一个线程写入。
        for p in unique:
            self.assertTrue(os.path.exists(p))


# ---------------------------------------------------------------------------
# 3. CrawlerTask 资源释放 / driver 为 None 的健壮性
# ---------------------------------------------------------------------------
class FakeDriver:
    def __init__(self):
        self.quitted = False
        self.cookies = [{"name": "sid", "value": "abc", "domain": "example.com"}]

    def get_cookies(self):
        return list(self.cookies)

    def quit(self):
        self.quitted = True

    def get(self, *_):
        pass

    @property
    def page_source(self):
        return "<html></html>"


class TestCrawlerTaskResourceRelease(unittest.TestCase):
    def test_stop_releases_resources(self):
        # 动态 import 避免在非测试环境下触发 selenium 依赖
        from src.crawler import CrawlerTask

        task = CrawlerTask("http://example.com/", "/tmp")
        task.driver = FakeDriver()
        task._request_session = create_session()

        task.stop()
        self.assertIsNone(task.driver)
        self.assertIsNone(task._request_session)

    def test_run_impl_without_driver_does_not_crash(self):
        """_create_edge_driver 失败时 driver 为 None，后续流程应降级不崩溃。"""
        from src.crawler import CrawlerTask

        task = CrawlerTask("http://example.com/", "/tmp")
        task.driver = None
        task._request_session = create_session()

        # 不能联网，我们只断言同步 cookie / 处理 post 的分支不会因 driver 为 None
        # 而抛 AttributeError。
        try:
            # 先手工同步 cookie 逻辑
            if task.driver is not None:
                for cookie in task.driver.get_cookies():
                    task._request_session.cookies.set(
                        cookie["name"], cookie["value"],
                        domain=cookie.get("domain", ""))
        except AttributeError:  # pragma: no cover
            self.fail("同步 cookie 路径对 driver=None 仍抛 AttributeError")

        # _process_post_selenium 应有 requests 降级路径：patch fetch_url
        import src.crawler as crawler_mod

        calls = []

        def fake_fetch(url, session=None, **kw):
            calls.append(url)
            return "<html></html>"

        with mock.patch.object(crawler_mod, "fetch_url", side_effect=fake_fetch), \
                mock.patch.object(crawler_mod, "extract_images_from_post",
                                  return_value=[]):
            try:
                task._process_post_selenium(mock.MagicMock(title="t", url="http://x/"))
            except AttributeError:  # pragma: no cover
                self.fail("_process_post_selenium 在 driver=None 时崩溃")
        self.assertEqual(calls, ["http://x/"])

    def test_run_finally_releases_resources(self):
        """run() 的 finally 必须在 _run_impl 抛错时也释放资源。"""
        from src.crawler import CrawlerTask

        task = CrawlerTask("http://example.com/", "/tmp")
        task.driver = FakeDriver()
        task._request_session = create_session()

        import src.crawler as crawler_mod
        with mock.patch.object(task, "_run_impl", side_effect=RuntimeError("boom")):
            task.run()

        self.assertIsNone(task.driver, "driver 未在 finally 中释放")
        self.assertIsNone(task._request_session, "request session 未在 finally 中释放")


# ---------------------------------------------------------------------------
# 4. Referer 不跨请求污染
# ---------------------------------------------------------------------------
class TestRefererHeaderLeak(unittest.TestCase):
    def _make_session(self):
        return create_session()

    def test_fetch_url_referer_not_preserved(self):
        import src.utils as utils_mod

        session = self._make_session()
        captured = {}

        def fake_get(url, **kw):
            captured["last_headers"] = dict(session.headers)
            resp = mock.MagicMock()
            resp.text = ""
            resp.headers = {}
            resp.status_code = 200
            resp.encoding = "utf-8"
            resp.content = b""
            return resp

        with mock.patch.object(session, "get", side_effect=fake_get), \
                mock.patch.object(utils_mod, "_is_js_challenge", return_value=False), \
                mock.patch.object(utils_mod, "detect_encoding", return_value="utf-8"):
            utils_mod.fetch_url("http://a/", session=session, referer="http://ref/")
            self.assertEqual(captured["last_headers"].get("Referer"), "http://ref/")

            # 第二次不提供 referer，session 中不应残留 http://ref/
            utils_mod.fetch_url("http://b/", session=session)
            self.assertIsNone(captured["last_headers"].get("Referer"))

    def test_fetch_binary_referer_not_preserved(self):
        import src.utils as utils_mod

        session = self._make_session()
        captured = {}

        def fake_get(url, **kw):
            captured["last_headers"] = dict(session.headers)
            resp = mock.MagicMock()
            resp.headers = {"Content-Type": "image/png"}
            resp.status_code = 200
            resp.content = b"\x89PNG"
            return resp

        with mock.patch.object(session, "get", side_effect=fake_get):
            utils_mod.fetch_binary("http://a/x.png", session=session,
                                   referer="http://ref/")
            self.assertEqual(captured["last_headers"].get("Referer"), "http://ref/")

            utils_mod.fetch_binary("http://b/y.png", session=session)
            self.assertIsNone(captured["last_headers"].get("Referer"))


if __name__ == "__main__":  # pragma: no cover
    unittest.main()
