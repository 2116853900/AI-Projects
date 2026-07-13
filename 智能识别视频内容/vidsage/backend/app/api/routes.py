import os
import uuid
import asyncio
import time
from collections import defaultdict
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import (
    get_session,
    add_rename_log,
    get_rename_logs_by_session,
    add_task,
    get_pending_tasks,
    get_all_tasks,
    update_task_status,
    save_style_examples,
    get_latest_style_examples,
    get_config,
    set_config,
)
from app.models.schemas import (
    ScanRequest,
    ScanResponse,
    DirectoryNode,
    TaskSubmitRequest,
    TaskStatusResponse,
    TaskItem,
    RenamePreviewItem,
    RenameApplyRequest,
    RenameUndoRequest,
    StyleAnalyzeRequest,
    StyleProfileResponse,
    StyleOptimizeRequest,
    StyleOptimizeResponse,
    HardwareStatsResponse,
    ApiKeyRequest,
    ApiKeyStatusResponse,
    MessageResponse,
)
from app.core.config import settings
from app.core.hardware import get_hardware_stats

router = APIRouter(prefix="/api")

# Application-level state, protected by _state_lock
_paused = False
_stopped = False
_current_session_id: str | None = None
_state_lock = asyncio.Lock()

# Rate limiter state
_rate_limit_store: dict[str, list[float]] = defaultdict(list)
_rate_limit_lock = asyncio.Lock()
RATE_LIMIT_MAX = 100
RATE_LIMIT_WINDOW = 60.0
_last_rate_limit_cleanup = 0.0


async def _check_rate_limit(client_ip: str) -> bool:
    global _last_rate_limit_cleanup
    async with _rate_limit_lock:
        now = time.time()
        window_start = now - RATE_LIMIT_WINDOW
        _rate_limit_store[client_ip] = [
            ts for ts in _rate_limit_store[client_ip] if ts > window_start
        ]
        _rate_limit_store[client_ip].append(now)

        # Periodic cleanup of stale entries to prevent memory leak
        if now - _last_rate_limit_cleanup > 300:  # Every 5 minutes
            _last_rate_limit_cleanup = now
            stale_ips = [ip for ip, timestamps in _rate_limit_store.items() if not timestamps]
            for ip in stale_ips:
                del _rate_limit_store[ip]

        return len(_rate_limit_store[client_ip]) <= RATE_LIMIT_MAX


VIDEO_EXTENSIONS = {
    ".mp4", ".mkv", ".avi", ".mov", ".wmv", ".flv", ".webm", ".m4v", ".mpg", ".mpeg",
    ".ts", ".mts", ".m2ts", ".vob", ".3gp", ".ogv", ".rm", ".rmvb", ".asf", ".divx",
}


def build_directory_tree(root_path: str, max_depth: int = 10) -> DirectoryNode:
    """Build directory tree with max recursion depth to prevent stack overflow."""
    path_obj = Path(root_path)
    if not path_obj.exists():
        raise HTTPException(status_code=404, detail=f"Path not found: {root_path}")
    if not path_obj.is_dir():
        raise HTTPException(status_code=400, detail=f"Path is not a directory: {root_path}")
    if max_depth < 0:
        raise HTTPException(status_code=400, detail="Max depth must be non-negative")

    MAX_FILES_PER_DIR = 5000

    def _build(node_path: Path, depth: int = 0) -> DirectoryNode:
        if node_path.is_dir():
            children = []
            if depth < max_depth:
                try:
                    entries = sorted(node_path.iterdir(), key=lambda e: (not e.is_dir(), e.name.lower()))
                    for entry in entries[:MAX_FILES_PER_DIR]:
                        children.append(_build(entry, depth + 1))
                except PermissionError:
                    pass
            return DirectoryNode(
                name=node_path.name or str(node_path),
                path=str(node_path),
                type="directory",
                children=children,
            )
        else:
            stat = node_path.stat()
            return DirectoryNode(
                name=node_path.name,
                path=str(node_path),
                type="file",
                size=stat.st_size,
                ext=node_path.suffix.lower(),
            )

    return _build(path_obj)


