# -*- coding: utf-8 -*-
"""
反爬与网络请求工具模块
提供随机 UA、延时、重试、编码检测、HTTP 请求、Discuz 登录等功能
"""
import random
import time
import re
import logging
from urllib.parse import urljoin

import requests
import chardet
from bs4 import BeautifulSoup

from src.config import (
    USER_AGENTS, REQUEST_TIMEOUT, MAX_RETRIES, RETRY_BASE_DELAY,
    DELAY_MIN, DELAY_MAX, COMMON_CHINESE_ENCODINGS,
)

logger = logging.getLogger("crawler")


def get_random_ua():
    return random.choice(USER_AGENTS)


def random_delay(min_s=None, max_s=None):
    if min_s is None:
        min_s = DELAY_MIN
    if max_s is None:
        max_s = DELAY_MAX
    delay = random.uniform(min_s, max_s)
    time.sleep(delay)
    return delay


def detect_encoding(response):
    content_type = response.headers.get("Content-Type", "")
    match = re.search(r'charset\s*=\s*([^\s;]+)', content_type, re.IGNORECASE)
    if match:
        encoding = match.group(1).strip().lower()
        if encoding.replace("-", "") in ["utf8", "gbk", "gb2312", "gb18030", "big5"]:
            return encoding
    raw = response.content[:100000]
    detected = chardet.detect(raw)
    if detected.get("encoding"):
        enc = detected["encoding"].lower()
        if "gb" in enc:
            return "gbk"
        if "big5" in enc:
            return "big5"
        if "utf" in enc:
            return "utf-8"
        return enc
    for enc in COMMON_CHINESE_ENCODINGS:
        try:
            raw.decode(enc)
            return enc
        except (UnicodeDecodeError, LookupError):
            continue
    return response.apparent_encoding or "utf-8"


def create_session():
    session = requests.Session()
    session.headers.update({
        "User-Agent": get_random_ua(),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Accept-Encoding": "gzip, deflate",
        "Connection": "keep-alive",
        "Upgrade-Insecure-Requests": "1",
    })
    return session


def fetch_url(url, session=None, timeout=None, encoding=None, referer=None):
    """
    获取 HTML 页面。

    **关键修复（Referer 跨请求污染）**：
    旧代码 `session.headers["Referer"] = referer` 一旦执行，就会把传入
    的 referer 持久写入共享 session — 后续所有请求都带着错误的 referer，
    轻则触发反爬、重则暴露用户上下文。

    修复：保存进入函数前的 Referer，函数退出（无论成功失败）时还原。
    """
    if session is None:
        session = create_session()
    if timeout is None:
        timeout = REQUEST_TIMEOUT

    # ── 保存进入状态（Referer 可能是 None 或已有字符串）
    previous_referer = session.headers.get("Referer")
    referer_changed = False

    try:
        last_exception = None
        for attempt in range(MAX_RETRIES + 1):
            try:
                session.headers["User-Agent"] = get_random_ua()
                if referer:
                    session.headers["Referer"] = referer
                    referer_changed = True

                response = session.get(url, timeout=timeout, allow_redirects=True)
                response.raise_for_status()

                # ★ JS 挑战检测：返回的是 JS 脚本而非 HTML
                text = response.text
                if _is_js_challenge(text):
                    logger.info("检测到 JS 挑战，尝试解析重定向 URL...")
                    redirect_url = _solve_js_challenge(text, url)
                    if redirect_url:
                        logger.info(f"JS 挑战重定向到: {redirect_url}")
                        session.headers["Referer"] = url
                        referer_changed = True  # 确保 finally 还原 Referer
                        response = session.get(redirect_url, timeout=timeout, allow_redirects=True)
                        response.raise_for_status()
                        text = response.text
                        if _is_js_challenge(text):
                            redirect_url2 = _solve_js_challenge(text, url)
                            if redirect_url2:
                                response = session.get(redirect_url2, timeout=timeout, allow_redirects=True)
                                response.raise_for_status()
                                text = response.text

                if encoding:
                    response.encoding = encoding
                else:
                    response.encoding = detect_encoding(response)
                return text
            except requests.exceptions.Timeout as e:
                last_exception = e
                logger.warning(f"请求超时 (第{attempt + 1}次): {url}")
            except requests.exceptions.ConnectionError as e:
                last_exception = e
                logger.warning(f"连接错误 (第{attempt + 1}次): {url}")
            except requests.exceptions.HTTPError as e:
                last_exception = e
                if e.response is not None and 400 <= e.response.status_code < 500:
                    raise
                logger.warning(f"HTTP错误 (第{attempt + 1}次): {url}")
            except Exception as e:
                last_exception = e
                logger.warning(f"请求异常 (第{attempt + 1}次): {url} - {e}")
            if attempt < MAX_RETRIES:
                delay = RETRY_BASE_DELAY * (2 ** attempt)
                logger.info(f"等待 {delay:.1f} 秒后重试...")
                time.sleep(delay)
        raise last_exception or RuntimeError(f"请求失败，已重试 {MAX_RETRIES} 次: {url}")
    finally:
        # ── 还原进入函数前的 Referer
        if referer_changed:
            if previous_referer is None:
                session.headers.pop("Referer", None)
            else:
                session.headers["Referer"] = previous_referer


