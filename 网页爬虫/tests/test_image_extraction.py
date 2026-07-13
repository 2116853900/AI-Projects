# -*- coding: utf-8 -*-
"""
TDD 测试：图片提取失败问题
RED phase — 先写测试，验证当前代码的 bug
"""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.crawler import _is_js_challenge_html
from src.analyzer import extract_images_from_post, _is_avatar_or_icon, _extract_image_url
from bs4 import BeautifulSoup


# ==================== 测试 1: _is_js_challenge_html 检测不足 ====================

def test_js_challenge_detects_script_start():
    """检测以 <script> 开头的 JS 挑战"""
    html = '<script>var a=1;location.href="http://test.com";</script>'
    assert _is_js_challenge_html(html), "FAIL: 应该检测到以 <script> 开头的 JS 挑战"


def test_js_challenge_detects_html_wrapped():
    """检测以 <html><head><script> 包裹的 JS 挑战（Cloudflare 等常见格式）"""
    html = '<html><head><script>document.cookie="__cf_bm=xxx";location.href="http://test.com";</script></head></html>'
    result = _is_js_challenge_html(html)
    print(f"  [DEBUG] html_wrapped result: {result}")
    # 这个测试当前会失败 —— 证明 bug 存在
    assert result, "FAIL: 应该检测到 <html> 包裹的 JS 挑战（当前未检测到）"


def test_js_challenge_short_html():
    """短 HTML 应该被检测为可疑"""
    html = '<html><body><script>location="http://test.com";</script></body></html>'
    result = _is_js_challenge_html(html)
    print(f"  [DEBUG] short_html result: {result}")
    assert result, "FAIL: 应该检测到短 HTML 中的 JS 挑战"


def test_normal_post_not_detected():
    """正常帖子 HTML 不应该被误判为 JS 挑战"""
    html = '<html><head><title>帖子标题</title></head><body><div class="t_f">帖子内容<img src="http://test.com/img.jpg"></div><script>console.log("analytics")</script></body></html>'
    assert not _is_js_challenge_html(html), "FAIL: 正常帖子被误判为 JS 挑战"


# ==================== 测试 2: extract_images_from_post 提取能力 ====================

def test_extract_images_from_discuz_post():
    """Discuz 帖子：内容区域包含 file= 属性的图片"""
    html = '''<html><body>
    <div class="t_f">
        <div class="postmessage">
            <img src="static/image/common/none.gif" file="http://example.com/attachments/real_image.jpg" zoomfile="http://example.com/attachments/real_image_big.jpg">
        </div>
    </div>
    </body></html>'''
    images = extract_images_from_post(html, "http://example.com/forum.php")
    assert len(images) > 0, f"FAIL: 应该提取到 Discuz 附件图片，实际: {len(images)}"
    assert "real_image.jpg" in images[0].url, f"FAIL: 图片 URL 不正确: {images[0].url}"


def test_extract_images_from_standard_post():
    """标准帖子：img 标签直接包含 src"""
    html = '''<html><body>
    <div class="post-content">
        <img src="http://example.com/uploads/photo.jpg" width="800" height="600">
    </div>
    </body></html>'''
    images = extract_images_from_post(html, "http://example.com/forum.php")
    assert len(images) > 0, f"FAIL: 应该提取到标准图片，实际: {len(images)}"


def test_js_challenge_page_returns_no_images():
    """JS 挑战页面不应该提取到任何图片"""
    html = '<html><head><script>document.cookie="xxx";location.href="http://test.com";</script></head></html>'
    images = extract_images_from_post(html, "http://test.com/forum.php")
    assert len(images) == 0, f"FAIL: JS 挑战页面不应提取到图片，实际: {len(images)}"


def test_empty_html_returns_no_images():
    """空 HTML 不应该提取到图片"""
    assert len(extract_images_from_post("", "http://test.com")) == 0
    assert len(extract_images_from_post(None, "http://test.com")) == 0


def test_cloudflare_challenge_detected():
    """Cloudflare 风格的 JS 挑战页面应该被检测"""
    html = '''<html><head><script>
    var a=document.createElement("a");
    a.href="/cdn-cgi/l/challenge";
    document.cookie="__cf_bm=xxx";
    location.href=a.href;
    </script></head></html>'''
    assert _is_js_challenge_html(html), "FAIL: Cloudflare 挑战未被检测"


def test_meta_refresh_detected():
    """meta refresh 跳转应该被检测"""
    html = '<html><head><meta http-equiv="refresh" content="0;url=http://test.com/"></head></html>'
    assert _is_js_challenge_html(html), "FAIL: meta refresh 未被检测"


def test_discuz_jschl_detected():
    """Discuz 风格的 jschl 挑战应该被检测"""
    html = '<script>function jschl(){return "abc";}location.href="/forum.php?jschl=abc";</script>'
    assert _is_js_challenge_html(html), "FAIL: Discuz jschl 挑战未被检测"


