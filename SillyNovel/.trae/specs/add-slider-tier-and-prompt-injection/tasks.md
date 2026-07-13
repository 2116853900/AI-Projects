# Tasks

- [x] Task 1: 创建前端档位数据文件 `src/data/sliderTiers.ts`
  - [x] SubTask 1.1: 定义 `TierData` 类型（label: string, userDescription: string, llmHint: string）和 `SliderTierKey` 类型（6 个滑块 key）
  - [x] SubTask 1.2: 填充 6 个滑块 × 5 档位的三层数据（档位标签/用户说明词/LLM 提示词），内容完全来自研发文档第 3 节
  - [x] SubTask 1.3: 导出 `SLIDER_TIERS: Record<SliderTierKey, TierData[]>` 常量（每个滑块 5 个档位数组，索引 0-4 对应档位 1-5）

- [x] Task 2: 创建前端档位工具函数 `src/utils/sliderTiers.ts`
  - [x] SubTask 2.1: 导出 `TIER_VALUES = [0, 2.5, 5, 7.5, 10]` 常量
  - [x] SubTask 2.2: 实现 `snapToTier(value: number): number`（返回最近档位吸附值）
  - [x] SubTask 2.3: 实现 `getTierIndex(value: number): number`（返回 1-5 档位索引）
  - [x] SubTask 2.4: 实现 `getTierData(key: SliderTierKey, value: number): TierData`（返回指定滑块当前档位的完整三层数据）

- [x] Task 3: 改造 `ControlPanel.vue` 的 6 个滑块 UI
  - [x] SubTask 3.1: 删除 `SLIDER_HINTS` 常量和 `getSliderHint` 函数
  - [x] SubTask 3.2: 导入 `SLIDER_TIERS`、`snapToTier`、`getTierIndex`、`getTierData`
  - [x] SubTask 3.3: 为每个 `n-slider` 设置 `:step="2.5"` 实现吸附（0/2.5/5/7.5/10），添加 `@update:value` 事件处理强制吸附
  - [x] SubTask 3.4: 在每个滑块下方添加档位标签栏（5 个 `span` 水平排列，当前档位使用 `var(--text-brand)` 高亮，点击跳转到对应吸附值）
  - [x] SubTask 3.5: 在档位标签栏下方添加用户说明词文本（`var(--body-xs-font-size)` / `var(--text-tertiary)` / 行高 1.5），内容由 `getTierData(key, value).userDescription` 驱动
  - [x] SubTask 3.6: 衔接紧密度滑块显示条件从 `v-if="store.currentMode === 'continue'"` 改为 `v-if="store.currentMode === 'continue' || store.currentMode === 'rewrite'"`
  - [x] SubTask 3.7: 添加档位标签栏和说明词的 CSS 样式（使用 design tokens）

- [x] Task 4: 修改 `src/stores/creation.ts` 的默认值和冲突检测
  - [x] SubTask 4.1: `DEFAULT_CONTROL_ITEMS.cohesionDensity` 从 `8` 改为 `5`
  - [x] SubTask 4.2: 冲突检测规则2 `items.plotTwistIntensity >= 8` 改为 `items.plotTwistIntensity >= 7.5`

- [x] Task 5: 创建后端档位提示词映射 `electron-main/services/context-weaver/slider-instructions.ts`
  - [x] SubTask 5.1: 定义 6 个映射函数（getPacingHint/getEmotionHint/getInfoDensityHint/getDialogueRatioHint/getCohesionHint/getPlotTwistHint），每个函数接收数值返回对应档位的 LLM 提示词
  - [x] SubTask 5.2: 实现 `buildSliderInstruction(inst: TempCreationInstructions | undefined): string`，遍历 6 个滑块字段，拼接非空提示词，返回 `【创作风格指令】\n{提示词换行拼接}` 或空字符串
  - [x] SubTask 5.3: 提示词内容完全来自研发文档第 3 节各档位的"LLM 提示词"字段

- [x] Task 6: 集成后端提示词注入到 ContextWeaver
  - [x] SubTask 6.1: 在 `system-builders.ts` 的 `buildTempInstructions` 中移除 6 个滑块字段的数值注入（narrativePace/emotionalIntensity/infoDensity/dialogueRatio/cohesionDensity/plotTwistIntensity），保留其他非滑块字段
  - [x] SubTask 6.2: 在 `ContextWeaver.ts` 的 `buildSystemMessages` 函数末尾（guidance 层之后或之前，作为独立 system 消息块）调用 `buildSliderInstruction`，非空时 push 到 `systemParts`

- [x] Task 7: 更新类型注释
  - [x] SubTask 7.1: `electron-main/types/creation.ts` 中 `TempCreationInstructions` 的 6 个滑块字段注释从"0-10"更新为"档位值 0/2.5/5/7.5/10"，标注默认值

- [x] Task 8: 验证
  - [x] SubTask 8.1: 运行 `vue-tsc --noEmit` 确认零类型错误
  - [x] SubTask 8.2: 运行 `npm run repack` 打包验证

# Task Dependencies

- Task 2 依赖 Task 1（工具函数引用档位数据类型）
- Task 3 依赖 Task 1 + Task 2（UI 引用档位数据和工具函数）
- Task 5 依赖 Task 7（后端映射函数引用类型定义）
- Task 6 依赖 Task 5（集成调用映射函数）
- Task 8 依赖所有前置任务完成