# ==================== JS 挑战检测与解析 ====================

def _is_js_challenge(text):
    """检测页面是否为 JS 反爬挑战（供 fetch_url 和 crawler 共用）
    
    支持多种格式：
    1. <script>location.href=...  (Discuz 标准挑战)
    2. <html><head><script>...location...  (Cloudflare 等)
    3. <meta http-equiv="refresh"  (meta 刷新跳转)
    4. 极短页面  (< 50 字符)
    5. 极短页面但无实际内容 (< 300 字符且有 location 操作)
    6. Discuz 混淆挑战：变量 = location + 'assign'/'href'/'replace' 模式
    """
    if not text or len(text) < 50:
        return True
    stripped = text.strip()
    check_text = stripped[:800]

    # 1. 以 <script> 开头且包含 location 跳转
    if check_text.startswith("<script") and "location." in check_text[:300]:
        return True

    # 2. 通用 JS 挑战：有 <script> 且有 location/cookie/challenge 操作
    has_script = "<script" in check_text
    has_location = "location." in check_text or "location=" in check_text
    has_cookie = "document.cookie" in check_text
    has_jschl = "jschl" in check_text or "challenge" in check_text.lower()
    if has_script and (has_location or has_cookie or has_jschl):
        return True

    # 3. meta 刷新跳转
    if '<meta http-equiv="refresh"' in check_text.lower():
        return True

    # 4. 页面很短但无实际内容
    if len(stripped) < 300:
        if "location." in check_text or "location=" in check_text:
            return True

    # 5. Discuz 混淆挑战：变量 = location + 属性名混淆（'assign'/'replace'/'href'）
    #    模式: _XxX = location; _YyY = 'assign'; _ZzZ = 'href';
    if has_script:
        has_bare_location = bool(re.search(r'=\s*location\s*[;,\n\)]', check_text))
        has_assign_str = "'assign'" in check_text or "'replace'" in check_text or "'href'" in check_text
        has_getname = "getName" in check_text
        # Discuz 反调试模式: function X(){'return X';return '...';}
        has_return_self = "'return " in check_text and "return '" in check_text
        if has_bare_location and has_assign_str:
            return True
        if has_assign_str and has_getname:
            return True
        if has_assign_str and has_return_self:
            return True

    # 6. Discuz 混淆挑战（无 'assign'/'replace'/'href' 的变体）
    #    特征：以 <script 开头，含 'return X' 自引用 + return 'x' 单字符返回
    #    或含 getName 反调试模式（这两种是 Discuz X3.5 混淆的核心特征）
    if check_text.startswith("<script"):
        has_return_self = "'return " in check_text[:300]
        has_return_char = "return '" in check_text[:300]
        has_getname = "getName" in check_text[:300]
        if has_return_self and has_return_char:
            return True
        if has_getname and has_return_self:
            return True
        if has_getname and "getName.caller" in check_text[:300]:
            return True

    return False


