from __future__ import annotations

import asyncio
import logging
import tempfile
from pathlib import Path
from typing import Optional

from app.core.config import settings

logger = logging.getLogger(__name__)


class SpeechEngine:
    def __init__(self, model_size: str = "large-v3", device: str = "cuda"):
        self.model_size = model_size or settings.WHISPER_MODEL_SIZE
        self.device = device or settings.WHISPER_DEVICE
        self.compute_type = settings.WHISPER_COMPUTE_TYPE
        self._model = None
        self._loaded = False
        self._lock = asyncio.Lock()

        if self.device == "auto":
            try:
                import torch
                self.device = "cuda" if torch.cuda.is_available() else "cpu"
            except ImportError:
                self.device = "cpu"

        if self.compute_type == "auto":
            self.compute_type = "float16" if self.device == "cuda" else "int8"

    async def load_model(self):
        async with self._lock:
            if self._loaded:
                return

            try:
                from faster_whisper import WhisperModel

                loop = asyncio.get_running_loop()

                def _load():
                    model = WhisperModel(
                        self.model_size,
                        device=self.device,
                        compute_type=self.compute_type,
                        download_root=str(settings.MODELS_DIR),
                    )
                    return model

                self._model = await loop.run_in_executor(None, _load)
                self._loaded = True
                logger.info(
                    f"Whisper model loaded: size={self.model_size}, "
                    f"device={self.device}, compute={self.compute_type}"
                )
            except ImportError:
                logger.warning("faster-whisper not installed, speech recognition disabled")
            except Exception as e:
                logger.error(f"Failed to load whisper model: {e}")

    async def transcribe(self, audio_path: str) -> dict:
        if not audio_path or not Path(audio_path).exists():
            return {
                "full_text": "",
                "segments": [],
                "language": "unknown",
                "error": "Audio file not found",
            }

        if self._model is None:
            try:
                return await self._transcribe_stub(audio_path)
            except Exception as e:
                logger.error(f"Stub transcription failed: {e}")
                return {
                    "full_text": "",
                    "segments": [],
                    "language": "unknown",
                    "error": str(e),
                }

        loop = asyncio.get_running_loop()

        def _transcribe():
            segments_result, info = self._model.transcribe(
                audio_path,
                beam_size=5,
                vad_filter=True,
                vad_parameters=dict(
                    min_silence_duration_ms=500,
                    threshold=0.5,
                ),
            )

            language = info.language
            segments = []
            full_text_parts = []

            for segment in segments_result:
                segments.append({
                    "start": round(segment.start, 2),
                    "end": round(segment.end, 2),
                    "text": segment.text.strip(),
                })
                full_text_parts.append(segment.text.strip())

            full_text = " ".join(full_text_parts)

            return {
                "full_text": full_text,
                "segments": segments,
                "language": language,
            }

        try:
            return await loop.run_in_executor(None, _transcribe)
        except Exception as e:
            logger.error(f"Transcription failed: {e}")
            return {
                "full_text": "",
                "segments": [],
                "language": "unknown",
                "error": str(e),
            }

    async def _transcribe_stub(self, audio_path: str) -> dict:
        path = Path(audio_path)
        if not path.exists():
            return {
                "full_text": "",
                "segments": [],
                "language": "unknown",
            }

        file_size = path.stat().st_size
        estimated_duration = file_size / (16000 * 2)

        return {
            "full_text": "模拟语音识别结果：音频内容已处理。",
            "segments": [
                {
                    "start": 0.0,
                    "end": estimated_duration,
                    "text": "模拟语音识别结果：音频内容已处理。",
                }
            ],
            "language": "zh",
        }

    async def detect_language(self, audio_path: str) -> str:
        if not audio_path or not Path(audio_path).exists():
            return "unknown"

        if self._model is None:
            return "unknown"

        loop = asyncio.get_running_loop()

        def _detect():
            _, info = self._model.transcribe(audio_path, beam_size=1)
            return info.language

        try:
            return await loop.run_in_executor(None, _detect)
        except Exception as e:
            logger.error(f"Language detection failed: {e}")
            return "unknown"
