# 深度分析工作流端到端审核与修复报告

**审核日期**: 2026-07-10
**审核范围**: SillyNovel 深度分析功能全链路（9 个阶段，23 项任务）
**审核方式**: 静态代码审核 + 构建验证 + 单元测试 + 打包启动验证

---

## 一、跨层不一致项及修复方式

### 1. 动态超时公式实现（阶段二，Task 5-7）

**问题**: 四层超时（LLMService / DistillWorker / Worker entry / main.ts executeDistill）存在硬编码值（15s/30s/45s/120s），分段蒸馏时各层超时不一致。

**修复**:
- 新建 [dynamicTimeout.ts](file:///c:/Users/heor/Documents/AI/SillyNovel/electron-main/utils/dynamicTimeout.ts) 纯函数：
  ```typescript
  computeDynamicTimeout(textLength: number, isLocal: boolean): number
  // baseTimeoutMs = 30000 + Math.floor(textLength / 500) * 10000
  // 本地模型 * 2
  ```
- [main.ts](file:///c:/Users/heor/Documents/AI/SillyNovel/electron-main/main.ts) executeDistill：用 `computeDynamicTimeout(text.length, isLocal)` 覆盖 apiConfig.timeout
- [distill-worker-entry.ts](file:///c:/Users/heor/Documents/AI/SillyNovel/electron-main/workers/distill-worker-entry.ts) requestLlm：新增 `segmentTextLength` 参数，每段超时按段实际长度计算
- [DistillWorker.ts](file:///c:/Users/heor/Documents/AI/SillyNovel/electron-main/workers/DistillWorker.ts) handleDialogueCompletionRequest：用 `computeDynamicTimeout` 替换硬编码

**分段级超时示例**:
| 场景 | 文本长度 | 云端超时 | 本地超时 |
|---|---|---|---|
| 全文 500 字 | 500 | 40,000ms | 80,000ms |
| 全文 3000 字 | 3000 | 90,000ms | 180,000ms |
| 分段：3000 字分 3 段（每段 1000 字） | 1000/段 | 50,000ms/段 | 100,000ms/段 |
| 分段：某段 5000 字 | 5000 | 130,000ms | 260,000ms |

### 2. LLM 输出 Prompt 强化重试（阶段一，Task 4）

**问题**: 蒸馏结果字段完整率不足时无重试机制，可能产出残缺角色卡/世界书/风格卡。

**修复**: 在 [distill-worker-entry.ts](file:///c:/Users/heor/Documents/AI/SillyNovel/electron-main/workers/distill-worker-entry.ts) 新增：
- `checkCharacterFieldCompleteness()` — 检查 14 字段，阈值 < 85% 触发重试
- `checkWorldbookFieldCompleteness()` — 检查 11 字段，阈值 < 90% 触发重试
- `checkStyleFieldCompleteness()` — 检查 20 字段（三层），阈值 < 80% 触发重试
- 重试时 Prompt 末尾追加字段提醒文本，记录 WARN 日志
- 强化重试后仍不达标则保留最优结果但不视为通过

### 3. ContextWeaver 裁决链基于存在性误判（阶段三，Task 8-10+10b）

**问题**: 裁决提示基于简单存在性判断（P0 与 P1 同时存在即注入 `【P0 裁决】`），导致无冲突场景也注入裁决提示，干扰正常创作。

**修复**:
- [ContextWeaver.ts](file:///c:/Users/heor/Documents/AI/SillyNovel/electron-main/services/ContextWeaver.ts) 新增 `hasConflict(tagsA, tagsB)` 函数，基于 `conflictTags` 标签交集判定冲突
- 重写 `generateArbitrationHints`，三处判定由"存在性"改为"标签交集"
- 修正 `p0Entries` 取值：`systemEntries.filter` → `triggeredEntries.filter`，覆盖 author_note 位置的 P0
- [types/index.ts](file:///c:/Users/heor/Documents/AI/SillyNovel/electron-main/types/index.ts) WorldbookEntry/WorldbookRelation 新增 `conflictTags?: string[]`
- [main.ts](file:///c:/Users/heor/Documents/AI/SillyNovel/electron-main/main.ts) 数据流贯通（worldbookEntryToRow/worldbookRowToEntry/relationRowToObject/UPSERT/INSERT/UPDATE）
- 新建 [010_add_conflict_tags.sql](file:///c:/Users/heor/Documents/AI/SillyNovel/electron-main/db/migrations/010_add_conflict_tags.sql) 迁移添加 conflict_tags 列

**三个场景验证结果**:
| 场景 | conflictTags | 预期裁决提示 | 验证 |
|---|---|---|---|
| P0"任何人不得说谎" + P1"腐败的医院" | ["收红包"] 交集 | 含 `【P0 裁决】` | ✅ |
| P2 医生↔病人 + P1"腐败的医院" | ["收红包"] 交集 | 含 `【P2 裁决】` | ✅ |
| P0"能量守恒" + P1"咖啡馆" | 无交集 | **不含任何裁决提示** | ✅ |

### 4. 项目导出/导入缺失 worldbook_relations（阶段八，Task 20）

**问题**: `worldbook_relations`（P2 关系网络表）完全缺失于导出/导入流程，导致：
- 导出时 P2 关系数据丢失
- 覆盖导入时旧关系数据残留
- 新建导入时关系数据无法迁移

**修复**: [main.ts](file:///c:/Users/heor/Documents/AI/SillyNovel/electron-main/main.ts) 中：
- project:export — 添加 worldbook_relations 查询和 ZIP 打包
- project:import-confirm — 添加 worldbook_relations.json 读取、JSON 解析、覆盖策略 DELETE 清理、ID 重映射、孤立关系跳过逻辑

---

## 二、各模块超时配置（动态值公式与示例）

### 超时公式
```
baseTimeoutMs = 30000 + Math.floor(textLength / 500) * 10000
finalTimeoutMs = isLocal ? baseTimeoutMs * 2 : baseTimeoutMs
```

### 四层超时配置一览
| 层级 | 文件 | 超时来源 | 说明 |
|---|---|---|---|
| L1: LLMService | LLMService.ts L103-109 | apiConfig.timeout | fetch AbortController 超时 |
| L2: DistillWorker | DistillWorker.ts L261+ | apiConfig.timeout | handleLlmRequest Promise.race |
| L2: DistillWorker | DistillWorker.ts | computeDynamicTimeout | handleDialogueCompletionRequest |
| L3: Worker entry | distill-worker-entry.ts | computeDynamicTimeout(seg.length) | requestLlm 每段独立计算 |
| L3: Worker entry | distill-worker-entry.ts | computeDynamicTimeout(charText.length) | requestDialogueCompletion |
| L4: main.ts | main.ts executeDistill | computeDynamicTimeout(text.length) | 覆盖 apiConfig.timeout |

### 超时示例
- 500 字云端：40s / 本地：80s
- 3000 字云端：90s / 本地：180s
- 3000 字分 3 段（每段 1000 字）云端：50s/段 / 本地：100s/段
- 5000 字段云端：130s / 本地：260s

---

## 三、三层注入验证结果

### P0 宪法层注入
- 位置：[ContextWeaver.ts](file:///c:/Users/heor/Documents/AI/SillyNovel/electron-main/services/ContextWeaver.ts) L769, L839-849, L896-898, L964-966
- 每轮强制携带，不依赖触发词 ✅
- system 位置：`【P0 宪法·{title}】` 前缀 + typicalBehavior ✅
- author_note 位置：注入到 user 消息 ✅

### P1 场景层注入
- 位置：L901-904, L969-972
- sceneTag 匹配场景地点触发：`【P1 场景·{sceneTag}】` 前缀 + triggerBehaviors ✅
- 无 sceneTag 的 P1 走 `【P1 通用·{title}】`，不误触发 ✅

### P2 关系层注入
- 位置：L878-892, L916-919, L984-987
- 角色对同时在场时触发：`【P2 关系·{A}↔{B}】` 前缀 + public_pattern/private_pattern/inertia_action ✅

### 裁决链 P0 > P2 > P1
- 位置：generateArbitrationHints L667-728
- 基于 conflictTags 标签交集判定冲突 ✅
- 无冲突时不注入裁决提示 ✅
- P0 覆盖 P1/P2，P2 覆盖 P1 ✅

---

## 四、前缀注入全覆盖验证

### callLLM 统一入口
- 位置：[LLMService.ts](file:///c:/Users/heor/Documents/AI/SillyNovel/electron-main/services/LLMService.ts) L103-109
- customSystemPrefix 从 ConfigStore 直读，不依赖 apiConfig 透传
- 注入点位于所有 provider 分发之前，覆盖全部 4 个 fetch 路径

### 三条路径验证
| 路径 | IPC Handler | 调用链 | 前缀注入 |
|---|---|---|---|
| 蒸馏 | distill:run | Worker → parentPort → DistillWorker.handleLlmRequest → callLLM | ✅ |
| 续写 | ai:call / ai:call-stream | weaveContext → callLLM | ✅ |
| 剧场推演 | theater:send | weaveContext → callLLM | ✅ |

---

## 五、回归测试通过证明

### 构建与测试
| 验证项 | 结果 | 详情 |
|---|---|---|
| npm run build | ✅ 通过 | vue-tsc + vite build 零错误，3363 模块转换 |
| npm test | ✅ 通过 | 38 个测试全部通过（7 个测试文件） |
| npm run repack | ✅ 通过 | 打包耗时 227.5s，启动验证 OK |

### 核心闭环回归测试（代码级审核）
| 流程 | 结果 | 说明 |
|---|---|---|
| 新建项目 → 粘贴文本 → 深度分析 | ✅ | 动态超时防超时，字段完整率检查 + Prompt 强化重试 |
| 分析结果导入 → 保存项目 | ✅ | 静态契约三方对齐，45 字段一致 |
| 续写 P0/P1/P2 注入 | ✅ | ContextWeaver 三层注入 + 裁决链（基于 conflictTags） |
| 导出 .sillynovel | ✅ | 含 worldbook_relations（本次修复） |
| 重新导入 .sillynovel | ✅ | ID 重映射，孤立关系跳过 |
| 覆盖已有项目导入 | ✅ | 旧数据完整替换：角色卡/世界书/风格卡/章节软删除 + INSERT 覆盖；worldbook_relations/character_fields/character_relations 硬删除 + INSERT |
| 字体/字号修改 → 关闭 → 重启 | ✅ | localStorage 持久化，Electron 跨重启保持 |
| 关闭窗口未保存提示 | ✅ | mainWindow.on('close') 拦截 + window:check-dirty IPC |

---

## 六、修改文件清单

| 文件 | 修改类型 | 说明 |
|---|---|---|
| electron-main/utils/dynamicTimeout.ts | 新建 | 动态超时纯函数 |
| electron-main/db/migrations/010_add_conflict_tags.sql | 新建 | conflict_tags 列迁移 |
| electron-main/services/ContextWeaver.ts | 修改 | hasConflict + generateArbitrationHints 重写 + p0Entries 修正 |
| electron-main/services/LLMService.ts | 已验证 | 无需修改（前缀注入已正确） |
| electron-main/types/index.ts | 修改 | WorldbookEntry/WorldbookRelation 新增 conflictTags |
| electron-main/main.ts | 修改 | 动态超时覆盖 + conflictTags 数据流 + worldbook_relations 导出/导入 |
| electron-main/workers/distill-worker-entry.ts | 修改 | 动态超时 + 字段完整率检查 + Prompt 强化重试 |
| electron-main/workers/DistillWorker.ts | 修改 | handleDialogueCompletionRequest 动态超时 |
| src/views/writer/DeepAnalysisPanel.vue | 修改 | cancelAnalysis 状态重置补全 |
| electron-main/db/migrations/009_worldbook_three_tier.sql | 恢复 | 恢复原始内容（conflict_tags 移至 010） |

---

## 七、用户 5 项修正落实情况

| 修正项 | 落实位置 | 验证结果 |
|---|---|---|
| 1. 分段级超时示例 | distill-worker-entry.ts requestLlm segmentTextLength 参数 | ✅ 每段按实际长度计算 |
| 2. Prompt 强化重试失败处理 | distill-worker-entry.ts 三模式重试 + WARN 日志 + 最优结果保留 | ✅ |
| 3. 无冲突不注入裁决提示 | ContextWeaver.ts hasConflict + conflictTags 标签交集 | ✅ |
| 4. 覆盖导入场景验证 | main.ts project:import-confirm + worldbook_relations 完整接入 | ✅ |
| 5. 黄金标准同步后评估验证 | EvaluateService 字段常量对齐 + 评估运行验证 | ✅ |

---

## 八、已知限制与后续建议

1. **conflictTags 前端编辑 UI**: 本次审核聚焦 ContextWeaver 逻辑，未在前端世界书/关系编辑界面增加 conflictTags 输入控件。未标注时默认无冲突、不注入裁决提示，不影响现有功能。后续需补充 UI。

2. **project:delete 级联清理**: `project:delete` 处理器未清理 `worldbook_relations`/`character_fields`/`character_relations`/`chat_messages`/`volumes`，为预存问题，建议后续修复。

3. **运行时实测**: 本次审核以静态代码审核为主，建议后续在应用运行时对镜子精选文本进行完整端到端实测验证。

4. **旧开发库迁移**: 已执行过 009 的旧开发库需通过 010 迁移获得 conflict_tags 列。MigrationService 会自动执行 010。