def _solve_js_challenge(js_text, current_url):
    """
    解析 Discuz X3.5 混淆 JS 反爬挑战，提取重定向目标 URL
    """
    from urllib.parse import urljoin

    symbol_map = {}

    def _add(k, v):
        k = k.strip()
        if k and k not in symbol_map:
            symbol_map[k] = v

    for m in re.finditer(r"([a-zA-Z_$]\w+)\s*=\s*['\"]([^'\"]*?)['\"]\s*[;,\n\)]", js_text):
        _add(m.group(1), m.group(2))

    for m in re.finditer(r"function\s+([a-zA-Z_$]\w+)\s*\([^)]*\)\s*\{[^}]*?return\s+'([^']+)'[;\}]", js_text):
        _add(m.group(1), m.group(2))

    for m in re.finditer(r"([a-zA-Z_$]\w+)\s*=\s*function\s*\(\s*\)\s*\{[^}]*?return\s+'([^']+)'[;\}]", js_text):
        _add(m.group(1), m.group(2))

    for m in re.finditer(r"function\s+(_[a-zA-Z_$]\w*)\s*\(\s*\)\s*\{[^}]*?return\s+'([^']+)'[;\}]", js_text):
        _add(m.group(1), m.group(2))

    identity_names = set()
    for m in re.finditer(r"function\s+([a-zA-Z_$]\w+)\s*\(\s*([a-zA-Z_$]\w+)\s*\)\s*\{[^}]*?return\s+\2\s*[;\}]", js_text):
        identity_names.add(m.group(1))
    for m in re.finditer(r"function\s+([a-zA-Z_$]\w+)\s*\(\s*([a-zA-Z_$]\w+)\s*\)\s*\{[^}]*?return\s+_\w*\s*\(\s*\2\s*\)\s*[;\}]", js_text):
        identity_names.add(m.group(1))

    # ── 找到 location.* 调用 ──
    location_var = None
    assign_var = None
    for m in re.finditer(r"([a-zA-Z_$]\w+)\s*=\s*location\s*;", js_text):
        location_var = m.group(1)
    for m in re.finditer(r"([a-zA-Z_$]\w+)\s*=\s*'(assign|replace)'\s*;", js_text):
        assign_var = m.group(1)

    assign_match = None
    for pat in [
        r"location\.(?:assign|replace)\s*\((.+?)\)\s*[;}]",
        r"location\.href\s*=\s*(.+?)\s*[;}]",
        r"location\s*=\s*(.+?)\s*[;}]",
    ]:
        assign_match = re.search(pat, js_text, re.DOTALL)
        if assign_match:
            break

    if not assign_match and location_var and assign_var:
        pat = re.escape(location_var) + r'\s*\[\s*' + re.escape(assign_var) + r'\s*\]\s*\((.+?)\)\s*[;}]'
        assign_match = re.search(pat, js_text, re.DOTALL)

    if not assign_match:
        assign_match = re.search(r"location\s*\.\s*(?:replace|assign)\s*\((.+?)\)\s*[;}]", js_text, re.DOTALL)

    if not assign_match:
        return None

    expr = assign_match.group(1)
    parts = [p.strip() for p in re.split(r'\s*\+\s*', expr)]

    anon_vals = []
    for m in re.finditer(
        r"\(function\(\w*\)\s*\{[^}]*?return\s+(?:(?:function\(\w*\)\{[^}]*?return\s+['\"]([^'\"]+)['\"]|['\"]?([^'\"]+)['\"]?)\s*[;\}])",
        expr
    ):
        val = m.group(1) or m.group(2)
        if val:
            anon_vals.append(val)

    all_anon = re.findall(r"\(function\(\w*\)\s*\{[^}]*?return\s+['\"]([^'\"]+)['\"]", js_text)
    anon_vals2 = [v for v in all_anon if len(v) < 30]

    result_parts = []
    anon_idx = anon2_idx = 0

    for part in parts:
        if not part:
            continue
        if part.startswith("(function"):
            if anon_idx < len(anon_vals):
                result_parts.append(anon_vals[anon_idx])
                anon_idx += 1
            elif anon2_idx < len(anon_vals2):
                result_parts.append(anon_vals2[anon2_idx])
                anon2_idx += 1
            continue
        m = re.match(r"^'([^']*)'$", part)
        if m:
            result_parts.append(m.group(1))
            continue
        if part in symbol_map:
            result_parts.append(symbol_map[part])
            continue
        m = re.match(r"^([a-zA-Z_$]\w+)\(\)$", part)
        if m and m.group(1) in symbol_map:
            result_parts.append(symbol_map[m.group(1)])
            continue
        m = re.match(r"^([a-zA-Z_$]\w+)\('([^']*)'\)$", part)
        if m:
            fname, arg = m.group(1), m.group(2)
            if fname in identity_names:
                result_parts.append(arg)
            elif fname in symbol_map:
                result_parts.append(symbol_map[fname])
            continue
        sub = re.split(r'\s*\+\s*', part)
        for s in sub:
            s = s.strip()
            if s in symbol_map:
                result_parts.append(symbol_map[s])
            elif s.startswith("(function") and anon_idx < len(anon_vals):
                result_parts.append(anon_vals[anon_idx]); anon_idx += 1
            elif re.match(r"^'([^']*)'$", s):
                result_parts.append(re.match(r"^'([^']*)'$", s).group(1))

    if result_parts:
        built = "".join(result_parts)
        if built.startswith("http"):
            return built
        return urljoin(current_url, built)

    return None


