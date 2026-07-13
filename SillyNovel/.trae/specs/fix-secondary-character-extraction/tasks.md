# Tasks

- [x] Task 1: 修改 deep-character-extract Prompt 添加 role 字段与次要角色示例
  - 读取 `electron-main/prompts/deep-character-extract.ts`
  - 在 14 字段定义后新增第 15 字段 `role`，取值 protagonist/supporting/antagonist，附说明
  - 在白冰 few-shot 示例后新增罗罗（次要角色）简化 few-shot 示例，从 `UI/mirror_golden_standard.json` 提取，标注 hiddenPersona/thoughtFragment/ambiguities 为空
  - 修改强制要求清单第 1 条：按 role 区分字段要求（主要角色 15 字段必填；次要角色 11 字段必填，hiddenPersona/thoughtFragment/ambiguities 可空）
  - 增强强制要求清单第 9 条：必须提取所有有名字或被明确指代的角色，包括仅出现 1-2 次的次要角色，宁可多提取不可遗漏
  - 验证：Prompt 包含两个 few-shot 示例（白冰全字段 + 罗罗简化字段），强制要求按 role 分级

- [x] Task 2: 修改完整率检查函数支持差异化字段集
  - 读取 `electron-main/workers/distill-worker-entry.ts` 第 559-610 行
  - 将 `CHARACTER_REQUIRED_FIELDS` 拆分为：
    - `CHARACTER_MAIN_REQUIRED_FIELDS`（14 字段，不含 role）：name, alias, corePersona, hiddenPersona, realPersona, dialogueExamples, narrativeStyle, appearanceJson, background, secrets, sceneSlices, ambiguities, thoughtFragment, reactionPattern
    - `CHARACTER_SECONDARY_REQUIRED_FIELDS`（11 字段）：name, alias, corePersona, realPersona, dialogueExamples, narrativeStyle, appearanceJson, background, secrets, sceneSlices, reactionPattern
  - 修改 `checkCharacterFieldCompleteness`：遍历角色时按 `role` 字段选择必填集；role 缺失或非法时按次要角色处理
  - 验证：次要角色 hiddenPersona="" 不扣分；主要角色 hiddenPersona="" 扣分

- [x] Task 3: 添加 role 字段默认值兜底
  - 读取 `electron-main/workers/distill-worker-entry.ts` character 模式结果归一化部分（约第 958-963 行）
  - 在 `deduplicateCharacters` 后、`normalizeDialogueExamples` 前，添加 role 兜底逻辑：遍历角色，若 role 缺失或不在 protagonist/supporting/antagonist 范围内，设为 'supporting'
  - 读取 `electron-main/main.ts` 第 2313-2323 行 `executeDistill` character 模式结果处理
  - 在 id 兜底后添加 role 兜底：若 `!char.role || !['protagonist','supporting','antagonist'].includes(char.role)`，设为 'supporting'
  - 验证：LLM 未输出 role 时角色保存后 DB 中 role='supporting'

- [x] Task 4: 构建与测试验证
  - 运行 `npm run build`（vue-tsc + vite build），确认零错误
  - 运行 `npm test`，确认所有测试通过
  - 运行 `npm run repack`，确认打包成功

# Task Dependencies
- Task 1, 2, 3 可并行（修改不同文件的独立逻辑）
- Task 4 依赖 Task 1-3 全部完成
