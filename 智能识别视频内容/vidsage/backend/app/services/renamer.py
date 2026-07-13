from __future__ import annotations

import asyncio
import os
import uuid
from pathlib import Path
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import (
    async_session,
    add_rename_log,
    get_rename_logs_by_session,
)


class SafeRenamer:
    def __init__(self, session_id: str = ""):
        self.session_id = session_id or uuid.uuid4().hex[:12]
        self.rename_history: list[dict] = []
        self._lock = asyncio.Lock()

    async def preview_rename(
        self, original_path: str, new_name: str, ext: str
    ) -> dict:
        original = Path(original_path)
        if not ext and original.suffix:
            ext = original.suffix

        new_full_name = f"{new_name}{ext}" if ext and not new_name.endswith(ext) else new_name
        new_path = original.parent / new_full_name

        exists = new_path.exists()
        valid = self._validate_filename(new_full_name)

        preview = {
            "original_path": str(original),
            "original_name": original.name,
            "new_name": new_full_name,
            "new_path": str(new_path),
            "directory": str(original.parent),
            "exists": exists,
            "valid": valid,
            "conflict": exists and str(new_path) != str(original),
        }

        return preview

    @staticmethod
    def _validate_filename(filename: str) -> bool:
        if not filename or not filename.strip():
            return False

        illegal = set(r'\/:*?"<>|')
        if any(c in filename for c in illegal):
            return False

        if len(filename) > 255:
            return False

        reserved_names = {
            "CON", "PRN", "AUX", "NUL",
            "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
            "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
        }
        stem = Path(filename).stem.upper()
        if stem in reserved_names:
            return False

        return True

    async def execute_rename(
        self, original_path: str, new_name: str, ext: str
    ) -> bool:
        async with self._lock:
            preview = await self.preview_rename(original_path, new_name, ext)

            if not preview["valid"]:
                await self._log_rename(
                    original_path=original_path,
                    original_name=preview["original_name"],
                    new_name=preview["new_name"],
                    directory=preview["directory"],
                    status="failed",
                    error_message="Invalid filename",
                )
                return False

            if preview["conflict"]:
                await self._log_rename(
                    original_path=original_path,
                    original_name=preview["original_name"],
                    new_name=preview["new_name"],
                    directory=preview["directory"],
                    status="failed",
                    error_message="Target file already exists",
                )
                return False

            try:
                original = Path(original_path)
                new_path = Path(preview["new_path"])

                if not original.exists():
                    await self._log_rename(
                        original_path=original_path,
                        original_name=preview["original_name"],
                        new_name=preview["new_name"],
                        directory=preview["directory"],
                        status="failed",
                        error_message="Original file not found",
                    )
                    return False

                os.rename(str(original), str(new_path))

                await self._log_rename(
                    original_path=original_path,
                    original_name=preview["original_name"],
                    new_name=preview["new_name"],
                    directory=preview["directory"],
                    status="applied",
                )

                self.rename_history.append({
                    "original_path": original_path,
                    "new_path": str(new_path),
                    "original_name": preview["original_name"],
                    "new_name": preview["new_name"],
                })

                return True
            except Exception as e:
                await self._log_rename(
                    original_path=original_path,
                    original_name=preview["original_name"],
                    new_name=preview["new_name"],
                    directory=preview["directory"],
                    status="failed",
                    error_message=str(e),
                )
                return False

    async def batch_rename(self, rename_list: list[dict]) -> dict:
        success_count = 0
        fail_count = 0
        details: list[dict] = []

        for item in rename_list:
            original_path = item.get("original_path", "")
            new_name = item.get("new_name", "")
            ext = item.get("ext", "")

            result = await self.execute_rename(original_path, new_name, ext)
            if result:
                success_count += 1
            else:
                fail_count += 1

            details.append({
                "original_path": original_path,
                "new_name": new_name,
                "success": result,
            })

        return {
            "total": len(rename_list),
            "success": success_count,
            "failed": fail_count,
            "details": details,
        }

    async def undo_session(self) -> dict:
        success_count = 0
        fail_count = 0

        async with async_session() as session:
            logs = await get_rename_logs_by_session(session, self.session_id)
            applied_logs = [log for log in logs if log.status == "applied"]

            for log_item in applied_logs:
                try:
                    current_path = Path(log_item.directory) / log_item.new_name
                    original_path = Path(log_item.original_path)

                    if not current_path.exists():
                        fail_count += 1
                        continue

                    if original_path.exists():
                        # Swap: ensure no data loss by using a temporary intermediary
                        temp_path = original_path.parent / f"_undo_temp_{uuid.uuid4().hex[:8]}_{original_path.name}"
                        try:
                            original_path.rename(temp_path)
                            current_path.rename(original_path)
                            temp_path.rename(current_path)
                        except Exception:
                            # Rollback: if temp was moved, move it back
                            if temp_path.exists():
                                try:
                                    temp_path.rename(original_path)
                                except Exception:
                                    pass
                            raise
                    else:
                        current_path.rename(original_path)
                    success_count += 1
                except Exception:
                    fail_count += 1

        return {
            "total": len(applied_logs),
            "success": success_count,
            "failed": fail_count,
        }

    async def _log_rename(
        self,
        original_path: str,
        original_name: str,
        new_name: str,
        directory: str,
        status: str,
        error_message: Optional[str] = None,
    ):
        try:
            async with async_session() as session:
                await add_rename_log(
                    session=session,
                    original_path=original_path,
                    original_name=original_name,
                    new_name=new_name,
                    directory=directory,
                    session_id=self.session_id,
                    status=status,
                    error_message=error_message,
                )
        except Exception:
            pass

    def get_renamed_files_set(self) -> set:
        return {
            item["new_path"]
            for item in self.rename_history
        }