def fetch_binary(url, session=None, timeout=None, referer=None):
    """
    获取二进制内容（图片）。

    同样的 Referer 污染修复：在函数内临时设置 referer，退出前还原。
    """
    if session is None:
        session = create_session()
    if timeout is None:
        timeout = REQUEST_TIMEOUT

    previous_referer = session.headers.get("Referer")
    referer_changed = False
    try:
        session.headers["User-Agent"] = get_random_ua()
        if referer:
            session.headers["Referer"] = referer
            referer_changed = True

        last_exception = None
        for attempt in range(MAX_RETRIES + 1):
            try:
                response = session.get(url, timeout=timeout, allow_redirects=True, stream=True)
                response.raise_for_status()
                content_type = response.headers.get("Content-Type", "").split(";")[0].strip().lower()
                return response.content, content_type
            except requests.exceptions.Timeout as e:
                last_exception = e
                logger.warning(f"下载超时 (第{attempt + 1}次): {url}")
            except requests.exceptions.ConnectionError as e:
                last_exception = e
                logger.warning(f"下载连接错误 (第{attempt + 1}次): {url}")
            except requests.exceptions.HTTPError as e:
                last_exception = e
                if e.response is not None and 400 <= e.response.status_code < 500:
                    raise
                logger.warning(f"下载 HTTP错误 (第{attempt + 1}次): {url}")
            except Exception as e:
                last_exception = e
                logger.warning(f"下载异常 (第{attempt + 1}次): {url} - {e}")
            if attempt < MAX_RETRIES:
                delay = RETRY_BASE_DELAY * (2 ** attempt)
                time.sleep(delay)
        raise last_exception or RuntimeError(f"下载失败: {url}")
    finally:
        # 还原 Referer
        if referer_changed:
            if previous_referer is None:
                session.headers.pop("Referer", None)
            else:
                session.headers["Referer"] = previous_referer


def normalize_url(url, base_url):
    if not url:
        return url
    if "#" in url:
        url = url.split("#")[0]
    return urljoin(base_url, url.strip())


def is_valid_url(url):
    return bool(re.match(r'^https?://[^\s/$.?#].[^\s]*$', url))


# ==================== Discuz 登录 ====================

def discuz_login(session, site_url, username, password):
    """Discuz 论坛自动登录"""
    site_url = site_url.rstrip("/")

    try:
        logger.info("访问首页获取初始 Cookie...")
        session.get(site_url + "/forum.php", timeout=REQUEST_TIMEOUT)

        logger.info("获取登录页面 formhash...")
        r = session.get(site_url + "/member.php?mod=logging&action=login", timeout=REQUEST_TIMEOUT)
        r.encoding = detect_encoding(r)
        soup = BeautifulSoup(r.text, "lxml")

        formhash_input = soup.find("input", {"name": "formhash"})
        if not formhash_input:
            return False, "无法获取登录 formhash（页面结构异常）"
        formhash = formhash_input.get("value", "")

        logger.info("正在登录...")
        login_data = {
            "formhash": formhash,
            "referer": site_url + "/forum.php",
            "loginfield": "username",
            "username": username,
            "password": password,
            "questionid": "0",
            "answer": "",
            "cookietime": "2592000",
            "loginsubmit": "yes",
        }

        r = session.post(
            site_url + "/member.php?mod=logging&action=login&loginsubmit=yes",
            data=login_data,
            allow_redirects=True,
            timeout=REQUEST_TIMEOUT,
        )
        r.encoding = detect_encoding(r)

        if "欢迎" in r.text or "退出" in r.text or "logout" in r.text.lower():
            logger.info("登录成功")
            return True, "登录成功"
        elif "登录失败" in r.text or "密码错误" in r.text or "还有" in r.text:
            return False, "登录失败：用户名或密码错误"
        else:
            test_r = session.get(site_url + "/home.php?mod=space", timeout=REQUEST_TIMEOUT)
            if "登录" not in test_r.text or "退出" in test_r.text:
                logger.info("登录验证通过")
                return True, "登录成功"
            return False, "登录失败：请检查用户名和密码"

    except requests.exceptions.ConnectionError:
        return False, f"无法连接到 {site_url}"
    except Exception as e:
        logger.error(f"登录异常: {e}")
        return False, f"登录出错: {e}"
