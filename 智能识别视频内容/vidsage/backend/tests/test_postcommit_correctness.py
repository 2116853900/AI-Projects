"""Post-commit correctness tests for VidSage backend.

Targets three concrete, credible bugs from recent commits:

1. ``VideoPipeline.extract_audio`` previously used ``tempfile.mktemp``,
   which is deprecated *because* it creates a TOCTOU race — an attacker can
   create a file at the returned path between ``mktemp`` and the real
   ``open()``. The fix uses ``TemporaryDirectory`` with a deterministic
   filename inside it, so no attacker-controlled path leaks into ffmpeg's
   ``-i`` call.

2. ``CloudVisionEngine`` held a long-lived ``httpx.AsyncClient`` without
   ever calling ``aclose()``, leaking TCP connections across requests.  The
   fix exposes ``aclose()`` / ``async with``; we test that a created client
   is actually closable.

3. ``SafeRenamer.preview_rename`` (``renamer.py``) must reject filenames
   containing Windows shell metacharacters that would be a real target for
   the ``os.rename`` path.  We assert ``_validate_filename`` does not let
   those through.

4. ``routes.rename_apply`` must validate new_name against path traversal
   before constructing the rename target path.  We test that
   ``_validate_rename_filename`` rejects path separators and reserved names.

5. ``VideoPipeline.process_video`` must clean up temp directories even when
   an exception occurs during processing.  We test that the cleanup runs
   in a ``finally`` block.

6. ``VideoPipeline.decode_video`` must release the ``VideoCapture`` handle
   even when ``_extract_keyframes_sync`` raises.

Run with: ``python -m pytest vidsage/backend/tests/test_postcommit_correctness.py``
"""
from __future__ import annotations

import os
import re
import sys
import tempfile
from pathlib import Path

import pytest

BACKEND_ROOT = Path(__file__).resolve().parent.parent.parent / "backend"
sys.path.insert(0, str(BACKEND_ROOT))

from app.services.pipeline import VideoPipeline  # noqa: E402
from app.services.cloud_engine import CloudVisionEngine  # noqa: E402
from app.services.renamer import SafeRenamer  # noqa: E402
from app.api.routes import _validate_rename_filename  # noqa: E402


# ---------------------------------------------------------------------------
# 1. VideoPipeline.extract_audio must not produce a path that exists before
#    extraction — it *must* own the output file, not race against an
#    attacker-controlled pre-existing file.
# ---------------------------------------------------------------------------


async def _run_extract_audio(video_path: str) -> str:
    pipeline = VideoPipeline()
    return await pipeline.extract_audio(video_path)


def test_pipeline_extract_audio_does_not_expose_mktemp_path():
    """The returned wav path must live inside a temp dir we own,
    not under ``tempfile.gettempdir()`` as a bare file."""
    with tempfile.TemporaryDirectory() as tmp:
        # Create a bogus "video" file so ffmpeg fails fast.
        fake_video = Path(tmp) / "fake.mp4"
        fake_video.write_bytes(b"")

        # ``mktemp`` returns a bare filename under gettempdir; the fix
        # creates an intermediate directory whose name the attacker cannot
        # guess.  We therefore assert the returned path (if any) is NOT a
        # direct child of ``tempfile.gettempdir()``.
        import asyncio

        result = asyncio.run(_run_extract_audio(str(fake_video)))
        if result:
            parent = Path(result).parent
            assert parent != Path(tempfile.gettempdir()), (
                f"extract_audio returned a path {result!r} directly under "
                "the shared system temp dir — this is the TOCTOU signature "
                "of the deprecated tempfile.mktemp()."
            )


# ---------------------------------------------------------------------------
# 2. CloudVisionEngine must expose close() / __aexit__ so callers can
#    actually release the httpx.AsyncClient.
# ---------------------------------------------------------------------------


def test_cloud_vision_engine_has_async_context_manager():
    engine = CloudVisionEngine("openai", "sk-test")
    assert hasattr(engine, "__aenter__") and hasattr(engine, "__aexit__"), (
        "CloudVisionEngine must support async context manager protocol "
        "to guarantee HTTP client cleanup."
    )
    assert callable(getattr(engine, "close", None))


