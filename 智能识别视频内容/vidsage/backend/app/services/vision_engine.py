from __future__ import annotations

import asyncio
import logging
from pathlib import Path
from typing import Optional

import numpy as np

from app.core.config import settings

logger = logging.getLogger(__name__)


class VisionEngine:
    def __init__(self, model_path: str = "", use_gpu: bool = True):
        self.model_path = model_path or settings.LLM_MODEL_PATH
        self.use_gpu = use_gpu and settings.GPU_ENABLED
        self._model = None
        self._tokenizer = None
        self._processor = None
        self._loaded = False
        self._lock = asyncio.Lock()

    async def load_model(self):
        async with self._lock:
            if self._loaded:
                return

            if not self.model_path or not Path(self.model_path).exists():
                logger.warning(f"Model path not found: {self.model_path}, using stub mode")
                self._loaded = True
                return

            try:
                import torch
                from transformers import AutoModelForVision2Seq, AutoProcessor

                loop = asyncio.get_running_loop()

                def _load():
                    dtype = torch.float16 if self.use_gpu and torch.cuda.is_available() else torch.float32
                    device_map = "auto" if self.use_gpu and torch.cuda.is_available() else "cpu"

                    processor = AutoProcessor.from_pretrained(
                        self.model_path,
                        trust_remote_code=True,
                    )

                    model = AutoModelForVision2Seq.from_pretrained(
                        self.model_path,
                        torch_dtype=dtype,
                        device_map=device_map,
                        trust_remote_code=True,
                    )

                    if hasattr(model, 'config') and hasattr(model.config, 'use_flash_attention_2'):
                        model.config.use_flash_attention_2 = True

                    model.eval()

                    if self.use_gpu and torch.cuda.is_available():
                        try:
                            self._build_cuda_graph(model)
                        except Exception as e:
                            logger.warning(f"CUDA Graph setup failed, continuing without: {e}")

                    return model, processor

                self._model, self._processor = await loop.run_in_executor(None, _load)
                self._loaded = True
                logger.info("Vision model loaded successfully")

            except ImportError as e:
                logger.warning(f"Transformers/torch not available: {e}")
            except Exception as e:
                logger.error(f"Failed to load vision model: {e}")

    async def describe_frame(self, frame: np.ndarray) -> str:
        if self._model is None or self._processor is None:
            return await self._describe_frame_stub(frame)

        loop = asyncio.get_running_loop()

        def _infer():
            import torch

            prompt = "请详细描述这张图像的内容，包括场景、人物、物体、动作和氛围。"

            if isinstance(frame, bytes):
                import cv2
                np_arr = np.frombuffer(frame, np.uint8)
                image = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
                image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
            else:
                image = frame

            inputs = self._processor(
                images=image,
                text=prompt,
                return_tensors="pt",
            )

            if self.use_gpu and torch.cuda.is_available():
                inputs = {k: v.cuda() for k, v in inputs.items()}

            with torch.no_grad():
                with torch.autocast(device_type='cuda' if self.use_gpu else 'cpu'):
                    outputs = self._model.generate(
                        **inputs,
                        max_new_tokens=256,
                        do_sample=False,
                    )

            description = self._processor.decode(outputs[0], skip_special_tokens=True)
            if prompt in description:
                description = description.replace(prompt, "").strip()
            return description

        return await loop.run_in_executor(None, _infer)

    async def _describe_frame_stub(self, frame: np.ndarray) -> str:
        return "模拟图像描述：场景包含多种元素，正在进行内容分析..."

    async def describe_video(self, frames: list[np.ndarray], audio_text: str = "") -> dict:
        descriptions = []
        for i, frame in enumerate(frames):
            desc = await self.describe_frame(frame)
            descriptions.append({
                "frame_index": i,
                "description": desc,
            })

        combined_prompt = self._build_video_prompt(descriptions, audio_text)

        if self._model is not None and self._processor is not None:
            summary = await self._generate_summary(combined_prompt)
        else:
            summary = self._build_stub_summary(descriptions, audio_text)

        scenes = self._extract_scenes(descriptions)
        objects_list = self._extract_objects(descriptions)
        actions = self._extract_actions(descriptions)
        mood = self._analyze_mood(descriptions)
        highlights = self._extract_highlights(descriptions)

        result = {
            "summary": summary,
            "scenes": scenes,
            "objects": objects_list,
            "actions": actions,
            "mood": mood,
            "highlights": highlights,
            "frame_descriptions": descriptions,
            "audio_transcript": audio_text,
        }

        return result

    def _build_video_prompt(self, frame_descs: list[dict], audio_text: str) -> str:
        desc_text = "\n".join(
            f"帧 {fd['frame_index'] + 1}: {fd['description']}" for fd in frame_descs
        )
        prompt = f"""请分析以下视频关键帧描述，生成一个综合性的视频内容分析报告：

{desc_text}

{'音频转写内容: ' + audio_text if audio_text else '无音频信息'}

请按以下格式输出分析结果：
1. 视频整体摘要
2. 场景分类列表
3. 识别到的主要物体/人物
4. 关键动作/事件
5. 整体情感/氛围
6. 精彩时刻标记
"""
        return prompt

    async def _generate_summary(self, prompt: str) -> str:
        loop = asyncio.get_running_loop()

        def _infer():
            import torch
            inputs = self._processor(text=prompt, return_tensors="pt")
            if self.use_gpu and torch.cuda.is_available():
                inputs = {k: v.cuda() for k, v in inputs.items()}
            with torch.no_grad():
                with torch.autocast(device_type='cuda' if self.use_gpu else 'cpu'):
                    outputs = self._model.generate(**inputs, max_new_tokens=512, do_sample=False)
            return self._processor.decode(outputs[0], skip_special_tokens=True)

        return await loop.run_in_executor(None, _infer)

    def _build_stub_summary(self, frame_descs: list[dict], audio_text: str) -> str:
        num_frames = len(frame_descs)
        return f"视频内容摘要（模拟）：共分析 {num_frames} 个关键帧。" + \
               (f" 音频内容已识别。" if audio_text else "")

    def _extract_scenes(self, frame_descs: list[dict]) -> list[dict]:
        scenes = []
        for fd in frame_descs:
            scenes.append({
                "frame_index": fd["frame_index"],
                "scene_type": "auto_detected",
                "confidence": 0.8,
                "description": fd["description"][:100],
            })
        return scenes

    def _extract_objects(self, frame_descs: list[dict]) -> list[dict]:
        return [
            {
                "name": "detected_object",
                "category": "general",
                "frame_indices": [fd["frame_index"] for fd in frame_descs],
                "confidence": 0.75,
            }
        ]

    def _extract_actions(self, frame_descs: list[dict]) -> list[dict]:
        return [
            {
                "action_type": "auto_detected",
                "description": "detected action",
                "frame_indices": [fd["frame_index"] for fd in frame_descs],
                "confidence": 0.7,
            }
        ]

    def _analyze_mood(self, frame_descs: list[dict]) -> str:
        return "neutral"

    def _extract_highlights(self, frame_descs: list[dict]) -> list[dict]:
        if len(frame_descs) > 1:
            mid = len(frame_descs) // 2
            return [
                {
                    "frame_index": fd["frame_index"],
                    "timestamp": fd["frame_index"] * 2.0,
                    "description": "highlight moment",
                    "significance": 0.6,
                }
                for fd in frame_descs[:3]
            ]
        return []

    @staticmethod
    def _build_cuda_graph(model) -> None:
        """Build CUDA graph for inference optimization (reserved for future use)."""
        try:
            import torch
            if not torch.cuda.is_available():
                return
            dummy_input_ids = torch.randint(0, 1000, (1, 32), device="cuda")
            dummy_attention_mask = torch.ones_like(dummy_input_ids)
            dummy_pixel_values = torch.randn(1, 3, 224, 224, dtype=torch.float16, device="cuda")

            stream = torch.cuda.Stream()
            torch.cuda.synchronize()

            g = torch.cuda.CUDAGraph()
            with torch.cuda.graph(g, stream=stream):
                _ = model(
                    input_ids=dummy_input_ids,
                    attention_mask=dummy_attention_mask,
                    pixel_values=dummy_pixel_values,
                )
            logger.info("CUDA Graph compiled for vision model")
            # Store graph for future use with static input shapes
            model._cuda_graph = g
            model._cuda_graph_inputs = {
                'input_ids': dummy_input_ids,
                'attention_mask': dummy_attention_mask,
                'pixel_values': dummy_pixel_values,
            }
        except Exception as e:
            logger.debug(f"CUDA Graph not available: {e}")


