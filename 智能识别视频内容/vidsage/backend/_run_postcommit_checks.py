"""Structural post-commit correctness checks for VidSage backend.

Avoids importing optional deps (httpx, cv2, faster-whisper, …) by
inspecting source directly.  Run with: ``python _run_postcommit_checks.py``
"""
from __future__ import annotations

import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent


def read(rel: str) -> str:
    return (ROOT / rel).read_text(encoding="utf-8")


def check(cond: bool, msg: str) -> None:
    prefix = "OK " if cond else "FAIL"
    print(f"  [{prefix}] {msg}")
    if not cond:
        sys.exit(2)


pipeline_src = read("app/services/pipeline.py")
cloud_src = read("app/services/cloud_engine.py")
renamer_src = read("app/services/renamer.py")
fsops_src = pathlib.Path(
    ROOT.parent.parent / "上帝搜索软件" / "src" / "main" / "file-system" / "file-ops.ts"
).read_text(encoding="utf-8")

# ---------------------------------------------------------------------------
# 1. pipeline.py must not use the deprecated tempfile.mktemp; must use
#    TemporaryDirectory and keep the output file inside it (ownership).
# ---------------------------------------------------------------------------
print("1. VideoPipeline.extract_audio uses safe temp files")
check(
    "tempfile.mktemp" not in pipeline_src,
    "tempfile.mktemp must not appear in pipeline.py (TOCTOU race)",
)
check(
    "TemporaryDirectory" in pipeline_src,
    "pipeline.py must use TemporaryDirectory to own the wav output",
)
check(
    re.search(r"_tmp_dirs\b", pipeline_src) is not None,
    "pipeline.py must hold TemporaryDirectory alive until after process_video returns",
)

# ---------------------------------------------------------------------------
# 2. CloudVisionEngine must be closable via async context manager.
# ---------------------------------------------------------------------------
print("2. CloudVisionEngine releases its httpx client")
check(
    "__aenter__" in cloud_src and "__aexit__" in cloud_src,
    "CloudVisionEngine must expose async context manager protocol",
)
check(
    "async def close" in cloud_src,
    "CloudVisionEngine must expose an explicit close() method",
)
check(
    "is_closed" in cloud_src,
    "CloudVisionEngine must check client is_closed before reusing",
)

# ---------------------------------------------------------------------------
# 3. SafeRenamer.validate_filename must exist and reject illegal chars.
# ---------------------------------------------------------------------------
print("3. SafeRenamer has a filename validator")
check(
    "_validate_filename" in renamer_src,
    "SafeRenamer must expose a _validate_filename method",
)
check(
    re.search(r'[\\/:*?"<>|]', renamer_src) is not None,
    "SafeRenamer validator must check Windows illegal characters",
)

# ---------------------------------------------------------------------------
# 4. file-ops.ts: execFile instead of exec + normalize/isAbsolute checks.
# ---------------------------------------------------------------------------
print("4. file-ops.ts uses execFile and validates path shapes")
check(
    "execFileAsync" in fsops_src and "exec(`" not in fsops_src and 'exec("' not in fsops_src,
    "file-ops.ts must use execFile (argv-list), not exec (shell interpolation)",
)
check(
    "isAbsolute(" in fsops_src,
    "file-ops.ts validatePath must guard on isAbsolute (rejects relative)",
)
check(
    'normalized' in fsops_src,
    "file-ops.ts validatePath must normalize the input path",
)

print()
print("ALL STRUCTURAL POST-COMMIT CHECKS PASSED")