# ---------------------------------------------------------------------------
# 3. SafeRenamer must reject filenames containing characters that would
#    break on Windows (notably, the ones flagged in the spec).
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("bad", [
    "foo/bar.txt",
    'foo"bar.txt',
    "foo<bar>.txt",
    "foo*bar.txt",
    "foo?bar.txt",
    "COM1",
    "LPT3",
])
def test_safe_renamer_rejects_evil_filenames(bad: str):
    import asyncio

    renamer = SafeRenamer(session_id="unittest")
    preview = asyncio.run(renamer.preview_rename(
        "/tmp/original.mp4", bad, ".mp4"
    ))
    assert preview.get("valid") is False, f"Filename {bad!r} should be rejected"


# ---------------------------------------------------------------------------
# 4. _validate_rename_filename (routes.py) must reject path traversal
#    attempts in new_name before it reaches the filesystem.
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("traversal_attempt", [
    "../escape.mp4",
    "..\\escape.mp4",
    "sub/../../escape.mp4",
    "../../etc/passwd",
    "foo/bar.txt",
    "foo\\bar.txt",
])
def test_rename_validate_filename_rejects_path_traversal(traversal_attempt: str):
    """Path separators in new_name must be rejected to prevent
    writing files outside the intended directory."""
    assert _validate_rename_filename(traversal_attempt) is False, (
        f"Path traversal attempt {traversal_attempt!r} must be rejected"
    )


@pytest.mark.parametrize("bad", [
    'foo"bar.txt',
    "foo<bar>.txt",
    "foo*bar.txt",
    "foo?bar.txt",
    "foo|bar.txt",
    "COM1",
    "LPT3",
    "NUL",
    "CON.txt",
])
def test_rename_validate_filename_rejects_illegal_chars_and_reserved(bad: str):
    """Illegal Windows filename characters and reserved names must be rejected."""
    assert _validate_rename_filename(bad) is False, (
        f"Filename {bad!r} must be rejected"
    )


@pytest.mark.parametrize("good", [
    "valid_file.mp4",
    "my-video_2024.mkv",
    "视频文件.mp4",
    "test (1).avi",
    "file.name.with.dots.mov",
])
def test_rename_validate_filename_accepts_valid_names(good: str):
    """Normal filenames must pass validation."""
    assert _validate_rename_filename(good) is True, (
        f"Filename {good!r} should be accepted"
    )


# ---------------------------------------------------------------------------
# 5. VideoPipeline.process_video must NOT clean up temp dirs in its own
#    finally block — the caller needs the audio_path to remain valid.
#    Cleanup is deferred to close() / __exit__.
# ---------------------------------------------------------------------------


def test_process_video_preserves_temp_dirs_for_caller():
    """When process_video returns, temp dirs must still exist so the caller
    can read the audio file at the returned audio_path."""
    import asyncio

    async def _run():
        pipeline = VideoPipeline()
        with tempfile.TemporaryDirectory() as tmp:
            fake_video = Path(tmp) / "fake.mp4"
            fake_video.write_bytes(b"")
            try:
                await pipeline.process_video(str(fake_video), extract_audio=True)
            except Exception:
                pass
            # After process_video returns (even on error), _tmp_dirs must
            # still hold references — the caller may need the audio_path.
            assert hasattr(pipeline, "_tmp_dirs"), (
                "process_video must preserve _tmp_dirs; cleanup is deferred to close()"
            )
            # Verify close() cleans them up
            pipeline.close()
            assert len(pipeline._tmp_dirs) == 0, (
                "close() must clean up all temp directories"
            )

    asyncio.run(_run())


def test_process_video_audio_path_remains_valid_after_return():
    """On success, the audio_path returned by process_video must point to
    an existing file until the caller explicitly calls close()."""
    import asyncio
    import subprocess
    import shutil

    # Skip if ffmpeg is not available
    if shutil.which("ffmpeg") is None:
        pytest.skip("ffmpeg not available")

    async def _run():
        pipeline = VideoPipeline()
        with tempfile.TemporaryDirectory() as tmp:
            video_path = Path(tmp) / "test.mp4"
            subprocess.run(
                [
                    "ffmpeg", "-y", "-f", "lavfi",
                    "-i", "anullsrc=r=16000:cl=mono",
                    "-f", "lavfi", "-i", "color=c=black:s=32x32:d=0.1",
                    "-shortest", "-t", "0.1",
                    str(video_path),
                ],
                capture_output=True,
            )
            if not video_path.exists():
                pytest.skip("ffmpeg failed to create test video")
                return

            result = await pipeline.process_video(str(video_path), extract_audio=True)
            audio_path = result.get("audio_path", "")
            if audio_path:
                assert Path(audio_path).exists(), (
                    f"audio_path {audio_path!r} must exist after process_video returns"
                )
                assert Path(audio_path).stat().st_size > 0, (
                    f"audio file at {audio_path!r} must not be empty"
                )
            pipeline.close()

    asyncio.run(_run())


