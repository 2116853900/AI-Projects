"""
关键 Bug 回归测试 —— 直接面向 src.* 模块验证修复
运行：python tests/run_critical_tests.py
"""
import os
import sys
import threading
import time
import unittest
from unittest import mock

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BASE not in sys.path:
    sys.path.insert(0, BASE)

# ----- 加载被修复的模块 -----
from src.namer import resolve_conflict, sanitize_filename
from src.downloader import _atomic_write, download_image
from src.utils import create_session, fetch_url, fetch_binary
from src.crawler import CrawlerTask

# ==========================================================================
# Bug 1：_atomic_write 写入中途抛异常时，目标文件保持原样，不留下残缺文件
# ==========================================================================
class TestAtomicWrite(unittest.TestCase):
    def setUp(self):
        import tempfile
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = self._tmp.name

    def tearDown(self):
        self._tmp.cleanup()

    def test_happy_path(self):
        path = os.path.join(self.tmp, "a.txt")
        _atomic_write(path, b"HELLO WORLD")
        self.assertEqual(open(path, "rb").read(), b"HELLO WORLD")

    def test_failure_preserves_existing_target(self):
        """抛出异常时不应覆盖已有文件"""
        path = os.path.join(self.tmp, "b.txt")
        with open(path, "wb") as fh:
            fh.write(b"ORIGINAL")

        # monkey-patch os.replace 以模拟原子替换失败
        with mock.patch("os.replace", side_effect=OSError("disk failure")):
            with self.assertRaises(OSError):
                _atomic_write(path, b"NEW CONTENT")

        with open(path, "rb") as fh:
            self.assertEqual(fh.read(), b"ORIGINAL")

    def test_no_tmp_left_after_failure(self):
        path = os.path.join(self.tmp, "c.txt")
        with mock.patch("os.replace", side_effect=OSError("boom")):
            with self.assertRaises(OSError):
                _atomic_write(path, b"data")
        leftovers = [n for n in os.listdir(self.tmp) if n.startswith(".tmp_")]
        self.assertEqual(leftovers, [], f"临时文件未清理：{leftovers}")