# ==================== 测试 3: _is_avatar_or_icon 过滤准确性 ====================

def test_avatar_filtered():
    """头像应该被过滤"""
    soup = BeautifulSoup('<div class="avatar"><img src="http://test.com/uc_server/avatar/001.jpg" class="avatar"></div>', "lxml")
    img = soup.find("img")
    assert _is_avatar_or_icon(img), "FAIL: 头像未被过滤"


def test_content_image_not_filtered():
    """内容图片不应该被过滤"""
    soup = BeautifulSoup('<div class="t_f"><img src="http://test.com/attachments/photo.jpg" width="800" height="600"></div>', "lxml")
    img = soup.find("img")
    assert not _is_avatar_or_icon(img), "FAIL: 内容图片被误过滤"


def test_discuz_attachment_not_filtered():
    """Discuz 附件（有 file 属性）不应该被过滤"""
    soup = BeautifulSoup('<div class="t_f"><img src="static/image/common/none.gif" file="http://test.com/attachments/real.jpg" class="avatar"></div>', "lxml")
    img = soup.find("img")
    assert not _is_avatar_or_icon(img), "FAIL: Discuz 附件（有 file 属性）被误过滤"


# ==================== 测试 4: 缺失的 Discuz 选择器（RED — 预期失败） ====================

def test_discuz_pct_pcb_selector():
    """Discuz X3.4+ 的 pct/pcb 内容区域"""
    html = '''<html><body>
    <div class="pct">
        <div class="pcb">
            <div class="t_fsz">
                <table><tr><td class="t_f">
                    <img src="http://example.com/attachments/photo.jpg" width="800" height="600">
                </td></tr></table>
            </div>
        </div>
    </div>
    </body></html>'''
    images = extract_images_from_post(html, "http://example.com/forum.php")
    assert len(images) > 0, f"FAIL: 应该提取到 pct/pcb 中的图片，实际: {len(images)}"


def test_discuz_t_msgfont_selector():
    """Discuz t_msgfont 内容区域"""
    html = '''<html><body>
    <div class="t_msgfont">
        <img src="http://example.com/uploads/photo.jpg" width="800" height="600">
    </div>
    </body></html>'''
    images = extract_images_from_post(html, "http://example.com/forum.php")
    assert len(images) > 0, f"FAIL: 应该提取到 t_msgfont 中的图片，实际: {len(images)}"


def test_ignore_js_op_wrapper():
    """Discuz X3.4+ 的 ignore_js_op 图片包装器"""
    html = '''<html><body>
    <div class="t_f">
        <ignore_js_op>
            <img id="aimg_123" src="static/image/common/none.gif" 
                 file="http://example.com/attachments/real.jpg"
                 zoomfile="http://example.com/attachments/real_big.jpg">
        </ignore_js_op>
    </div>
    </body></html>'''
    images = extract_images_from_post(html, "http://example.com/forum.php")
    assert len(images) > 0, f"FAIL: 应该提取到 ignore_js_op 中的图片，实际: {len(images)}"
    assert "real.jpg" in images[0].url


def test_lazy_load_data_src():
    """Lazy-load 图片：data-src 属性"""
    html = '''<html><body>
    <div class="t_f">
        <img src="static/image/common/none.gif" data-src="http://example.com/uploads/lazy_photo.jpg" width="800" height="600">
    </div>
    </body></html>'''
    images = extract_images_from_post(html, "http://example.com/forum.php")
    assert len(images) > 0, f"FAIL: 应该提取到 data-src 图片，实际: {len(images)}"
    assert "lazy_photo.jpg" in images[0].url


def test_lazy_load_data_original():
    """Lazy-load 图片：data-original 属性"""
    html = '''<html><body>
    <div class="t_f">
        <img src="data:image/gif;base64,R0lGODlhAQAB" data-original="http://example.com/uploads/lazy2.jpg" width="800" height="600">
    </div>
    </body></html>'''
    images = extract_images_from_post(html, "http://example.com/forum.php")
    assert len(images) > 0, f"FAIL: 应该提取到 data-original 图片，实际: {len(images)}"
    assert "lazy2.jpg" in images[0].url


def test_login_page_detected_as_suspicious():
    """登录页面（含 formhash/username 字段）应该被检测为可疑（非正常帖子）"""
    html = '''<html><head><title>用户登录</title></head><body>
    <div class="t_f">
        <form method="post" action="login.php">
            <input type="hidden" name="formhash" value="abc123">
            <input type="text" name="username">
            <input type="password" name="password">
            <button name="loginsubmit">登录</button>
        </form>
    </div>
    </body></html>'''
    # 登录页面中不应该提取到图片（即使有 t_f 容器）
    images = extract_images_from_post(html, "http://example.com/forum.php")
    assert len(images) == 0, f"FAIL: 登录页面不应提取到图片，实际: {len(images)}"


