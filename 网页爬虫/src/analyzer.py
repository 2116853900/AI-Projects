# -*- coding: utf-8 -*-
"""
页面分析模块
针对 Discuz/BBS 论坛深度优化：帖子识别、图片提取(file/zoomfile)、分页
"""
import re
import logging
from dataclasses import dataclass
from typing import List, Set
from urllib.parse import urlparse, urljoin

from bs4 import BeautifulSoup

from src.config import IMAGE_EXTENSIONS
from src.utils import normalize_url

logger = logging.getLogger("crawler")


@dataclass
class Post:
    title: str
    url: str

@dataclass
class ImageInfo:
    url: str
    extension: str = ""


# ==================== 帖子提取 (Discuz 优先) ====================

def extract_posts_from_page(html, base_url):
    """
    从列表页提取所有帖子标题和链接
    优先使用 Discuz normalthread 模式，兼容通用选择器降级
    """
    soup = BeautifulSoup(html, "lxml")
    posts: List[Post] = []
    seen_tids: Set[str] = set()

    # === 策略1: Discuz normalthread_ 模式（最可靠） ===
    for tbody in soup.find_all("tbody", id=re.compile(r"normalthread_\d+")):
        th = tbody.find("th")
        if not th:
            continue
        a_tag = th.find("a", class_="s") or th.find("a", class_="xst") or th.find("a")
        if not a_tag:
            continue
        href = a_tag.get("href", "").strip()
        if not href:
            continue
        full_url = normalize_url(href, base_url)
        tid_match = re.search(r'tid=(\d+)', full_url)
        if not tid_match:
            continue
        tid = tid_match.group(1)
        if tid in seen_tids:
            continue
        title = a_tag.get_text(strip=True)
        if not title:
            continue
        seen_tids.add(tid)
        posts.append(Post(title=title, url=full_url))

    if posts:
        logger.info(f"[Discuz normalthread] 提取到 {len(posts)} 个帖子")
        return posts

    # === 策略2: 通用 viewthread/tid 链接 ===
    all_a = soup.find_all("a", href=re.compile(r'(?:viewthread|tid=|thread-|showthread)', re.IGNORECASE))
    for a in all_a:
        title = a.get_text(strip=True)
        href = a.get("href", "")
        if not title or len(title) < 2:
            continue
        full_url = normalize_url(href, base_url)
        tid_match = re.search(r'(?:tid=|thread-)(\d+)', full_url)
        if not tid_match:
            continue
        tid = tid_match.group(1)
        if tid in seen_tids:
            continue
        seen_tids.add(tid)
        posts.append(Post(title=title, url=full_url))

    if posts:
        logger.info(f"[viewthread 链接] 提取到 {len(posts)} 个帖子")
        return posts

    # === 策略3: 通用选择器降级 ===
    selectors = [
        "article h2 a, article h3 a",
        "h2.entry-title a, h1.entry-title a",
        "h2.post-title a, h3.post-title a",
        "div[class*='post'] h2 a",
        "div[class*='article'] h2 a",
        "li h3 a", "li h2 a",
        "table tbody tr th a",
    ]
    seen_urls: Set[str] = set()
    for selector in selectors:
        try:
            for el in soup.select(selector):
                a_tag = el if el.name == "a" else (el.find("a") if hasattr(el, "find") else None)
                if not a_tag:
                    continue
                title = a_tag.get_text(strip=True)
                href = a_tag.get("href", "")
                if not title or len(title) < 2 or not href:
                    continue
                url = normalize_url(href, base_url)
                if url not in seen_urls:
                    posts.append(Post(title=title, url=url))
                    seen_urls.add(url)
            if len(posts) >= 2:
                logger.info(f"[通用选择器] 提取到 {len(posts)} 个帖子")
                return posts
        except Exception:
            continue

    logger.info(f"提取到 {len(posts)} 个帖子")
    return posts


# ==================== 分页 ====================

