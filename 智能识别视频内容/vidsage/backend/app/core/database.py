import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Column, Integer, String, Text, DateTime, Enum as SAEnum, JSON, select, update, delete
)
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings


def utcnow() -> datetime:
    """Return current UTC datetime without timezone info for SQLite compatibility."""
    return datetime.now(timezone.utc).replace(tzinfo=None)

engine = create_async_engine(
    f"sqlite+aiosqlite:///{settings.DATABASE_PATH}",
    echo=False,
)

async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class RenameLog(Base):
    __tablename__ = "rename_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    original_path = Column(String(1024), nullable=False)
    original_name = Column(String(512), nullable=False)
    new_name = Column(String(512), nullable=False)
    directory = Column(String(1024), nullable=False)
    status = Column(String(32), default="pending")
    session_id = Column(String(64), nullable=False, index=True)
    created_at = Column(DateTime, default=utcnow)
    error_message = Column(Text, nullable=True)


class TaskQueue(Base):
    __tablename__ = "task_queue"

    id = Column(Integer, primary_key=True, autoincrement=True)
    video_path = Column(String(1024), nullable=False)
    video_name = Column(String(512), nullable=False)
    status = Column(String(32), default="pending", index=True)
    priority = Column(Integer, default=0)
    retry_count = Column(Integer, default=0)
    session_id = Column(String(64), nullable=False, index=True)
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)


class StyleExamples(Base):
    __tablename__ = "style_examples"

    id = Column(Integer, primary_key=True, autoincrement=True)
    examples_json = Column(JSON, nullable=False)
    style_profile_json = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=utcnow)


class AppConfig(Base):
    __tablename__ = "app_config"

    id = Column(Integer, primary_key=True, autoincrement=True)
    key = Column(String(256), unique=True, nullable=False, index=True)
    value = Column(Text, nullable=True)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)


async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def get_session() -> AsyncSession:
    async with async_session() as session:
        yield session


async def add_rename_log(
    session: AsyncSession,
    original_path: str,
    original_name: str,
    new_name: str,
    directory: str,
    session_id: str,
    status: str = "pending",
    error_message: Optional[str] = None,
) -> RenameLog:
    log = RenameLog(
        original_path=original_path,
        original_name=original_name,
        new_name=new_name,
        directory=directory,
        session_id=session_id,
        status=status,
        error_message=error_message,
    )
    session.add(log)
    await session.commit()
    await session.refresh(log)
    return log


async def get_rename_logs_by_session(
    session: AsyncSession, session_id: str
) -> list[RenameLog]:
    result = await session.execute(
        select(RenameLog).where(RenameLog.session_id == session_id)
    )
    return list(result.scalars().all())


async def add_task(
    session: AsyncSession,
    video_path: str,
    video_name: str,
    session_id: str,
    priority: int = 0,
) -> TaskQueue:
    task = TaskQueue(
        video_path=video_path,
        video_name=video_name,
        session_id=session_id,
        priority=priority,
    )
    session.add(task)
    await session.commit()
    await session.refresh(task)
    return task


async def get_pending_tasks(session: AsyncSession) -> list[TaskQueue]:
    result = await session.execute(
        select(TaskQueue)
        .where(TaskQueue.status == "pending")
        .order_by(TaskQueue.priority.desc(), TaskQueue.created_at.asc())
    )
    return list(result.scalars().all())


async def get_all_tasks(session: AsyncSession) -> list[TaskQueue]:
    result = await session.execute(
        select(TaskQueue).order_by(TaskQueue.created_at.desc())
    )
    return list(result.scalars().all())


async def update_task_status(
    session: AsyncSession,
    task_id: int,
    status: str,
    retry_count: Optional[int] = None,
) -> Optional[TaskQueue]:
    values = {"status": status, "updated_at": utcnow()}
    if retry_count is not None:
        values["retry_count"] = retry_count
    await session.execute(
        update(TaskQueue).where(TaskQueue.id == task_id).values(**values)
    )
    await session.commit()
    result = await session.execute(select(TaskQueue).where(TaskQueue.id == task_id))
    return result.scalar_one_or_none()


async def save_style_examples(
    session: AsyncSession,
    examples_json: dict,
    style_profile_json: Optional[dict] = None,
) -> StyleExamples:
    example = StyleExamples(
        examples_json=examples_json,
        style_profile_json=style_profile_json,
    )
    session.add(example)
    await session.commit()
    await session.refresh(example)
    return example


async def get_latest_style_examples(session: AsyncSession) -> Optional[StyleExamples]:
    result = await session.execute(
        select(StyleExamples).order_by(StyleExamples.created_at.desc()).limit(1)
    )
    return result.scalar_one_or_none()


async def get_config(session: AsyncSession, key: str) -> Optional[str]:
    result = await session.execute(
        select(AppConfig).where(AppConfig.key == key)
    )
    config = result.scalar_one_or_none()
    return config.value if config else None


async def set_config(session: AsyncSession, key: str, value: str) -> AppConfig:
    result = await session.execute(
        select(AppConfig).where(AppConfig.key == key)
    )
    config = result.scalar_one_or_none()
    if config:
        config.value = value
        config.updated_at = utcnow()
    else:
        config = AppConfig(key=key, value=value)
        session.add(config)
    await session.commit()
    await session.refresh(config)
    return config
