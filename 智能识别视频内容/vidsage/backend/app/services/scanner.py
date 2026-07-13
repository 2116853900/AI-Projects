from __future__ import annotations

import os
from pathlib import Path
from typing import Optional

VIDEO_EXTENSIONS = {'.mp4', '.mov', '.avi', '.mkv', '.wmv', '.flv', '.webm'}


def _scan_node(node_path: Path, renamed_set: Optional[set] = None, depth: int = 0, max_depth: int = 10) -> dict | None:
    if depth > max_depth:
        return None

    if renamed_set is None:
        renamed_set = set()

    node = {
        "name": node_path.name or str(node_path),
        "path": str(node_path),
    }

    if node_path.is_dir():
        node["directories"] = []
        node["files"] = []
        try:
            entries = sorted(node_path.iterdir(), key=lambda e: (not e.is_dir(), e.name.lower()))
            for entry in entries:
                child = _scan_node(entry, renamed_set, depth + 1, max_depth)
                if child is None:
                    continue
                if entry.is_dir():
                    node["directories"].append(child)
                else:
                    ext = entry.suffix.lower()
                    if ext not in VIDEO_EXTENSIONS:
                        continue
                    child["renamed"] = str(entry) in renamed_set
                    node["files"].append(child)
        except PermissionError:
            pass
        node["children"] = node.pop("directories")
        return node
    else:
        ext = node_path.suffix.lower()
        if ext not in VIDEO_EXTENSIONS:
            return None
        stat = node_path.stat()
        node["size"] = stat.st_size
        node["ext"] = ext
        node["renamed"] = str(node_path) in renamed_set
        return node


def _count_video_files(node: dict) -> int:
    if node is None:
        return 0
    count = 0
    for f in node.get("files", []):
        if f.get("ext") in VIDEO_EXTENSIONS:
            count += 1
    for child in node.get("children", []):
        count += _count_video_files(child)
    return count


def _count_renamed_files(node: dict) -> int:
    if node is None:
        return 0
    count = 0
    for f in node.get("files", []):
        if f.get("renamed", False):
            count += 1
    for child in node.get("children", []):
        count += _count_renamed_files(child)
    return count


def scan_directory(root_path: str, renamed_set: Optional[set] = None) -> dict:
    """Scan a directory tree for video files, returning a tree with counts.

    This is distinct from the build_directory_tree in routes.py which returns
    DirectoryNode Pydantic models for API responses. This function returns
    plain dicts with video count and renamed count statistics.
    """
    path_obj = Path(root_path)
    if not path_obj.exists():
        return {
            "root": root_path,
            "directories": [],
            "total_files": 0,
            "total_renamed": 0,
            "error": f"Path not found: {root_path}",
        }
    if not path_obj.is_dir():
        return {
            "root": root_path,
            "directories": [],
            "total_files": 0,
            "total_renamed": 0,
            "error": f"Path is not a directory: {root_path}",
        }

    if renamed_set is None:
        renamed_set = set()

    tree = _scan_node(path_obj, renamed_set)
    if tree is None:
        return {
            "root": root_path,
            "directories": [],
            "total_files": 0,
            "total_renamed": 0,
        }

    total_files = _count_video_files(tree)
    total_renamed = _count_renamed_files(tree)

    return {
        "root": root_path,
        "directories": tree.get("children", []),
        "total_files": total_files,
        "total_renamed": total_renamed,
    }