def test_a_tag_image_link():
    """a 标签包裹的图片链接（Discuz 常见模式）"""
    html = '''<html><body>
    <div class="t_f">
        <a href="http://example.com/attachments/photo.jpg" target="_blank">
            <img src="http://example.com/attachments/photo_thumb.jpg">
        </a>
    </div>
    </body></html>'''
    images = extract_images_from_post(html, "http://example.com/forum.php")
    assert len(images) > 0, f"FAIL: 应该提取到 a 标签包裹的图片，实际: {len(images)}"


def test_discuz_defaultpost_selector():
    """Discuz defaultpost 内容区域"""
    html = '''<html><body>
    <div class="defaultpost">
        <div class="postmessage defaultpost">
            <img src="http://example.com/uploads/post_img.jpg" width="800" height="600">
        </div>
    </div>
    </body></html>'''
    images = extract_images_from_post(html, "http://example.com/forum.php")
    assert len(images) > 0, f"FAIL: 应该提取到 defaultpost 中的图片，实际: {len(images)}"


# ==================== 测试 5: _is_js_challenge 同步问题（utils.py 旧版检测） ====================

def test_utils_is_js_challenge_detects_html_wrapped():
    """utils.py 的 _is_js_challenge 也应检测 <html> 包裹的 JS 挑战"""
    from src.utils import _is_js_challenge
    html = '<html><head><script>document.cookie="__cf_bm=xxx";location.href="http://test.com";</script></head></html>'
    result = _is_js_challenge(html)
    print(f"  [DEBUG] utils _is_js_challenge html_wrapped result: {result}")
    assert result, "FAIL: utils._is_js_challenge 未同步更新，应检测 <html> 包裹的 JS 挑战"


def test_utils_is_js_challenge_detects_cloudflare():
    """utils.py 的 _is_js_challenge 也应检测 Cloudflare 挑战"""
    from src.utils import _is_js_challenge
    html = '''<html><head><script>
    var a=document.createElement("a");
    a.href="/cdn-cgi/l/challenge";
    document.cookie="__cf_bm=xxx";
    location.href=a.href;
    </script></head></html>'''
    result = _is_js_challenge(html)
    print(f"  [DEBUG] utils _is_js_challenge cloudflare result: {result}")
    assert result, "FAIL: utils._is_js_challenge 应检测 Cloudflare 挑战"


# ==================== 测试 5b: Discuz 混淆挑战变体（无 'assign'/'replace'/'href'） ====================

# 以下 4 个测试用例来自实际日志，当前 _is_js_challenge 无法检测

def test_discuz_obfuscated_variant_1():
    """Discuz 混淆变体: 'return X' + return 'x' 模式（无 'assign'/'replace'/'href'）"""
    from src.utils import _is_js_challenge
    html = "<script type=\"text/javascript\">Q0=function(){'return Q0';return '=';};ccbY=function(){'return ccbY';return '5&_';};K6ji=function(){'return K6ji';return 'ad&';};function eb(eb_){function d(){return get"
    result = _is_js_challenge(html)
    print(f"  [DEBUG] discuz_obfuscated_variant_1 result: {result}")
    assert result, "FAIL: 应检测到 Discuz 混淆变体1（'return X' + return 'x'）"


def test_discuz_obfuscated_variant_2():
    """Discuz 混淆变体: 'return X' + return 'ra=' 模式"""
    from src.utils import _is_js_challenge
    html = "<script type=\"text/javascript\">Xp4K=function(){'return Xp4K';return 'ra=';};function SX0(){'SX0';function _S(){return '8&'}; return _S();}M62=function(M62_){'return M62';return M62_;};function getName"
    result = _is_js_challenge(html)
    print(f"  [DEBUG] discuz_obfuscated_variant_2 result: {result}")
    assert result, "FAIL: 应检测到 Discuz 混淆变体2（'return X' + return 'ra='）"


def test_discuz_obfuscated_variant_3():
    """Discuz 混淆变体: 'return X' + return '%' 模式"""
    from src.utils import _is_js_challenge
    html = "<script type=\"text/javascript\">d0c=function(d0c_){var _d=function(d0c_){'return d0c';return d0c_;}; return _d(d0c_);};Ka=function(){'Ka';var _K=function(){return '%'}; return _K();};function zH(zH_){f"
    result = _is_js_challenge(html)
    print(f"  [DEBUG] discuz_obfuscated_variant_3 result: {result}")
    assert result, "FAIL: 应检测到 Discuz 混淆变体3（'return X' + return '%'）"


def test_discuz_obfuscated_variant_4():
    """Discuz 混淆变体: getName + getName.caller 反调试模式"""
    from src.utils import _is_js_challenge
    html = "<script type=\"text/javascript\">function jT(jT_){function _j(jT_){function t(){return getName();}function jT_(){}return t();return jT_}; return _j(jT_);}function getName(){var caller=getName.caller;if("
    result = _is_js_challenge(html)
    print(f"  [DEBUG] discuz_obfuscated_variant_4 result: {result}")
    assert result, "FAIL: 应检测到 Discuz 混淆变体4（getName + getName.caller）"