def get_next_page_url(html, base_url):
    """从页面提取下一页链接（支持 Discuz 的 nxt 类、文字匹配、rel=next）"""
    soup = BeautifulSoup(html, "lxml")

    # 1. Discuz "nxt" class
    a = soup.find("a", class_="nxt")
    if a and a.get("href"):
        url = normalize_url(a["href"], base_url)
        if url:
            return url

    # 2. 文字 "下一页"
    a = soup.find("a", string=re.compile(r"下一页|下一頁|next", re.IGNORECASE))
    if a and a.get("href"):
        url = normalize_url(a["href"], base_url)
        if url:
            return url

    # 3. rel=next
    a = soup.select_one("a[rel='next']")
    if a and a.get("href"):
        url = normalize_url(a["href"], base_url)
        if url:
            return url

    # 4. class 含 next（但不含 prev）
    for a in soup.find_all("a", class_=re.compile(r"next", re.IGNORECASE)):
        cls = " ".join(a.get("class", []) or []).lower()
        if "prev" not in cls and a.get("href"):
            url = normalize_url(a["href"], base_url)
            if url:
                return url

    return None


# ==================== 图片提取 ====================

# Discuz 帖子内容区域选择器（按优先级排列）
_CONTENT_SELECTORS = [
    "td.t_f", "div.t_f", "div.t_fsz",
    "div.article-content", "div.entry-content",
    "div.post-content", "div.postbody",
    "div.content", "div.message",
    "article", "div.post", "div[id^='post_']",
    "div[class*='content']", "div[class*='article']",
    "div[class*='message']", "div[class*='post']",
]


def _is_avatar_or_icon(img_tag):
    """
    智能判断图片是否为头像/图标/签名等非内容图片
    排除 file/zoomfile 的内容图（Discuz 附件）
    """
    src = (img_tag.get("src") or "").lower()
    alt = (img_tag.get("alt") or "").lower()
    cls = " ".join(img_tag.get("class", []) or []).lower()
    file_attr = img_tag.get("file", "")
    zoomfile = img_tag.get("zoomfile", "")

    # ★ 有 file/zoomfile 的一定是内容图（Discuz 附件），不拦截
    if file_attr or zoomfile:
        return False

    # ★ 检查父元素（头像通常在特定的容器中）
    parent = img_tag.parent
    parent_id = (parent.get("id") or "").lower() if parent else ""
    parent_cls = " ".join(parent.get("class", []) or []).lower() if parent else ""
    # 上溯两级（有些头像在 <a><img> 结构中）
    grandparent = parent.parent if parent else None
    grandparent_cls = " ".join(grandparent.get("class", []) or []).lower() if grandparent else ""

    # 合并所有需要检查的 class/id
    combined_cls = f"{cls} {parent_cls} {grandparent_cls}"
    combined_id = parent_id

    # class 关键词（头像/图标/签名/UI 元素）
    class_keywords = [
        "avatar", "avtr", "portrait", "profile-img",
        "icon", "logo", "badge", "medal", "level",
        "smiley", "smile", "emoticon", "face",
        "banner", "ad", "advertisement",
        "btn", "button", "action", "operate",
        "signature", "sig", "vm",
        "pattl", "mng",  # 楼层头像/管理图标
        "card_gender", "card_",  # 用户卡片
        "online", "offline",  # 状态图标
        "attach_noperm",  # 无权限查看附件
    ]
    if any(kw in combined_cls for kw in class_keywords):
        return True
    if any(kw in combined_id for kw in class_keywords):
        return True

    # src 路径关键词（头像/图标/UI 资源路径）
    src_keywords = [
        "avatar", "avtr", "portrait",
        "/icon/", "/icons/", "logo",
        "/badge/", "/badges/",
        "/face/", "/faces/",
        "/smiley/", "/smilies/", "/emoticon/",
        "/uc_server/avatar", "/uc/data/avatar",
        "/static/image/common/none.gif",
        "/static/image/common/",
        "/images/common/",
        "/static/image/filetype/",  # 文件类型图标
        "card_gender",  # 性别图标
        "online", "offline",  # 状态图标
    ]
    for kw in src_keywords:
        if kw in src:
            return True

    # alt 关键词
    alt_keywords = ["头像", "图标", "logo", "勋章", "表情", "等级",
                    "avatar", "icon", "badge", "emoji", "在线", "离线"]
    if any(kw in alt for kw in alt_keywords):
        return True

    # 尺寸检测（小图通常是头像/图标）
    width = img_tag.get("width")
    height = img_tag.get("height")
    style = img_tag.get("style", "")
    if width and height:
        try:
            w, h = int(width), int(height)
            if w < 60 or h < 60:
                return True
            if 50 <= w <= 120 and 50 <= h <= 120 and abs(w - h) < 20:
                return True  # 正方形小图 = 头像
        except (ValueError, TypeError):
            pass
    # 从 style 中检测尺寸
    if "width" in style and "height" in style:
        w_match = re.search(r'width\s*:\s*(\d+)px', style)
        h_match = re.search(r'height\s*:\s*(\d+)px', style)
        if w_match and h_match:
            try:
                w, h = int(w_match.group(1)), int(h_match.group(1))
                if w < 60 or h < 60:
                    return True
            except (ValueError, TypeError):
                pass

    return False


