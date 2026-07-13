from __future__ import annotations

import asyncio
import base64
import json
import logging
import re
from typing import Optional

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


class CloudVisionEngine:
    SUPPORTED_PROVIDERS = ["openai", "claude", "gemini"]

    def __init__(self, provider: str, api_key: str):
        self.provider = provider.lower()
        self.api_key = api_key.strip()

        if self.provider not in self.SUPPORTED_PROVIDERS:
            raise ValueError(f"Unsupported provider: {self.provider}. Supported: {', '.join(self.SUPPORTED_PROVIDERS)}")

        # Per-call client to avoid permanent connection hold; still cached
        # briefly to amortize transport setup.
        self._http_client: Optional[httpx.AsyncClient] = None

    async def _get_client(self) -> httpx.AsyncClient:
        if self._http_client is None or self._http_client.is_closed:
            self._http_client = httpx.AsyncClient(
                timeout=httpx.Timeout(30.0),
                limits=httpx.Limits(max_keepalive_connections=2, max_connections=4),
            )
        return self._http_client

    async def close(self):
        if self._http_client is not None and not self._http_client.is_closed:
            try:
                await self._http_client.aclose()
            except Exception:
                pass
        self._http_client = None

    async def __aenter__(self) -> "CloudVisionEngine":
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb) -> None:
        await self.close()

    def _build_system_prompt(self, audio_text: str) -> str:
        base_prompt = """你是一个专业的视频内容分析助手。请根据提供的视频关键帧图像，生成一份详细的视频分析报告。

请按以下 JSON 格式输出分析结果（只输出 JSON，不要包含其他文字）：
{
  "summary": "视频整体摘要，50-200字",
  "scenes": [{"type": "场景类型", "description": "场景描述", "start_frame": 0, "end_frame": 5}],
  "objects": [{"name": "物体/人物名称", "category": "person/object/animal/vehicle/building", "description": "简要描述"}],
  "actions": [{"type": "动作类型", "description": "动作描述", "timestamp": 0}],
  "mood": "整体氛围 (positive/negative/neutral/exciting/calm/tense)",
  "highlights": [{"timestamp": 0, "description": "精彩时刻描述", "significance": 0.8}]
}"""

        if audio_text:
            base_prompt += f"\n\n视频音频转写内容:\n{audio_text}"

        return base_prompt

    async def describe_video(self, frames_base64: list[str], audio_text: str = "") -> dict:
        if self.provider == "openai":
            return await self._call_openai(frames_base64, audio_text)
        elif self.provider == "claude":
            return await self._call_claude(frames_base64, audio_text)
        elif self.provider == "gemini":
            return await self._call_gemini(frames_base64, audio_text)

    async def _call_openai(self, frames: list[str], audio_text: str) -> dict:
        client = await self._get_client()
        system_prompt = self._build_system_prompt(audio_text)

        content = [{"type": "text", "text": "请分析以下视频关键帧。"}]
        for i, frame_b64 in enumerate(frames):
            content.append({
                "type": "image_url",
                "image_url": {
                    "url": f"data:image/jpeg;base64,{frame_b64}",
                    "detail": "low",
                },
            })

        payload = {
            "model": "gpt-4o",
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": content},
            ],
            "max_tokens": 2048,
            "temperature": 0.3,
            "response_format": {"type": "json_object"},
        }

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

        try:
            response = await client.post(
                "https://api.openai.com/v1/chat/completions",
                json=payload,
                headers=headers,
            )
            response.raise_for_status()
            data = response.json()
            text = data["choices"][0]["message"]["content"]
            return json.loads(text)
        except Exception as e:
            logger.error(f"OpenAI API call failed: {e}")
            return self._build_error_result(str(e))

    async def _call_claude(self, frames: list[str], audio_text: str) -> dict:
        client = await self._get_client()
        system_prompt = self._build_system_prompt(audio_text)

        content = []
        for i, frame_b64 in enumerate(frames):
            content.append({
                "type": "image",
                "source": {
                    "type": "base64",
                    "media_type": "image/jpeg",
                    "data": frame_b64,
                },
            })
        content.append({
            "type": "text",
            "text": f"请分析以上 {len(frames)} 个视频关键帧，按要求的JSON格式输出分析结果。",
        })

        payload = {
            "model": "claude-3-5-sonnet-20241022",
            "max_tokens": 2048,
            "temperature": 0.3,
            "system": system_prompt,
            "messages": [
                {"role": "user", "content": content},
            ],
        }

        headers = {
            "x-api-key": self.api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        }

        try:
            response = await client.post(
                "https://api.anthropic.com/v1/messages",
                json=payload,
                headers=headers,
            )
            response.raise_for_status()
            data = response.json()
            text = data["content"][0]["text"]
            match = re.search(r'\{[\s\S]*\}', text)
            if match:
                return json.loads(match.group())
            return json.loads(text)
        except Exception as e:
            logger.error(f"Claude API call failed: {e}")
            return self._build_error_result(str(e))

    async def _call_gemini(self, frames: list[str], audio_text: str) -> dict:
        client = await self._get_client()
        system_prompt = self._build_system_prompt(audio_text)

        parts = [{"text": system_prompt}]
        for i, frame_b64 in enumerate(frames):
            parts.append({
                "inline_data": {
                    "mime_type": "image/jpeg",
                    "data": frame_b64,
                }
            })
        parts.append({"text": f"请分析以上 {len(frames)} 个视频关键帧，按要求的JSON格式输出分析结果。"})

        payload = {
            "contents": [
                {
                    "parts": parts,
                }
            ],
            "generationConfig": {
                "temperature": 0.3,
                "maxOutputTokens": 2048,
            },
        }

        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-pro:generateContent?key={self.api_key}"

        try:
            response = await client.post(url, json=payload)
            response.raise_for_status()
            data = response.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            match = re.search(r'\{[\s\S]*\}', text)
            if match:
                return json.loads(match.group())
            return json.loads(text)
        except Exception as e:
            logger.error(f"Gemini API call failed: {e}")
            return self._build_error_result(str(e))

    def _build_error_result(self, error_msg: str) -> dict:
        return {
            "summary": f"云API调用失败: {error_msg[:100]}",
            "scenes": [],
            "objects": [],
            "actions": [],
            "mood": "unknown",
            "highlights": [],
            "error": error_msg,
        }


def encode_frames_to_base64(frames: list[bytes]) -> list[str]:
    result = []
    for frame_data in frames:
        if isinstance(frame_data, bytes):
            result.append(base64.b64encode(frame_data).decode("utf-8"))
        elif isinstance(frame_data, str):
            result.append(frame_data)
        else:
            import cv2
            import numpy as np
            if isinstance(frame_data, np.ndarray):
                _, encoded = cv2.imencode('.jpg', frame_data, [cv2.IMWRITE_JPEG_QUALITY, 85])
                result.append(base64.b64encode(encoded.tobytes()).decode("utf-8"))
    return result