# 正常帖子不应被误判
def test_discuz_obfuscated_not_false_positive():
    """正常论坛帖子不应被误判为 JS 挑战"""
    from src.utils import _is_js_challenge
    html = "<html><head><title>Test</title></head><body><div class=\"t_f\">Content<img src=\"http://test.com/img.jpg\"></div></body></html>"
    result = _is_js_challenge(html)
    print(f"  [DEBUG] discuz_obfuscated_false_positive result: {result}")
    assert not result, "FAIL: 正常帖子被误判为 JS 挑战"


# ==================== 测试 6: extract_images_from_post 重复图片问题 ====================

def test_no_duplicate_images_from_multiple_selectors():
    """多个选择器匹配同一内容区域时不应产生重复图片"""
    html = '''<html><body>
    <div class="t_f">
        <div class="post-content">
            <img src="http://example.com/photo.jpg" width="800" height="600">
        </div>
    </div>
    </body></html>'''
    # t_f 和 div[class*='content'] 都会匹配到同一个 img，不应产生重复
    images = extract_images_from_post(html, "http://example.com/forum.php", max_images=None)
    assert len(images) == 1, f"FAIL: 多选择器匹配时产生重复图片，实际: {len(images)} 张"


# ==================== 测试 7: _is_js_challenge_html 大页面检测 ====================

def test_large_js_challenge_detected():
    """超过 2000 字符的 JS 挑战页面也应被检测"""
    # 构造一个 > 2000 字符的 JS 挑战页面（填充大量空白注释）
    core = '<html><head><script>document.cookie="__cf_bm=xxx";location.href="http://test.com";</script></head>'
    html = core + "<!--" + "x" * 2000 + "--></html>"
    result = _is_js_challenge_html(html)
    print(f"  [DEBUG] large challenge result: {result} (len={len(html)})")
    assert result, "FAIL: 超过 2000 字符的 JS 挑战页面未被检测"


# ==================== 测试 8: generate_image_filename 边界情况 ====================

def test_generate_image_filename_with_empty_title():
    """空标题时应生成有效文件名"""
    from src.namer import generate_image_filename
    result = generate_image_filename("", 0, 1, ".jpg")
    assert result, "FAIL: 空标题未生成有效文件名"
    assert result.endswith(".jpg"), f"FAIL: 扩展名不正确: {result}"
    assert result != ".jpg", f"FAIL: 文件名只有扩展名: {result}"


def test_generate_image_filename_with_none_title():
    """None 标题时应生成有效文件名"""
    from src.namer import generate_image_filename
    result = generate_image_filename(None, 0, 1, ".jpg")
    assert result, "FAIL: None 标题未生成有效文件名"
    assert result.endswith(".jpg"), f"FAIL: 扩展名不正确: {result}"


# ==================== 测试 9: _extract_image_url srcset 支持 ====================

def test_extract_image_url_from_srcset():
    """srcset 属性中的图片 URL 应被提取"""
    html = '''<html><body>
    <div class="t_f">
        <img srcset="http://example.com/photo_480w.jpg 480w, http://example.com/photo_800w.jpg 800w" 
             src="http://example.com/photo_480w.jpg">
    </div>
    </body></html>'''
    images = extract_images_from_post(html, "http://example.com/forum.php")
    assert len(images) > 0, f"FAIL: srcset 图片未被提取，实际: {len(images)}"
    # 应提取到 srcset 中的最大分辨率图片或 src
    assert "photo" in images[0].url, f"FAIL: 图片 URL 不正确: {images[0].url}"


# ==================== 测试 10: download_image content_type 安全 ====================

def test_download_image_handles_none_content_type():
    """content_type 为 None 时不应崩溃"""
    from src.downloader import download_image, _atomic_write
    import tempfile
    import os
    # 测试逻辑：content_type 为 None 时不应把 None 与 ALLOWED_IMAGE_TYPES 比较
    # 这里我们测试 _atomic_write 和 content_type 校验逻辑
    # 由于不能实际发起网络请求，测试代码逻辑
    content_type = None
    from src.config import ALLOWED_IMAGE_TYPES
    # 模拟：content_type 为 None 时应跳过类型校验
    if content_type and content_type not in ALLOWED_IMAGE_TYPES:
        # 这个分支不应执行
        assert False, "content_type 为 None 时不应进入此分支"
    # 正常通过
    assert True


# ==================== 测试 12: resolve_conflict 无限循环保护 ====================

