from __future__ import annotations

import asyncio
import os
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Optional

import cv2
import numpy as np


class VideoPipeline:
    def __init__(self, gpu_memory_fraction: float = 0.85, buffer_size_mb: int = 8192):
        self.gpu_memory_fraction = gpu_memory_fraction
        self.buffer_size_mb = buffer_size_mb
        self.executor = ThreadPoolExecutor(max_workers=min(8, (os.cpu_count() or 4)))
        self._use_cuda = self._detect_cuda_backend()
        self._nvidia_gpu_count = 0
        self._tmp_lock = asyncio.Lock()
        self._tmp_dirs: list = []  # Always initialize to avoid AttributeError
        if self._use_cuda:
            try:
                self._nvidia_gpu_count = cv2.cuda.getCudaEnabledDeviceCount()
            except Exception:
                self._use_cuda = False

    def close(self):
        if hasattr(self, 'executor'):
            self.executor.shutdown(wait=True)
        # Clean up any lingering temp directories
        for d in self._tmp_dirs:
            try:
                d.cleanup()
            except Exception:
                pass
        self._tmp_dirs = []

    def __enter__(self) -> "VideoPipeline":
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        self.close()

    def _detect_cuda_backend(self) -> bool:
        try:
            count = cv2.cuda.getCudaEnabledDeviceCount()
            return count > 0
        except Exception:
            return False

    async def decode_video(self, video_path: str) -> dict:
        loop = asyncio.get_running_loop()

        def _decode():
            cap = cv2.VideoCapture(video_path)
            try:
                if self._use_cuda:
                    try:
                        cap.set(cv2.CAP_PROP_HW_ACCELERATION, cv2.VIDEO_ACCELERATION_ANY)
                    except Exception:
                        pass

                fps = cap.get(cv2.CAP_PROP_FPS)
                total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
                width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
                height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
                duration = total_frames / fps if fps > 0 else 0

                metadata = {
                    "path": video_path,
                    "fps": fps,
                    "total_frames": total_frames,
                    "width": width,
                    "height": height,
                    "duration": duration,
                }

                keyframes = self._extract_keyframes_sync(cap, max_frames=30)
                metadata["keyframe_count"] = len(keyframes)
                metadata["keyframes"] = keyframes
                return metadata
            finally:
                cap.release()

        return await loop.run_in_executor(self.executor, _decode)

    def _extract_keyframes_sync(self, cap, max_frames: int = 30) -> list:
        keyframes = []
        prev_frame = None
        frame_idx = 0
        scene_change_threshold = 30.0
        min_gap_frames = 5
        last_keyframe_idx = -min_gap_frames

        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        fps = cap.get(cv2.CAP_PROP_FPS)
        if fps <= 0:
            fps = 30.0

        while frame_idx < total_frames and len(keyframes) < max_frames:
            ret, frame = cap.read()
            if not ret:
                break

            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            gray = cv2.resize(gray, (256, 256))

            if prev_frame is not None and (frame_idx - last_keyframe_idx) >= min_gap_frames:
                diff = cv2.absdiff(gray, prev_frame)
                mean_diff = np.mean(diff)
                if mean_diff > scene_change_threshold:
                    _, encoded = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 85])
                    keyframes.append({
                        "frame_index": frame_idx,
                        "timestamp": frame_idx / fps,
                        "diff_score": float(mean_diff),
                        "data": encoded.tobytes(),
                    })
                    last_keyframe_idx = frame_idx

            prev_frame = gray
            frame_idx += 1

        if len(keyframes) == 0:
            cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
            ret, frame = cap.read()
            if ret:
                _, encoded = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 85])
                keyframes.append({
                    "frame_index": 0,
                    "timestamp": 0.0,
                    "diff_score": 0.0,
                    "data": encoded.tobytes(),
                })

        return keyframes

    async def extract_keyframes(self, cap, max_frames: int = 30) -> list:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(self.executor, self._extract_keyframes_sync, cap, max_frames)

    async def extract_audio(self, video_path: str) -> str:
        # Use TemporaryDirectory to avoid the TOCTOU of mktemp(). The caller
        # is responsible for reading the wav before the dir goes out of scope,
        # which we keep alive in self._tmp_dirs until process_video() ends.
        async with self._tmp_lock:
            tmp_dir = tempfile.TemporaryDirectory()
            self._tmp_dirs.append(tmp_dir)
        try:
            output_path = str(Path(tmp_dir.name) / "audio.wav")

            def _run_ffmpeg():
                cmd = [
                    "ffmpeg",
                    "-y",
                    "-i", video_path,
                    "-vn",
                    "-acodec", "pcm_s16le",
                    "-ar", "16000",
                    "-ac", "1",
                    "-loglevel", "error",
                    str(output_path),
                ]
                proc = subprocess.run(cmd, capture_output=True, text=True)
                if proc.returncode != 0:
                    raise RuntimeError(f"ffmpeg audio extraction failed: {proc.stderr}")
                return str(output_path)

            loop = asyncio.get_running_loop()
            result = await loop.run_in_executor(self.executor, _run_ffmpeg)

            result_path = Path(result)
            if result_path.exists() and result_path.stat().st_size > 0:
                return str(result_path)
            return ""
        except Exception:
            return ""

    async def _empty_audio(self) -> str:
        return ""

    async def process_video(self, video_path: str, extract_audio: bool = True) -> dict:
        decode_task = self.decode_video(video_path)
        audio_task = self.extract_audio(video_path) if extract_audio else asyncio.create_task(self._empty_audio())

        video_metadata, audio_path = await asyncio.gather(decode_task, audio_task)

        result = {
            "video_metadata": video_metadata,
        }

        if extract_audio and audio_path:
            result["audio_path"] = audio_path
        else:
            result["audio_path"] = ""

        # Clean up temp dirs older than 10 entries to prevent unbounded growth
        if len(self._tmp_dirs) > 10:
            to_clean = self._tmp_dirs[:-5]
            self._tmp_dirs = self._tmp_dirs[-5:]
            for d in to_clean:
                try:
                    d.cleanup()
                except Exception:
                    pass

        return result


class VideoPipelineStub:
    async def decode_video(self, video_path: str) -> dict:
        return {
            "path": video_path,
            "fps": 30.0,
            "total_frames": 0,
            "width": 1920,
            "height": 1080,
            "duration": 0.0,
            "keyframe_count": 0,
            "keyframes": [],
        }

    async def extract_keyframes(self, cap, max_frames: int = 30) -> list:
        return []

    async def extract_audio(self, video_path: str) -> str:
        return ""

    async def process_video(self, video_path: str, extract_audio: bool = True) -> dict:
        return {
            "video_metadata": await self.decode_video(video_path),
            "audio_path": "",
        }
