# -*- coding: utf-8 -*-
"""
图片下载器模块
负责下载图片到指定目录，支持 Content-Type 校验、重试、断点续传
"""

import os
import time
import tempfile
import logging

import requests

from src.config import (
    IMAGE_DOWNLOAD_TIMEOUT,
    ALLOWED_IMAGE_TYPES,
)
from src.namer import resolve_conflict
from src.utils import create_session, fetch_binary

logger = logging.getLogger("crawler")


def _atomic_write(target_path, content):
    """
    原子写入：先写到同目录下的临时文件，成功后再 os.replace 替换目标。
    避免中途抛出异常（磁盘满、权限、网络中断）留下残缺的目标文件。

    - Windows 下 os.replace 支持覆盖已有文件（Python 3.3+）。
    - 抛出异常时保证清理临时文件。
    """
    directory = os.path.dirname(target_path) or "."
    os.makedirs(directory, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(
        prefix=".tmp_crawler_",
        suffix=os.path.splitext(target_path)[1] or ".bin",
        dir=directory,
    )
    try:
        with os.fdopen(fd, "wb") as fh:
            fh.write(content)
        os.replace(tmp_path, target_path)
    except Exception:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass
        raise


def download_image(url, save_dir, filename, session=None, proxies=None, max_proxy_retries=2):
    """
    下载单张图片到指定目录

    参数:
        url: 图片 URL
        save_dir: 保存目录路径
        filename: 目标文件名（含扩展名）
        session: requests.Session（可选）
        proxies: 代理配置字典，如 {"http": "...", "https": "..."}（可选）
        max_proxy_retries: 代理下载失败时的最大重试次数（默认 2）

    返回:
        (success: bool, filepath: str, error_msg: str)
    """
    try:
        os.makedirs(save_dir, exist_ok=True)

        if proxies:
            # 代理下载路径：直接使用 session.get + proxies
            if session is None:
                session = create_session()

            content = None
            content_type = None
            last_error = None

            for attempt in range(max_proxy_retries + 1):
                try:
                    response = session.get(
                        url, timeout=IMAGE_DOWNLOAD_TIMEOUT,
                        proxies=proxies, allow_redirects=True, stream=True,
                    )
                    response.raise_for_status()
                    content_type = response.headers.get("Content-Type", "").split(";")[0].strip().lower()
                    content = response.content
                    break
                except requests.exceptions.HTTPError as e:
                    if e.response is not None:
                        if e.response.status_code == 429:
                            return False, "", "RATE_LIMIT_429"
                        elif e.response.status_code == 403:
                            return False, "", "RATE_LIMIT_403"
                    last_error = e
                    logger.warning(f"代理下载 HTTP 错误 (第{attempt + 1}次): {url}")
                except requests.exceptions.Timeout as e:
                    last_error = e
                    logger.warning(f"代理下载超时 (第{attempt + 1}次): {url}")
                except requests.exceptions.ConnectionError as e:
                    logger.warning(f"代理连接错误 (第{attempt + 1}次): {url}")
                    return False, "", "PROXY_FAILED"
                except Exception as e:
                    last_error = e
                    logger.warning(f"代理下载异常 (第{attempt + 1}次): {url} - {e}")

                if attempt < max_proxy_retries:
                    time.sleep(2 ** attempt)

            if content is None:
                return False, "", f"代理下载失败: {last_error}"
        else:
            # 非代理路径：使用 fetch_binary
            try:
                content, content_type = fetch_binary(
                    url, session=session, timeout=IMAGE_DOWNLOAD_TIMEOUT,
                )
            except requests.exceptions.HTTPError as e:
                if e.response is not None:
                    if e.response.status_code == 429:
                        return False, "", "RATE_LIMIT_429"
                    elif e.response.status_code == 403:
                        return False, "", "RATE_LIMIT_403"
                return False, "", f"下载失败: {e}"
            except Exception as e:
                return False, "", f"下载失败: {e}"

        # Content-Type 校验
        if content_type and content_type not in ALLOWED_IMAGE_TYPES:
            logger.warning(f"非图片 Content-Type '{content_type}'，跳过: {url}")
            return False, "", f"非图片类型: {content_type}"

        # 如果 Content-Type 与文件名扩展名不一致，尝试修正扩展名
        if content_type in ALLOWED_IMAGE_TYPES:
            from src.config import CONTENT_TYPE_TO_EXT
            expected_ext = CONTENT_TYPE_TO_EXT.get(content_type)
            if expected_ext:
                current_name, current_ext = os.path.splitext(filename)
                if current_ext.lower() != expected_ext:
                    filename = current_name + expected_ext

        # 解决重名冲突
        filepath = os.path.join(save_dir, filename)
        filepath = resolve_conflict(filepath)

        # 原子写入（防止留下残缺文件）
        _atomic_write(filepath, content)

        file_size = len(content)
        logger.info(f"图片下载成功: {os.path.basename(filepath)} ({file_size} bytes)")
        return True, filepath, ""

    except Exception as e:
        logger.error(f"图片保存失败: {filename} - {e}")
        return False, "", f"保存失败: {e}"