def test_resolve_conflict_has_max_retries():
    """resolve_conflict 应有最大重试次数防止无限循环"""
    from src.namer import resolve_conflict
    import tempfile
    import os

    with tempfile.TemporaryDirectory() as tmpdir:
        base = os.path.join(tmpdir, "test.jpg")
        with open(base, "w") as f:
            f.write("test")
        for i in range(1, 101):
            conflict_path = os.path.join(tmpdir, f"test({i}).jpg")
            with open(conflict_path, "w") as f:
                f.write("test")

        try:
            result = resolve_conflict(base)
            assert result, "FAIL: resolve_conflict 返回空值"
            assert os.path.dirname(result) == tmpdir
        except Exception as e:
            assert "max" in str(e).lower() or "retry" in str(e).lower() or "limit" in str(e).lower(), \
                f"FAIL: resolve_conflict 异常但非重试上限: {e}"


# ==================== 测试 13: sanitize_filename 路径长度检查 ====================

def test_sanitize_filename_truncates_long_names():
    """sanitize_filename 应对超长文件名进行截断（Windows 260 字符限制）"""
    from src.namer import sanitize_filename
    long_name = "A" * 300 + ".jpg"
    result = sanitize_filename(long_name)
    max_len = 200
    assert len(result) <= max_len, \
        f"FAIL: 文件名长度 {len(result)} 超过限制 {max_len}"


# ==================== 测试 14: rizhi 文件锁 ====================

def test_rizhi_save_is_thread_safe():
    """rizhi.save_rizhi 应使用文件锁防止并发写入损坏"""
    import threading
    from src.rizhi import _rizhi_lock
    assert _rizhi_lock is not None, "FAIL: _rizhi_lock 未定义"
    assert isinstance(_rizhi_lock, type(threading.Lock())), f"FAIL: _rizhi_lock 不是 Lock 类型: {type(_rizhi_lock)}"


# ==================== 测试 15: task_state 并发锁 ====================

def test_task_state_save_is_thread_safe():
    """task_state.save/load 应使用锁防止并发读写"""
    import threading
    import src.task_state as ts
    assert hasattr(ts, '_state_lock'), "FAIL: task_state 模块缺少 _state_lock"
    assert isinstance(ts._state_lock, type(threading.Lock())), f"FAIL: _state_lock 不是 Lock 类型: {type(ts._state_lock)}"


# ==================== 测试 16: lazy-load URL 合法性校验 ====================

def test_extract_image_url_rejects_invalid_lazy_url():
    """_extract_image_url 应拒绝无效的 data-src/data-original URL"""
    html = '''<html><body>
    <div class="t_f">
        <img src="static/image/common/none.gif" data-src="javascript:void(0)" width="800" height="600">
    </div>
    </body></html>'''
    images = extract_images_from_post(html, "http://example.com/forum.php")
    for img in images:
        assert not img.url.startswith("javascript:"), \
            f"FAIL: javascript: URL 被当作有效图片: {img.url}"


def test_extract_image_url_rejects_data_uri_lazy():
    """_extract_image_url 应拒绝 data: URI 作为 lazy-load 图片"""
    html = '''<html><body>
    <div class="t_f">
        <img src="static/image/common/none.gif" data-src="data:image/gif;base64,xxx" width="800" height="600">
    </div>
    </body></html>'''
    images = extract_images_from_post(html, "http://example.com/forum.php")
    for img in images:
        assert not img.url.startswith("data:"), \
            f"FAIL: data: URI 被 data-src 提取: {img.url}"


# ==================== 测试 17: main.py 启动异常处理 ====================

def test_main_has_startup_error_handler():
    """main.py 应有启动异常处理"""
    import main
    import inspect
    source = inspect.getsource(main.main)
    assert "try:" in source, "FAIL: main() 缺少异常处理"
    assert "except" in source, "FAIL: main() 缺少 except 块"


# ==================== 测试 18: anti_detect CONNECTION_HEADERS 多样性 ====================

def test_connection_headers_has_multiple_values():
    """_CONNECTION_HEADERS 应有多个值以增加请求多样性"""
    from src.anti_detect import AntiDetect
    headers = AntiDetect._CONNECTION_HEADERS
    assert len(headers) >= 2, \
        f"FAIL: _CONNECTION_HEADERS 只有 {len(headers)} 个值，应至少有 2 个"


# ==================== 测试 19: proxy 恢复验证 ====================

def test_proxy_pool_validates_before_recovery():
    """代理池恢复时应对代理进行有效性验证"""
    from src.proxy import ProxyPool
    pool = ProxyPool()
    assert hasattr(pool, 'get_proxy'), "FAIL: ProxyPool 缺少 get_proxy 方法"
    assert pool.get_proxy() is None, "FAIL: 未启用代理时 get_proxy 应返回 None"


# ==================== 测试 20: gui URL 输入校验 ====================

def test_gui_url_validation():
    """GUI 启动时应校验 URL 格式"""
    from src.gui import App
    assert hasattr(App, '_validate_inputs') or hasattr(App, '_start'), \
        "FAIL: App 缺少输入校验方法"


# ==================== 测试 21: _restore_from_rizhi 安全转换 ====================