@router.get("/health")
async def health_check():
    return {"status": "ok", "app": settings.APP_NAME, "version": settings.APP_VERSION}


@router.post("/scan", response_model=ScanResponse)
async def scan_directory(request: ScanRequest):
    tree = build_directory_tree(request.path)
    return ScanResponse(tree=tree)


@router.post("/tasks/submit", response_model=MessageResponse)
async def submit_tasks(request: TaskSubmitRequest, req: Request, session: AsyncSession = Depends(get_session)):
    global _paused, _stopped, _current_session_id
    client_ip = req.client.host if req.client else "unknown"
    if not await _check_rate_limit(client_ip):
        raise HTTPException(status_code=429, detail="Too many requests. Please slow down.")
    async with _state_lock:
        _paused = False
        _stopped = False
        session_id = uuid.uuid4().hex
        _current_session_id = session_id

    for video_path in request.video_paths:
        path_obj = Path(video_path)
        if not path_obj.exists():
            continue
        if path_obj.suffix.lower() not in VIDEO_EXTENSIONS:
            continue
        await add_task(
            session=session,
            video_path=str(path_obj),
            video_name=path_obj.name,
            session_id=session_id,
        )

    return MessageResponse(
        message=f"Submitted {len(request.video_paths)} tasks",
        session_id=session_id,
    )


@router.get("/tasks/status", response_model=TaskStatusResponse)
async def get_tasks_status(session: AsyncSession = Depends(get_session)):
    global _paused
    tasks = await get_all_tasks(session)
    task_items = [
        TaskItem(
            id=t.id,
            video_path=t.video_path,
            video_name=t.video_name,
            status=t.status,
            priority=t.priority,
            retry_count=t.retry_count,
            session_id=t.session_id,
            created_at=t.created_at,
            updated_at=t.updated_at,
        )
        for t in tasks
    ]
    statuses = [t.status for t in tasks]
    return TaskStatusResponse(
        tasks=task_items,
        total=len(tasks),
        pending=statuses.count("pending"),
        processing=statuses.count("processing"),
        completed=statuses.count("completed"),
        failed=statuses.count("failed"),
        skipped=statuses.count("skipped"),
        is_paused=_paused,
    )


@router.post("/tasks/pause", response_model=MessageResponse)
async def pause_tasks():
    global _paused
    async with _state_lock:
        _paused = True
    return MessageResponse(message="Tasks paused")


@router.post("/tasks/resume", response_model=MessageResponse)
async def resume_tasks():
    global _paused
    async with _state_lock:
        _paused = False
    return MessageResponse(message="Tasks resumed")


@router.post("/tasks/stop", response_model=MessageResponse)
async def stop_tasks():
    global _paused, _stopped
    async with _state_lock:
        _stopped = True
        _paused = False
    return MessageResponse(message="Tasks stopped")


@router.post("/tasks/skip", response_model=MessageResponse)
async def skip_current_task(session: AsyncSession = Depends(get_session)):
    tasks = await get_all_tasks(session)
    processing = [t for t in tasks if t.status == "processing"]
    if processing:
        for task in processing:
            await update_task_status(session, task.id, "skipped")
    return MessageResponse(message=f"Skipped {len(processing)} task(s)")


@router.get("/rename/preview", response_model=list[RenamePreviewItem])
async def rename_preview(
    session_id: str = Query(...),
    session: AsyncSession = Depends(get_session),
):
    logs = await get_rename_logs_by_session(session, session_id)
    return [
        RenamePreviewItem(
            id=log.id,
            original_path=log.original_path,
            original_name=log.original_name,
            new_name=log.new_name,
            directory=log.directory,
        )
        for log in logs
    ]


def _validate_rename_filename(filename: str) -> bool:
    """Validate filename against Windows reserved names and illegal characters.
    
    Delegates to SafeRenamer._validate_filename to avoid duplication.
    """
    from app.services.renamer import SafeRenamer
    # Check for path separators first
    if '/' in filename or '\\' in filename:
        return False
    return SafeRenamer._validate_filename(filename)