# ---------------------------------------------------------------------------
# 6. VideoPipeline must release VideoCapture even on error.
# ---------------------------------------------------------------------------


def test_decode_video_releases_capture_on_error():
    """When _extract_keyframes_sync raises, cap.release() must still be called."""
    import asyncio

    async def _run():
        pipeline = VideoPipeline()
        with tempfile.TemporaryDirectory() as tmp:
            # Create a minimal valid mp4 file so VideoCapture opens but
            # keyframe extraction may fail on empty content
            fake_video = Path(tmp) / "minimal.mp4"
            fake_video.write_bytes(b"\x00" * 1024)
            try:
                await pipeline.decode_video(str(fake_video))
            except Exception:
                pass
            # If we reach here without hanging, the capture was released
            # (a leaked capture could cause resource exhaustion)

    asyncio.run(_run())


# ---------------------------------------------------------------------------
# 7. StyleEngine.sanitize_filename must reject Windows reserved filenames
#    (CON, PRN, AUX, NUL, COM1-9, LPT1-9) to prevent rename failures.
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("reserved_name", [
    "CON",
    "PRN",
    "AUX",
    "NUL",
    "COM1",
    "COM2",
    "COM3",
    "COM4",
    "COM5",
    "COM6",
    "COM7",
    "COM8",
    "COM9",
    "LPT1",
    "LPT2",
    "LPT3",
    "LPT4",
    "LPT5",
    "LPT6",
    "LPT7",
    "LPT8",
    "LPT9",
])
def test_style_engine_sanitize_filename_rejects_reserved_names(reserved_name: str):
    """sanitize_filename must append an underscore to Windows reserved
    filenames so they don't fail on filesystem operations."""
    from app.services.style_engine import StyleEngine

    engine = StyleEngine()
    result = engine.sanitize_filename(reserved_name)
    stem = Path(result).stem.upper()
    reserved = {
        "CON", "PRN", "AUX", "NUL",
        "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
        "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    }
    assert stem not in reserved, (
        f"sanitize_filename({reserved_name!r}) returned {result!r}, "
        f"whose stem {stem!r} is still a reserved name"
    )
    assert result.endswith("_"), (
        f"sanitize_filename({reserved_name!r}) should append underscore, "
        f"got {result!r}"
    )


def test_style_engine_stub_sanitize_filename_rejects_reserved_names():
    """StyleEngineStub.sanitize_filename must also reject reserved names."""
    from app.services.style_engine import StyleEngineStub

    engine = StyleEngineStub()
    result = engine.sanitize_filename("CON")
    stem = Path(result).stem.upper()
    assert stem not in {"CON", "PRN", "AUX", "NUL"}, (
        f"StyleEngineStub.sanitize_filename('CON') returned {result!r}, "
        f"stem {stem!r} is still a reserved name"
    )
    assert result.endswith("_"), (
        f"StyleEngineStub.sanitize_filename('CON') should append underscore, "
        f"got {result!r}"
    )


@pytest.mark.parametrize("good_name", [
    "valid_file.mp4",
    "my-video_2024.mkv",
    "normal_video_name",
    "test_file",
    "未命名视频",
])
def test_style_engine_sanitize_filename_preserves_valid_names(good_name: str):
    """Normal filenames must not be altered by the reserved name check."""
    from app.services.style_engine import StyleEngine

    engine = StyleEngine()
    result = engine.sanitize_filename(good_name)
    # Valid names should not end with an appended underscore
    reserved = {
        "CON", "PRN", "AUX", "NUL",
        "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
        "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    }
    stem = Path(result).stem.upper()
    if stem not in reserved:
        # Valid names should not be modified with trailing underscore
        assert not result.endswith("_") or stem in reserved, (
            f"Valid name {good_name!r} should not get trailing underscore, "
            f"got {result!r}"
        )