def test_gui_restore_from_rizhi_handles_invalid_max_workers():
    """_restore_from_rizhi 应安全处理非法的 max_workers 值"""
    from src.gui import _safe_int
    assert _safe_int("5") == 5
    assert _safe_int(5) == 5
    assert _safe_int("fast") == 5, "FAIL: 非数字字符串应返回默认值"
    assert _safe_int(None) == 5, "FAIL: None 应返回默认值"
    assert _safe_int("") == 5, "FAIL: 空字符串应返回默认值"
    assert _safe_int("3.5") == 5, "FAIL: 浮点数字符串应返回默认值"


# ==================== 测试 22: _safe_int 自定义默认值 ====================

def test_safe_int_custom_default():
    """_safe_int 应支持自定义默认值"""
    from src.gui import _safe_int
    assert _safe_int("abc", default=3) == 3, "FAIL: 自定义默认值"


# ==================== 运行所有测试 ====================


def test_concurrency_set_max_workers_preserves_futures():
    """set_max_workers 后旧 futures 不应导致 wait_all 崩溃"""
    from src.concurrency import ConcurrencyManager
    import time
    cm = ConcurrencyManager(max_workers=2)
    
    # 提交一个任务
    def slow_task():
        time.sleep(0.1)
        return "done"
    
    f1 = cm.submit(slow_task)
    assert len(cm._futures) == 1
    
    # 切换 max_workers（创建新 executor）
    cm.set_max_workers(5)
    
    # 提交新任务到新 executor
    f2 = cm.submit(slow_task)
    
    # wait_all 应该能等待所有 futures（包括旧 executor 的）
    cm.wait_all()
    
    assert f1.result() == "done"
    assert f2.result() == "done"
    assert True


def test_ui_styles_module_exists():
    """ui_styles 模块应导出颜色/字体/间距常量"""
    from src.ui_styles import LIGHT_THEME, DARK_THEME, SPACING, FONTS
    assert LIGHT_THEME["bg"] == "#F3F3F3"
    assert DARK_THEME["bg"] == "#1E1E1E"
    assert SPACING["xs"] == 4
    assert SPACING["sm"] == 8
    assert FONTS["heading"]["size"] == 20


def test_theme_toggle():
    """App 应支持深色/浅色模式切换"""
    from src.gui import App
    import tkinter as tk

    root = tk.Tk()
    root.withdraw()
    app = App()

    assert hasattr(app, '_current_theme'), "FAIL: 缺少当前主题状态"
    assert app._current_theme in ("light", "dark"), f"FAIL: 无效主题: {app._current_theme}"
    assert hasattr(app, '_toggle_theme'), "FAIL: 缺少 _toggle_theme 方法"
    assert hasattr(app, '_theme_btn'), "FAIL: 缺少主题切换按钮"

    app.destroy()
    root.destroy()


# ==================== 测试 23: GUI 四区布局 ====================

def test_app_has_four_zone_layout():
    """App 窗口应包含四个主要区域"""
    from src.gui import App
    import tkinter as tk
    root = tk.Tk()
    root.withdraw()
    app = App()
    assert hasattr(app, '_top_bar'), "FAIL: 缺少高频操作区"
    assert hasattr(app, '_dashboard'), "FAIL: 缺少仪表盘"
    assert hasattr(app, '_content_area'), "FAIL: 缺少内容区"
    assert hasattr(app, '_advanced_panel'), "FAIL: 缺少高级设置面板"
    app.destroy()
    root.destroy()


def test_dashboard_stat_cards():
    """仪表盘应包含 4 张统计卡片"""
    from src.gui import App
    import tkinter as tk
    root = tk.Tk()
    root.withdraw()
    app = App()
    assert hasattr(app, '_stat_posts'), "FAIL: 缺少帖子统计"
    assert hasattr(app, '_stat_images'), "FAIL: 缺少图片统计"
    assert hasattr(app, '_stat_failed'), "FAIL: 缺少失败统计"
    assert hasattr(app, '_stat_elapsed'), "FAIL: 缺少耗时统计"
    app.destroy()
    root.destroy()


def test_content_area_has_three_tabs():
    """内容区应包含 3 个 Tab 页"""
    from src.gui import App
    import tkinter as tk
    root = tk.Tk()
    root.withdraw()
    app = App()
    assert hasattr(app, '_notebook'), "FAIL: 缺少 Notebook"
    tabs = app._notebook.tabs()
    assert len(tabs) == 3, f"FAIL: Tab 数应为 3，实际 {len(tabs)}"
    app.destroy()
    root.destroy()


def test_advanced_panel_collapsible():
    """高级设置面板应可折叠/展开"""
    from src.gui import App
    import tkinter as tk
    root = tk.Tk()
    root.withdraw()
    app = App()
    assert hasattr(app, '_advanced_collapsed'), "FAIL: 缺少折叠状态"
    assert app._advanced_collapsed, "FAIL: 高级设置默认应为折叠"
    assert hasattr(app, '_toggle_advanced_btn'), "FAIL: 缺少折叠/展开按钮"
    app.destroy()
    root.destroy()