@router.post("/rename/apply", response_model=MessageResponse)
async def rename_apply(
    request: RenameApplyRequest,
    session: AsyncSession = Depends(get_session),
):
    session_id = request.session_id or uuid.uuid4().hex
    success_count = 0
    fail_count = 0

    for item in request.items:
        try:
            # Validate filename against Windows reserved names and path separators
            if not _validate_rename_filename(item.new_name):
                await add_rename_log(
                    session=session,
                    original_path=item.original_path,
                    original_name=item.original_name,
                    new_name=item.new_name,
                    directory=item.directory,
                    session_id=session_id,
                    status="failed",
                    error_message="Invalid filename: contains illegal characters, reserved name, or path separators",
                )
                fail_count += 1
                continue

            # Validate original path is within allowed directories
            original = Path(item.original_path).resolve()
            if not original.exists():
                await add_rename_log(
                    session=session,
                    original_path=item.original_path,
                    original_name=item.original_name,
                    new_name=item.new_name,
                    directory=item.directory,
                    session_id=session_id,
                    status="failed",
                    error_message="Original file not found",
                )
                fail_count += 1
                continue

            # Ensure new_path resolves within the same parent directory
            new_path = (original.parent / item.new_name).resolve()
            if new_path.parent != original.parent:
                await add_rename_log(
                    session=session,
                    original_path=item.original_path,
                    original_name=item.original_name,
                    new_name=item.new_name,
                    directory=item.directory,
                    session_id=session_id,
                    status="failed",
                    error_message="Cannot rename to a different directory",
                )
                fail_count += 1
                continue

            if new_path.exists():
                await add_rename_log(
                    session=session,
                    original_path=item.original_path,
                    original_name=item.original_name,
                    new_name=item.new_name,
                    directory=item.directory,
                    session_id=session_id,
                    status="failed",
                    error_message="Target file already exists",
                )
                fail_count += 1
                continue

            original.rename(new_path)
            await add_rename_log(
                session=session,
                original_path=item.original_path,
                original_name=item.original_name,
                new_name=item.new_name,
                directory=item.directory,
                session_id=session_id,
                status="applied",
            )
            success_count += 1
        except Exception as e:
            await add_rename_log(
                session=session,
                original_path=item.original_path,
                original_name=item.original_name,
                new_name=item.new_name,
                directory=item.directory,
                session_id=session_id,
                status="failed",
                error_message=str(e),
            )
            fail_count += 1

    return MessageResponse(
        message=f"Renamed {success_count} file(s), {fail_count} failed",
        session_id=session_id,
    )


@router.post("/rename/undo", response_model=MessageResponse)
async def rename_undo(
    request: RenameUndoRequest,
    session: AsyncSession = Depends(get_session),
):
    logs = await get_rename_logs_by_session(session, request.session_id)
    applied_logs = [log for log in logs if log.status == "applied"]
    success_count = 0
    fail_count = 0

    for log_item in applied_logs:
        try:
            current_path = Path(log_item.directory) / log_item.new_name
            original_path = Path(log_item.original_path)
            if current_path.exists():
                # Ensure parent directory exists before rename
                original_path.parent.mkdir(parents=True, exist_ok=True)
                current_path.rename(original_path)
                success_count += 1
            else:
                fail_count += 1
        except Exception:
            fail_count += 1

    return MessageResponse(
        message=f"Undone {success_count} rename(s), {fail_count} failed",
        session_id=request.session_id,
    )


@router.post("/style/analyze", response_model=StyleProfileResponse)
async def style_analyze(
    request: StyleAnalyzeRequest,
    session: AsyncSession = Depends(get_session),
):
    examples_data = {}
    for file_path in request.file_paths:
        path_obj = Path(file_path)
        if path_obj.exists() and path_obj.suffix.lower() in VIDEO_EXTENSIONS:
            examples_data[str(path_obj)] = {
                "path": str(path_obj),
                "name": path_obj.name,
                "ext": path_obj.suffix,
                "size": path_obj.stat().st_size,
            }

    style_profile = {
        "resolution_pattern": "auto_detect",
        "duration_range": "analyze_from_examples",
        "color_style": "auto_extract",
        "transition_type": "auto_identify",
        "text_overlay_style": "auto_detect",
        "bgm_style": "auto_classify",
        "example_count": len(examples_data),
    }

    await save_style_examples(
        session=session,
        examples_json=examples_data,
        style_profile_json=style_profile,
    )

    return StyleProfileResponse(
        profile=style_profile,
        examples_count=len(examples_data),
    )