def _extract_image_url(img_tag):
    """
    从 img 标签提取真实图片 URL
    Discuz 附件使用 file= 或 zoomfile= 属性存储真实 URL
    src 是 placeholder (static/image/common/none.gif)
    Lazy-load 图片使用 data-src / data-original / lazy-src 属性
    """
    # 1. Discuz 附件属性（最高优先级）
    file_attr = img_tag.get("file", "")
    zoomfile = img_tag.get("zoomfile", "")

    if file_attr:
        return file_attr.strip()
    if zoomfile:
        return zoomfile.strip()

    # 2. Lazy-load 属性（data-src / data-original / lazy-src）
    data_src = img_tag.get("data-src", "")
    data_original = img_tag.get("data-original", "")
    lazy_src = img_tag.get("lazy-src", "")

    # 过滤无效 URL（javascript: / data: / 空白）
    def _valid_url(url):
        return url and not url.startswith("javascript:") and not url.startswith("data:")

    if _valid_url(data_src):
        return data_src.strip()
    if _valid_url(data_original):
        return data_original.strip()
    if _valid_url(lazy_src):
        return lazy_src.strip()

    # 3. 标准 src 属性
    src = img_tag.get("src", "").strip()
    return src


def extract_images_from_post(html, base_url, max_images=None):
    """从帖子详情页提取内容图片（Discuz 附件优先，智能过滤头像）

    Args:
        html: 帖子页面 HTML
        base_url: 基础 URL
        max_images: 最多提取图片数，None=全部，1=仅第一张
    """
    if not html:
        return []

    soup = BeautifulSoup(html, "lxml")
    images: List[ImageInfo] = []
    seen_urls: Set[str] = set()

    # 找到内容区域
    all_img_tags = []
    found = False
    for sel in _CONTENT_SELECTORS:
        try:
            for container in soup.select(sel):
                imgs = container.find_all("img")
                if imgs:
                    all_img_tags.extend(imgs)
                    found = True
            if found:
                break
        except Exception:
            continue

    if not found:
        all_img_tags = soup.find_all("img")

    for img in all_img_tags:
        # 获取真实图片 URL
        actual_url = _extract_image_url(img)
        if not actual_url:
            continue
        # 跳过占位图（大小写不敏感）
        if actual_url.lower() == "static/image/common/none.gif":
            continue
        # 跳过 data URI
        if actual_url.startswith("data:"):
            continue

        # 检查是否头像
        if _is_avatar_or_icon(img):
            continue

        # 补全相对路径
        full_url = normalize_url(actual_url, base_url)
        if not full_url or full_url in seen_urls:
            continue
        seen_urls.add(full_url)

        ext = _get_image_ext(full_url)
        images.append(ImageInfo(url=full_url, extension=ext))

        # 如果设置了最大图片数，达到上限后停止
        if max_images and len(images) >= max_images:
            break

    logger.info(f"从帖子提取到 {len(images)} 张内容图片")
    return images


def _get_image_ext(url):
    path = urlparse(url).path.lower()
    for ext in IMAGE_EXTENSIONS:
        if path.endswith(ext):
            return ".jpg" if ext == ".jpeg" else ext
    return ".jpg"