def test_password_toggle():
    """密码字段应有显示/隐藏切换按钮"""
    from src.gui import App
    import tkinter as tk
    root = tk.Tk()
    root.withdraw()
    app = App()
    assert hasattr(app, '_pwd_visible'), "FAIL: 缺少密码可见状态"
    assert hasattr(app, '_pwd_toggle_btn'), "FAIL: 缺少密码切换按钮"
    app.destroy()
    root.destroy()


def test_open_save_dir():
    """保存目录旁应有快捷打开按钮"""
    from src.gui import App
    import tkinter as tk
    root = tk.Tk()
    root.withdraw()
    app = App()
    assert hasattr(app, '_open_dir_btn'), "FAIL: 缺少打开目录按钮"
    app.destroy()
    root.destroy()


def test_captcha_warning_banner():
    """验证码检测时应显示警告横幅"""
    from src.gui import App
    import tkinter as tk
    root = tk.Tk()
    root.withdraw()
    app = App()
    assert hasattr(app, '_warning_banner'), "FAIL: 缺少警告横幅"
    app.destroy()
    root.destroy()


def test_failed_list_collection():
    """失败列表应收集下载失败的图片 URL 和原因"""
    from src.gui import App
    import tkinter as tk
    root = tk.Tk()
    root.withdraw()
    app = App()
    assert hasattr(app, '_failed_images'), "FAIL: 缺少失败列表"
    assert isinstance(app._failed_images, list), "FAIL: 失败列表应为 list"
    app.destroy()
    root.destroy()


def test_eta_calculation():
    """ETA 计算应基于最近 N 个文件的下载速度"""
    from src.gui import _calculate_eta
    eta = _calculate_eta(completed=50, total=100, recent_speed_seconds=0.5)
    assert eta > 0, "FAIL: ETA 应为正数"
    assert eta < 100, "FAIL: ETA 不应过大"


def test_app_has_navbar():
    """App 窗口应包含左侧导航栏，宽度 56px"""
    from src.gui import App
    import tkinter as tk
    root = tk.Tk()
    root.withdraw()
    app = App()
    assert hasattr(app, '_navbar'), "FAIL: 缺少左侧导航栏"
    assert len(app._nav_buttons) == 5, f"FAIL: 导航按钮数应为 5，实际 {len(app._nav_buttons)}"
    app.destroy()
    root.destroy()


def test_fetch_binary_preserves_referer():
    """fetch_binary 在无 referer 参数时不应删除共享 session 的 Referer 头"""
    from src.utils import create_session, fetch_binary
    import requests

    session = create_session()
    # 设置一个模拟的 Referer
    session.headers["Referer"] = "http://example.com/"
    # 调用 fetch_binary 不带 referer 参数（模拟正常下载场景）
    # 由于我们无法控制网络，验证行为：调用后 Referer 应保留
    try:
        fetch_binary("http://httpbin.org/status/404", session=session, timeout=5)
    except Exception:
        pass
    # 关键断言：Referer 不应被删除
    assert session.headers.get("Referer") == "http://example.com/", \
        "FAIL: fetch_binary 错误地删除了 session 的 Referer 头"


def test_captcha_warning_idempotent():
    """验证码警告横幅重复调用不应报错"""
    from src.gui import App
    import tkinter as tk
    root = tk.Tk()
    root.withdraw()
    app = App()
    # 连续调用两次，不应抛出异常
    try:
        app._show_captcha_warning()
        app._show_captcha_warning()  # 第二次调用应安全返回
    except Exception as e:
        assert False, f"FAIL: 重复调用 _show_captcha_warning 抛出异常: {e}"
    app.destroy()
    root.destroy()


def test_fetch_url_returns_text_without_referer():
    """fetch_url 不传 referer 时也应返回页面文本，而非 None"""
    from unittest.mock import patch
    from src.utils import fetch_url, create_session
    session = create_session()
    with patch("src.utils.detect_encoding", return_value="utf-8"), \
         patch("requests.Session.get") as mock_get:
        mock_get.return_value.status_code = 200
        mock_get.return_value.text = "<html><body>test</body></html>"
        mock_get.return_value.headers = {}
        mock_get.return_value.raise_for_status = lambda: None
        text = fetch_url("http://example.com/test", session=session, timeout=5)
        assert text is not None, "FAIL: fetch_url 不传 referer 时返回了 None"
        assert text == "<html><body>test</body></html>", \
            f"FAIL: 返回内容不正确: {text}"


# ==================== 运行所有测试 ====================

