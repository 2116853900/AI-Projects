-- 010: 裁决链冲突标记字段
-- 用于 P0/P1/P2 跨层冲突检测:当两个条目的 conflict_tags 存在共同标签时,判定为冲突并注入裁决提示
-- 无共同标签时不注入裁决提示,避免干扰正常创作
ALTER TABLE worldbook_entries ADD COLUMN conflict_tags TEXT;
ALTER TABLE worldbook_relations ADD COLUMN conflict_tags TEXT;
