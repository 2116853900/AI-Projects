# Tasks

- [x] Task 1: 修复 cohesionDensity 判断条件 `!== 8` → `!== 5`
  - [x] SubTask 1.1: `src/stores/creation.ts:276` 的 `if (items.cohesionDensity !== 8)` 改为 `!== 5`
  - [x] SubTask 1.2: `src/stores/theater.ts:336` 的 cohesionDensity 判断已随 Task 4.1 移除整行

- [x] Task 2: PRESETS 预设值档位化
  - [x] SubTask 2.1: 更新 `src/stores/creation.ts:55-61` 的 5 个内置预设数值字段为合法档位值（0/2.5/5/7.5/10）
  - [x] SubTask 2.2: 在 `applyPreset`（creation.ts:439-455）中对 6 个滑块字段调用 `snapToTier` 吸附
  - [x] SubTask 2.3: 在 `loadDraft`（creation.ts:646-679）合并 controlItems 后对 6 个滑块字段调用 `snapToTier`

- [x] Task 3: evaluateResult 阈值档位化
  - [x] SubTask 3.1: `src/stores/creation.ts:542` 的 `items.narrativePace >= 8` 改为 `>= 7.5`
  - [x] SubTask 3.2: `src/stores/creation.ts:544` 的 `items.plotTwistIntensity >= 8` 改为 `>= 7.5`

- [x] Task 4: 剧场模式与创作模式隔离
  - [x] SubTask 4.1: `src/stores/theater.ts:319-338` 移除 6 个创作滑块字段（narrativePace/emotionalIntensity/infoDensity/dialogueRatio/cohesionDensity/plotTwistIntensity）的复制，保留 wordCount/perspective/emotionalTone 等非滑块项
  - [x] SubTask 4.2: `src/stores/theater.ts:319` 的 `const temp: Record<string, any>` 改为 `const temp: TempCreationInstructions`，import 类型

- [x] Task 5: TheaterView.vue 死代码修复
  - [x] SubTask 5.1: `src/views/TheaterView.vue:929-976` 的 6 个滑块标签映射函数改为基于 `getTierIndex` + `SLIDER_TIERS` 的 `label` 字段，与 ControlPanel.vue 保持一致

- [x] Task 6: 前后端档位常量共享
  - [x] SubTask 6.1: `slider-instructions.ts` import `SLIDER_TIERS`/`SliderTierKey` from `src/data/sliderTiers`，`getTierIndex` from `src/utils/sliderTiers`
  - [x] SubTask 6.2: 删除重复的 `TIER_VALUES`/`getTierIndex`/6 组 `*_HINTS` 常量
  - [x] SubTask 6.3: 新增通用 `getHint(key, value)` 函数，6 个 getter 简化为单行调用
  - [x] SubTask 6.4: `tsconfig.electron.json` 添加 `@/*` 路径别名和 include 范围

- [x] Task 7: truncateHistory 保留 10 轮
  - [x] SubTask 7.1: `electron-main/services/ContextWeaver.ts:206` 的 minKeep 从 10 改为 20
  - [x] SubTask 7.2: 更新注释明确为"保留最近 10 轮（20 条消息）"

- [x] Task 8: AiTaskType 'create' 注册
  - [x] SubTask 8.1: `electron-main/ipc/ai.ts:57` 的 validTypes 追加 `'create'`
  - [x] SubTask 8.2: 新增 migration `003_add_create_to_ai_tasks_type.sql` 扩展 CHECK 约束

- [x] Task 9: 深度分析提取提示词档位化
  - [x] SubTask 9.1: `deep-preset-extract.ts` 提示词要求输出"档位值 0/2.5/5/7.5/10"

- [x] Task 10: UI 文案与样式修复
  - [x] SubTask 10.1: WorldbookView 删除提示改为"删除后可在设置页回收站中恢复"
  - [x] SubTask 10.2: AppRail 始终使用 `var(--bg-base-default)`，移除 isDefaultBg 条件分支
  - [x] SubTask 10.3: ControlPanel.vue 删除 `.slider-hint` 死代码 CSS
  - [x] SubTask 10.4: `.tier-label` 添加 `user-select: none`、`tabindex="0"`、`role="button"`、`@keydown.enter`
  - [x] SubTask 10.5: `creation.ts` 删除 `preGenerationContent` 死代码

- [x] Task 11: 类型逃逸修复
  - [x] SubTask 11.1: `system-builders.ts:666` 的 `as any` 改为 `as string | string[]`
  - [x] SubTask 11.2: `system-builders.ts:713` 的 `as any[]` 改为 `as string[]`

- [x] Task 12: formatChunk type 语义修正
  - [x] SubTask 12.1: `writing.ts:1028` 的 `type: 'rewrite'` 改为 `type: 'generate'`

- [x] Task 13: 验证
  - [x] SubTask 13.1: 运行 `vue-tsc --noEmit` 确认零类型错误
  - [x] SubTask 13.2: 运行 `npm run repack` 打包验证

# Task Dependencies

- Task 1 独立（最高优先级，一行改动修复默认值注入 bug）
- Task 2 独立（PRESETS 档位化）
- Task 3 独立（evaluateResult 阈值）
- Task 4 依赖 Task 1（先修复 `!== 8` 再移除创作滑块复制）
- Task 5 独立（TheaterView 标签映射）
- Task 6 独立（前后端共享重构）
- Task 7 独立（truncateHistory）
- Task 8 独立（AiTaskType 注册）
- Task 9 独立（提示词档位化）
- Task 10 独立（UI 文案与样式）
- Task 11 独立（类型逃逸）
- Task 12 独立（formatChunk type）
- Task 13 依赖所有前置任务完成