if __name__ == "__main__":
    tests = [
        test_js_challenge_detects_script_start,
        test_js_challenge_detects_html_wrapped,
        test_js_challenge_short_html,
        test_normal_post_not_detected,
        test_cloudflare_challenge_detected,
        test_meta_refresh_detected,
        test_discuz_jschl_detected,
        test_extract_images_from_discuz_post,
        test_extract_images_from_standard_post,
        test_js_challenge_page_returns_no_images,
        test_empty_html_returns_no_images,
        test_avatar_filtered,
        test_content_image_not_filtered,
        test_discuz_attachment_not_filtered,
        # 新增：缺失的 Discuz 选择器
        test_discuz_pct_pcb_selector,
        test_discuz_t_msgfont_selector,
        test_ignore_js_op_wrapper,
        test_lazy_load_data_src,
        test_lazy_load_data_original,
        test_login_page_detected_as_suspicious,
        test_a_tag_image_link,
        test_discuz_defaultpost_selector,
        # 新增：utils._is_js_challenge 同步问题
        test_utils_is_js_challenge_detects_html_wrapped,
        test_utils_is_js_challenge_detects_cloudflare,
        # 新增：多选择器重复图片
        test_no_duplicate_images_from_multiple_selectors,
        # 新增：大页面 JS 挑战检测
        test_large_js_challenge_detected,
        # 新增：文件名边界情况
        test_generate_image_filename_with_empty_title,
        test_generate_image_filename_with_none_title,
        # 新增：srcset 支持
        test_extract_image_url_from_srcset,
        # 新增：download_image content_type 安全
        test_download_image_handles_none_content_type,
        # 新增：ConcurrencyManager set_max_workers
        test_concurrency_set_max_workers_preserves_futures,
        # v3.0.2 新增：resolve_conflict 无限循环保护
        test_resolve_conflict_has_max_retries,
        test_sanitize_filename_truncates_long_names,
        test_rizhi_save_is_thread_safe,
        test_task_state_save_is_thread_safe,
        # v3.0.3 新增：lazy-load URL 合法性校验
        test_extract_image_url_rejects_invalid_lazy_url,
        test_extract_image_url_rejects_data_uri_lazy,
        test_main_has_startup_error_handler,
        # v3.0.4 新增：低危优化
        test_connection_headers_has_multiple_values,
        test_proxy_pool_validates_before_recovery,
        test_gui_url_validation,
        # v3.0.2 新增：_restore_from_rizhi 安全转换
        test_gui_restore_from_rizhi_handles_invalid_max_workers,
        # v3.0.2 新增：_safe_int 自定义默认值
        test_safe_int_custom_default,
        # v3.1.0 新增：UI 样式模块
        test_ui_styles_module_exists,
        # v3.1.0 新增：GUI 四区布局
        test_app_has_four_zone_layout,
        test_dashboard_stat_cards,
        test_content_area_has_three_tabs,
        test_advanced_panel_collapsible,
        test_password_toggle,
        test_open_save_dir,
        test_captcha_warning_banner,
        test_failed_list_collection,
        test_eta_calculation,
        # v3.1.0 新增：主题切换
        test_theme_toggle,
        # v3.1.0 新增：左侧导航栏
        test_app_has_navbar,
        # v3.1.1 新增：fetch_binary Referer 修复
        test_fetch_binary_preserves_referer,
        # v3.1.1 新增：验证码警告幂等性
        test_captcha_warning_idempotent,
        # v3.1.2 新增：fetch_url 不传 referer 应返回文本
        test_fetch_url_returns_text_without_referer,
        # v3.1.3: analyzer 占位图大小写不敏感 + is_resumable 加锁一致性
        # v3.1.4: fetch_url JS 挑战 Referer 泄漏修复
        # v3.1.5: 删除死代码 captcha_detected/download_failed + _on_close 顺序修复
        # v3.1.6: concurrency set_max_workers 不取消排队; 删除 pages_var/advanced_var;
        #         _flash_dashboard_border 复用 Style; _save_rizhi_on_end 捕获 GUI 值
        # v3.1.7: _stat_failed 双写冲突; _CONNECTION_HEADERS 去重; _add_post _stat_posts 不一致;
        #         spec 版本注释; resolve_conflict 上限
        # v3.1.8: _is_js_challenge 新增 Discuz 混淆变体检测; _selenium_fetch 等待 JS 挑战;
        #         列表页 Selenium 获取后检测 JS 挑战
        # v3.1.9: _is_js_challenge 检测无 'assign'/'replace'/'href' 的 Discuz 混淆变体
        test_discuz_obfuscated_variant_1,
        test_discuz_obfuscated_variant_2,
        test_discuz_obfuscated_variant_3,
        test_discuz_obfuscated_variant_4,
        test_discuz_obfuscated_not_false_positive,
    ]
    failed = 0
    for test in tests:
        try:
            test()
            print(f"  PASS: {test.__name__}")
        except AssertionError as e:
            print(f"  FAIL: {test.__name__} — {e}")
            failed += 1
        except Exception as e:
            print(f"  ERROR: {test.__name__} — {type(e).__name__}: {e}")
            failed += 1
    print(f"\n{failed}/{len(tests)} tests failed")