from __future__ import annotations

import asyncio
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional


@dataclass
class StyleProfile:
    sentiment_score: float = 0.5
    liveliness: float = 0.5
    professionalism: float = 0.5
    length_preference: int = 20
    uses_emoji: bool = False
    common_patterns: list = field(default_factory=list)
    tone_keywords: list = field(default_factory=list)


class _BaseStyleEngine:
    """Base class providing common filename sanitization and conflict resolution."""

    # Windows reserved filenames that cannot be used as file/directory names
    _RESERVED_NAMES = {
        "CON", "PRN", "AUX", "NUL",
        "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
        "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    }

    def sanitize_filename(self, name: str, max_length: int = 200) -> str:
        illegal_chars = r'[\\/:*?"<>|]'
        name = re.sub(illegal_chars, '_', name)
        name = name.strip('. ')
        name = name.rstrip('.')
        name = re.sub(r'\s+', ' ', name)
        name = name.strip()

        if len(name) > max_length:
            half = max_length // 2
            head = name[:half]
            tail = name[-half:]
            name = f"{head}...{tail}"

        name = name.strip('_- ')

        if not name:
            name = "未命名视频"

        # Reject Windows reserved filenames by appending an underscore.
        # This prevents generating filenames like "CON", "NUL", "AUX" which
        # would fail on Windows filesystem operations.
        stem = Path(name).stem.upper()
        if stem in self._RESERVED_NAMES:
            name = f"{name}_"

        return name

    def resolve_conflict(self, name: str, existing_names: set) -> str:
        if name not in existing_names:
            return name
        i = 1
        base_name = name
        while f"{base_name}_{i}" in existing_names:
            i += 1
        return f"{base_name}_{i}"


class StyleEngine(_BaseStyleEngine):
    POSITIVE_WORDS = {
        "精彩", "完美", "震撼", "惊艳", "绝美", "最美", "超棒", "厉害",
        "好看", "漂亮", "美丽", "壮观", "感动", "开心", "快乐", "幸福",
        "优秀", "经典", "推荐", "必看", "宝藏", "神作", "绝佳", "无敌",
    }

    NEGATIVE_WORDS = {
        "糟糕", "失败", "无聊", "难看", "失望", "可惜", "遗憾", "差劲",
        "不行", "不好", "拉胯", "翻车", "踩雷", "避雷", "吐槽", "无语",
    }

    ACTIVE_PATTERNS = {
        "！", "!!", "!!!", "～", "~", "❤", "✨", "🔥", "💯", "💪",
        "＃", "#", "哇", "天哪", "卧槽", "太", "超级", "非常", "绝了",
    }

    PROFESSIONAL_PATTERNS = {
        "分析", "评测", "测评", "教程", "指南", "攻略", "解读", "解析",
        "报告", "总结", "回顾", "前瞻", "对比", "横评", "深度", "专业",
    }

    CASUAL_PATTERNS = {
        "日常", "vlog", "生活", "记录", "分享", "随拍", "碎片", "瞬间",
        "流水账", "开箱", "探店", "打卡", "逛街", "做饭", "吃饭",
    }

    DOMAIN_KEYWORDS = {
        "tech": {"科技", "数码", "手机", "电脑", "AI", "人工智能", "编程", "代码", "芯片", "硬件"},
        "travel": {"旅行", "旅游", "风景", "景点", "打卡", "游记", "出境", "自驾", "徒步", "露营"},
        "food": {"美食", "吃", "餐厅", "料理", "探店", "做饭", "菜谱", "烘焙", "甜品", "火锅"},
        "lifestyle": {"生活", "日常", "vlog", "记录", "分享", "家居", "穿搭", "美妆", "护肤", "健身"},
        "education": {"学习", "教程", "课程", "知识", "科普", "讲解", "入门", "进阶", "考试", "复习"},
        "entertainment": {"游戏", "电影", "音乐", "综艺", "搞笑", "段子", "挑战", "开箱", "评测", "盘点"},
        "business": {"商业", "创业", "投资", "理财", "经济", "营销", "管理", "职场", "赚钱", "副业"},
    }

    async def analyze_examples(self, examples: list[str]) -> StyleProfile:
        if not examples:
            return StyleProfile()

        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(None, self._analyze_sync, examples)

    def _analyze_sync(self, examples: list[str]) -> StyleProfile:
        profile = StyleProfile()

        total_length = 0
        sentiment_total = 0.5
        liveliness_total = 0.0
        professionalism_total = 0.0
        emoji_count = 0
        all_words: list[str] = []

        for text in examples:
            text = text.strip()
            if not text:
                continue

            total_length += len(text)

            pos_count = sum(1 for w in self.POSITIVE_WORDS if w in text)
            neg_count = sum(1 for w in self.NEGATIVE_WORDS if w in text)
            if pos_count + neg_count > 0:
                sentiment_total = pos_count / (pos_count + neg_count)

            active_count = sum(1 for p in self.ACTIVE_PATTERNS if p in text)
            liveliness_total += min(active_count / 5.0, 1.0)

            prof_count = sum(1 for p in self.PROFESSIONAL_PATTERNS if p in text)
            casual_count = sum(1 for p in self.CASUAL_PATTERNS if p in text)
            if prof_count + casual_count > 0:
                professionalism_total += prof_count / (prof_count + casual_count)
            else:
                professionalism_total += 0.5

            words = re.findall(r'[\w\u4e00-\u9fff]+', text)
            all_words.extend(words)

            emoji_pattern = re.compile(
                r'[\U0001F300-\U0001F9FF]|[\U0001FA00-\U0001FA6F]|'
                r'[\U0001FA70-\U0001FAFF]|[\u2600-\u27BF]|[\u2B50]|'
                r'[\u2702-\u27B0]|[\u2600-\u26FF]',
                re.UNICODE,
            )
            emoji_count += len(emoji_pattern.findall(text))

        num_examples = max(len(examples), 1)
        profile.sentiment_score = round(sentiment_total, 2)
        profile.liveliness = round(min(liveliness_total / num_examples, 1.0), 2)
        profile.professionalism = round(min(professionalism_total / num_examples, 1.0), 2)
        profile.length_preference = max(10, min(total_length // num_examples, 80))
        profile.uses_emoji = emoji_count > 0

        word_freq: dict[str, int] = {}
        for w in all_words:
            if len(w) >= 2:
                word_freq[w] = word_freq.get(w, 0) + 1
        profile.tone_keywords = sorted(word_freq, key=word_freq.get, reverse=True)[:20]

        patterns: list[str] = []
        for text in examples:
            for p in self.ACTIVE_PATTERNS:
                if p in text and p not in patterns:
                    patterns.append(p)
            for p in self.PROFESSIONAL_PATTERNS:
                if p in text and p not in patterns:
                    patterns.append(p)
            for p in self.CASUAL_PATTERNS:
                if p in text and p not in patterns:
                    patterns.append(p)
        profile.common_patterns = patterns[:10]

        return profile

    async def generate_name(
        self,
        video_content: dict,
        style_profile: StyleProfile,
        liveliness_bias: float = 0.0,
        professionalism_bias: float = 0.0,
    ) -> str:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(
            None,
            self._generate_name_sync,
            video_content,
            style_profile,
            liveliness_bias,
            professionalism_bias,
        )

    def _generate_name_sync(
        self,
        video_content: dict,
        style_profile: StyleProfile,
        liveliness_bias: float,
        professionalism_bias: float,
    ) -> str:
        parts: list[str] = []

        mood = video_content.get("mood", "neutral")
        mood_map = {
            "positive": "精彩",
            "negative": "记录",
            "exciting": "燃爆",
            "calm": "静谧",
            "tense": "紧张",
        }
        mood_prefix = mood_map.get(mood, "")

        if style_profile.professionalism + professionalism_bias > 0.6:
            if mood_prefix:
                parts.append(f"{mood_prefix}·")
        else:
            if style_profile.liveliness + liveliness_bias > 0.6:
                if mood_prefix:
                    parts.append(f"{mood_prefix}！")

        objects = video_content.get("objects", [])
        if objects:
            top_objects = sorted(objects, key=lambda o: o.get("confidence", 0), reverse=True)
            obj_names = [o.get("name", "") for o in top_objects[:3] if o.get("name")]
            if obj_names:
                parts.append("·".join(obj_names[:2]))

        actions = video_content.get("actions", [])
        if actions:
            action_keywords = [a.get("type", "") for a in actions[:2] if a.get("type")]
            for ak in action_keywords:
                if ak not in " ".join(parts):
                    parts.append(ak)
                    break

        scenes = video_content.get("scenes", [])
        if scenes:
            scene_types = list(dict.fromkeys(s.get("scene_type", "") for s in scenes if s.get("scene_type")))
            if scene_types:
                parts.append(scene_types[0])

        summary = video_content.get("summary", "")
        if summary:
            words = re.findall(r'[\w\u4e00-\u9fff]+', summary)
            keywords = [w for w in words if len(w) >= 2 and w not in ["的", "了", "是", "在", "和", "与"]][:3]
            for kw in keywords:
                if kw not in " ".join(parts):
                    parts.append(kw)
                    break

        if not parts:
            parts.append("未命名视频")

        name = "-".join(parts) if style_profile.professionalism + professionalism_bias > 0.5 else "".join(parts)
        name = re.sub(r'-{2,}', '-', name)

        if style_profile.uses_emoji:
            emoji_map = {
                "positive": "✨",
                "negative": "💔",
                "exciting": "🔥",
                "calm": "🌿",
                "tense": "⚡",
                "neutral": "📹",
            }
            emoji = emoji_map.get(mood, "")
            if emoji and emoji not in name:
                name = f"{emoji}{name}"

        name = self.sanitize_filename(name, max_length=style_profile.length_preference)
        return name


class StyleEngineStub(_BaseStyleEngine):
    async def analyze_examples(self, examples: list[str]) -> StyleProfile:
        return StyleProfile()

    async def generate_name(
        self,
        video_content: dict,
        style_profile: StyleProfile,
        liveliness_bias: float = 0.0,
        professionalism_bias: float = 0.0,
    ) -> str:
        summary = video_content.get("summary", "视频")
        objects = video_content.get("objects", [])
        if objects:
            obj_name = objects[0].get("name", "")
            return f"{summary[:15]}_{obj_name}" if obj_name else summary[:30]

        mood = video_content.get("mood", "")
        if mood:
            return f"{mood}_{summary[:20]}"
        return f"视频_{summary[:25]}"