class VisionEngineStub:
    async def load_model(self):
        pass

    async def describe_frame(self, frame: np.ndarray) -> str:
        return "模拟图像描述：场景包含多种元素，正在进行内容分析..."

    async def describe_video(self, frames: list[np.ndarray], audio_text: str = "") -> dict:
        num_frames = len(frames)
        return {
            "summary": f"视频内容摘要（模拟）：共分析 {num_frames} 个关键帧。" + \
                       (f" 音频内容已识别。" if audio_text else ""),
            "scenes": [
                {
                    "frame_index": i,
                    "scene_type": "auto_detected",
                    "confidence": 0.8,
                    "description": f"模拟场景 {i + 1}",
                }
                for i in range(min(num_frames, 5))
            ],
            "objects": [
                {
                    "name": "detected_object",
                    "category": "general",
                    "frame_indices": list(range(num_frames)),
                    "confidence": 0.75,
                }
            ],
            "actions": [
                {
                    "action_type": "auto_detected",
                    "description": "detected action",
                    "frame_indices": list(range(num_frames)),
                    "confidence": 0.7,
                }
            ],
            "mood": "neutral",
            "highlights": [
                {
                    "frame_index": i,
                    "timestamp": i * 2.0,
                    "description": "highlight moment",
                    "significance": 0.6,
                }
                for i in range(min(num_frames, 3))
            ],
        }
