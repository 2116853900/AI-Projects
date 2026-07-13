from __future__ import annotations

import uuid
from datetime import datetime
from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field


class TaskStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    SKIPPED = "skipped"


class ProcessingMode(str, Enum):
    VIDEO = "video"
    AUDIO = "audio"
    BOTH = "both"


class DirectoryNode(BaseModel):
    name: str
    path: str
    type: str
    children: Optional[list[DirectoryNode]] = None
    size: Optional[int] = None
    ext: Optional[str] = None


class ScanRequest(BaseModel):
    path: str


class ScanResponse(BaseModel):
    tree: DirectoryNode


class TaskSubmitRequest(BaseModel):
    video_paths: list[str]
    mode: ProcessingMode = ProcessingMode.BOTH
    style_examples: list[str] = []


class TaskItem(BaseModel):
    id: int
    video_path: str
    video_name: str
    status: TaskStatus
    priority: int = 0
    retry_count: int = 0
    session_id: str
    created_at: datetime
    updated_at: datetime


class TaskStatusResponse(BaseModel):
    tasks: list[TaskItem]
    total: int
    pending: int
    processing: int
    completed: int
    failed: int
    skipped: int
    is_paused: bool = False


class RenamePreviewItem(BaseModel):
    id: int
    original_path: str
    original_name: str
    new_name: str
    directory: str


class RenameApplyRequest(BaseModel):
    session_id: Optional[str] = None
    items: list[RenamePreviewItem]


class RenameUndoRequest(BaseModel):
    session_id: str


class StyleAnalyzeRequest(BaseModel):
    file_paths: list[str]


class StyleProfileResponse(BaseModel):
    profile: dict
    examples_count: int


class StyleOptimizeRequest(BaseModel):
    profile: dict
    optimization_targets: list[str] = []


class StyleOptimizeResponse(BaseModel):
    optimized_profile: dict
    changes: list[dict]


class HardwareStatsResponse(BaseModel):
    gpu_name: str = ""
    gpu_available: bool = False
    gpu_memory_total: int = 0
    gpu_memory_used: int = 0
    gpu_memory_free: int = 0
    gpu_utilization: int = 0
    gpu_temperature: int = 0
    cpu_percent: float = 0.0
    ram_total: int = 0
    ram_used: int = 0
    ram_free: int = 0
    ram_percent: float = 0.0


class ApiKeyRequest(BaseModel):
    provider: str
    api_key: str


class ApiKeyStatusResponse(BaseModel):
    provider: str
    configured: bool


class MessageResponse(BaseModel):
    message: str
    session_id: str = Field(default_factory=lambda: uuid.uuid4().hex)