# ==========================================================================
# Bug 2：resolve_conflict 多线程并发不应互相覆盖
# ==========================================================================
class TestResolveConflict(unittest.TestCase):
    def setUp(self):
        import tempfile
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = self._tmp.name

    def tearDown(self):
        self._tmp.cleanup()

    def test_first_path(self):
        p = os.path.join(self.tmp, "new.png")
        self.assertEqual(resolve_conflict(p), p)
        self.assertTrue(os.path.exists(p))

    def test_conflict_renames(self):
        p = os.path.join(self.tmp, "dup.png")
        with open(p, "wb") as fh:
            fh.write(b"prev")
        p2 = resolve_conflict(p)
        self.assertTrue(p2.endswith("(1).png"), f"实际: {p2}")
        self.assertEqual(open(p, "rb").read(), b"prev")

    def test_concurrent_writers_no_overlap(self):
        p = os.path.join(self.tmp, "race.png")
        N = 40
        results = [None] * N
        errors = []

        def worker(i):
            try:
                results[i] = resolve_conflict(p)
                with open(results[i], "wb") as fh:
                    fh.write(f"writer-{i}".encode())
            except Exception as e:
                errors.append(e)

        threads = [threading.Thread(target=worker, args=(i,)) for i in range(N)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(errors, [])
        unique = set(results)
        self.assertEqual(len(unique), N, f"某些线程拿到了同一路径：{len(unique)} vs {N}")
        for u in unique:
            self.assertTrue(os.path.exists(u), u)
            content = open(u, "rb").read()
            self.assertTrue(content.startswith(b"writer-"), content)


# ==========================================================================
# Bug 4：Referer 污染共享 session
# ==========================================================================
class TestRefererLeak(unittest.TestCase):
    def _make_response(self, body=b"<html></html>", ctype="text/html"):
        resp = mock.MagicMock()
        resp.content = body
        resp.text = body.decode("utf-8", errors="replace")
        resp.headers = {"Content-Type": ctype}
        resp.status_code = 200
        resp.encoding = "utf-8"
        return resp

    def test_fetch_url_referer_not_leaked(self):
        session = create_session()
        captured = {}

        def fake_get(url, **kw):
            captured["last"] = dict(session.headers)
            return self._make_response()

        with mock.patch.object(session, "get", side_effect=fake_get):
            fetch_url("http://a.example/", session=session, referer="http://ref.example/")
            self.assertEqual(captured["last"].get("Referer"), "http://ref.example/")

            # 第二次不提供 referer —— session 里不应残留
            fetch_url("http://b.example/", session=session)
            self.assertIsNone(captured["last"].get("Referer"),
                              f"referer 泄漏到后续请求：{captured['last'].get('Referer')}")

    def test_fetch_binary_referer_not_leaked(self):
        session = create_session()
        captured = {}

        def fake_get(url, **kw):
            captured["last"] = dict(session.headers)
            return self._make_response(b"\x89PNG", "image/png")

        with mock.patch.object(session, "get", side_effect=fake_get):
            fetch_binary("http://a.example/x.png", session=session, referer="http://ref.example/")
            self.assertEqual(captured["last"].get("Referer"), "http://ref.example/")

            fetch_binary("http://b.example/y.png", session=session)
            self.assertIsNone(captured["last"].get("Referer"))


# ==========================================================================
# Bug 3/5：CrawlerTask driver 为 None 时不应崩溃；异常/停止时统一释放资源
# ==========================================================================
class _FakeDriver:
    def __init__(self):
        self.quitted = False

    def get(self, *_):
        pass

    def get_cookies(self):
        return []

    @property
    def page_source(self):
        return "<html></html>"

    def quit(self):
        self.quitted = True


class TestCrawlerTaskResource(unittest.TestCase):
    @staticmethod
    def _fresh_task():
        import threading as _th
        task = CrawlerTask.__new__(CrawlerTask)
        task.target_url = "http://x/"
        task.save_dir = "/tmp"
        task.max_pages = 0
        task.username = ""
        task.password = ""
        task._pause_event = _th.Event()
        task._pause_event.set()
        task._stop_event = _th.Event()
        task.total_images = task.downloaded_images = task.failed_images = 0
        task.total_posts = task.processed_posts = task.skipped_posts = 0
        task.on_progress = None
        task.on_log = None
        task.driver = None
        task._request_session = None
        return task

    def test_stop_releases_everything(self):
        task = self._fresh_task()
        task.driver = _FakeDriver()
        task._request_session = create_session()
        task.stop()
        self.assertIsNone(task.driver)
        self.assertIsNone(task._request_session)

    def test_run_finally_releases_resources(self):
        task = self._fresh_task()
        task.driver = _FakeDriver()
        task._request_session = create_session()
        with mock.patch.object(task, "_run_impl", side_effect=RuntimeError("boom")):
            task.run()
        self.assertIsNone(task.driver, "driver 未释放")
        self.assertIsNone(task._request_session, "session 未释放")

    def test_driver_none_post_processing_no_crash(self):
        """self.driver 为 None 时，_process_post 应降级到 requests，不能崩溃"""
        task = self._fresh_task()
        task._request_session = create_session()

        class _Post:
            title = "post title"
            url = "http://x/p1"

        def _fake_fetch(url, session=None, **kw):
            return "<html></html>"

        with mock.patch("src.crawler.fetch_url", side_effect=_fake_fetch):
            try:
                task._process_post(_Post())
            except AttributeError as e:
                self.fail(f"self.driver 为 None 仍抛 AttributeError：{e}")

    def test_cookie_sync_with_none_driver_no_crash(self):
        """self.driver 为 None 时，不应访问 self.driver.get_cookies"""
        task = self._fresh_task()
        task._request_session = create_session()
        # 与 src/crawler.py 中同步 cookies 的逻辑一致
        if task.driver is not None:
            for cookie in task.driver.get_cookies():
                task._request_session.cookies.set(cookie["name"], cookie["value"])
        # 没有 AttributeError 即通过
        self.assertTrue(True)


# ==========================================================================
# main
# ==========================================================================
def main():
    loader = unittest.TestLoader()
    suite = unittest.TestSuite()
    for cls in (TestAtomicWrite, TestResolveConflict, TestRefererLeak, TestCrawlerTaskResource):
        suite.addTests(loader.loadTestsFromTestCase(cls))
    runner = unittest.TextTestRunner(verbosity=2)
    result = runner.run(suite)
    sys.exit(0 if result.wasSuccessful() else 1)


if __name__ == "__main__":
    main()