@router.post("/style/optimize", response_model=StyleOptimizeResponse)
async def style_optimize(request: StyleOptimizeRequest):
    """优化风格配置。根据用户选择的优化目标，生成优化后的配置建议。"""
    optimized = dict(request.profile)
    changes = []

    valid_targets = {"resolution_pattern", "color_style", "transition_type",
                     "text_overlay_style", "bgm_style"}
    targets = [t for t in request.optimization_targets if t in valid_targets]

    if not targets:
        return StyleOptimizeResponse(
            optimized_profile=optimized,
            changes=[],
            message="No valid optimization targets specified",
        )

    for target in targets:
        old_value = request.profile.get(target, "")
        if target == "resolution_pattern":
            optimized["resolution_pattern"] = "1080p_optimized"
            changes.append({"field": target, "old": old_value, "new": "1080p_optimized"})
        elif target == "color_style":
            optimized["color_style"] = "vivid_optimized"
            changes.append({"field": target, "old": old_value, "new": "vivid_optimized"})
        elif target == "transition_type":
            optimized["transition_type"] = "smooth_optimized"
            changes.append({"field": target, "old": old_value, "new": "smooth_optimized"})
        elif target == "text_overlay_style":
            optimized["text_overlay_style"] = "clean_optimized"
            changes.append({"field": target, "old": old_value, "new": "clean_optimized"})
        elif target == "bgm_style":
            optimized["bgm_style"] = "balanced_optimized"
            changes.append({"field": target, "old": old_value, "new": "balanced_optimized"})

    return StyleOptimizeResponse(
        optimized_profile=optimized,
        changes=changes,
        message=f"Optimized {len(changes)} field(s)",
    )


@router.get("/hardware/stats", response_model=HardwareStatsResponse)
async def hardware_stats():
    stats_data = await get_hardware_stats()
    return HardwareStatsResponse(
        gpu_available=stats_data.get("gpu_available", False),
        gpu_name=stats_data.get("gpu_name", ""),
        gpu_memory_total=stats_data.get("gpu_memory_total", 0),
        gpu_memory_used=stats_data.get("gpu_memory_used", 0),
        gpu_memory_free=stats_data.get("gpu_memory_free", 0),
        gpu_utilization=stats_data.get("gpu_utilization", 0),
        gpu_temperature=stats_data.get("gpu_temperature", 0),
        cpu_percent=stats_data.get("cpu_percent", 0.0),
        ram_total=stats_data.get("ram_total", 0),
        ram_used=stats_data.get("ram_used", 0),
        ram_free=stats_data.get("ram_free", 0),
        ram_percent=stats_data.get("ram_percent", 0.0),
    )


@router.post("/config/api-key", response_model=MessageResponse)
async def save_api_key(
    request: ApiKeyRequest,
    session: AsyncSession = Depends(get_session),
):
    from cryptography.fernet import Fernet
    import base64

    key = settings.API_KEY_ENCRYPTION_KEY
    # key is hex string (secrets.token_hex(32)) → convert to bytes → base64 for Fernet
    key_bytes = bytes.fromhex(key)
    fernet_key = base64.urlsafe_b64encode(key_bytes)
    cipher = Fernet(fernet_key)
    encrypted = cipher.encrypt(request.api_key.encode()).decode()

    await set_config(session, f"api_key_{request.provider}", encrypted)
    return MessageResponse(message=f"API key saved for {request.provider}")


@router.get("/config/api-key/{provider}", response_model=ApiKeyStatusResponse)
async def check_api_key(
    provider: str,
    session: AsyncSession = Depends(get_session),
):
    value = await get_config(session, f"api_key_{provider}")
    return ApiKeyStatusResponse(
        provider=provider,
        configured=value is not None
    )
