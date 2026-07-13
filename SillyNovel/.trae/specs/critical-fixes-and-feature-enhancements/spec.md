# 关键修复与功能增强 Spec

## Why

SillyNovel 经过 8 轮审计修复后，稳定性与数据完整性已达较高水平，但仍缺乏关键的用户资产安全机制（备份/恢复）、本地推理能力（Ollama）、智能创作辅助（AI 写作建议），且存在若干数据完整性缺陷、竞态条件、错误反馈不足等问题。本 spec 旨在一次性补齐 S 级核心功能、修复 P0 级阻断缺陷、完善 P1 级体验问题，使产品达到可交付状态。

## 现状核查结论（实现前必读）

经代码验证与用户确认，以下任务已完成，本 spec 不再重复实现（仅在回归测试中验证无回归）：
- **P0-01 深度字段保存**：[main.ts:525](file:///c:/Users/heor/Documents/AI/SillyNovel/electron-main/main.ts) 的 saveCharacter INSERT 已包含 alias/core_persona/hidden_persona/real_persona/thought_fragment/reaction_pattern/appearance_json 全部 7 个深度字段。
- **P0-03 续写竞态**：[writing.ts:596](file:///c:/Users/heor/Documents/AI/SillyNovel/src/stores/writing.ts) continueWriting 已有 `if (isGenerating.value) return` 保护，generateBranches 同样有保护。本 spec 保留该任务项用于确认无误，若已有保护充分则无需改动。
- **P0-05 风格卡删除清理激活状态**：用户确认已完成。
- **P0-06 恢复角色强制原始 projectId**：用户确认已完成（trash:restore 已含 char-wb-* 关联恢复）。
- **P1-12 恢复角色同步恢复关联世界书条目**：[main.ts:3695](file:///c:/Users/heor/Documents/AI/SillyNovel/electron-main/main.ts) trash:restore 已实现 `id = ? OR id LIKE 'char-wb-?-%'` 关联恢复。

以下任务部分完成，需补全：
- **S-02**：路由导航守卫（beforeRouteLeave）已拦截页面内跳转，需补 Electron 窗口关闭拦截（主进程监听 close → IPC 通知渲染进程检查 isDirty → 弹模态框）+ 自动保存防抖间隔 5s→3s。
- **P0-04**：loadProject 已移除重复加载，需补 loadCharacters/loadEntries 的请求版本号机制。
- **P1-04**：当前 activeStyleId 为全局持久化（ConfigStore），需改为按项目存储（projects 表或 project_meta）。

## 架构决策反转（需特别注意）

- **P0-07 移除 API Key 加密**：此任务反转之前的"API Key must be encrypted"硬约束。用户明确要求移除 safeStorage 加密，改为明文存储。实现时需：移除 ConfigStore 的 safeStorage 调用、编写兼容逻辑解密旧数据重新明文存储、确保 P1-14 日志过滤生效防止明文泄露。**此变更同时更新 project_memory 中的硬约束。**

- **P0-02 对话示例补全**：此任务与"Worker 不应直接调用 LLM"约束冲突。实现时不由 Worker 直接调用 LLM，而是 Worker 通过消息请求主进程代理发起补全 LLM 请求（复用现有 distill:llm-request 消息通道）。

## What Changes

### S 级（最高优先级新功能）
- **S-01 项目备份与恢复**：新增 `.sillynovel`（ZIP）格式导出/导入，含 manuscript.md + characters.json + worldbook.json + styles.json + theater.json + project_meta.json；导入时支持冲突处理（覆盖/新项目）。
- **S-02 切换/关闭前自动保存提示（补全）**：主进程监听窗口 close 事件，通过 IPC 通知渲染进程检查 isDirty，若 true 弹三选项模态框（保存/不保存/取消），选择取消时阻止窗口关闭；自动保存防抖间隔 5s→3s。
- **S-03 本地 LLM 推理接口（Ollama）**：设置页新增本地模型配置区，LLMService 增加提供者判断分支（云端/本地），本地模型并发限制放宽。
- **S-04 AI 写作建议**：写作编辑器右侧新增"写作建议"面板，分析当前章节返回结构化 conflicts/deviations JSON。

### P0 级（必须立即修复）
- **P0-02 对话示例补全**：蒸馏解析后若 dialogueExamples < 2，由主进程代理发起补全 LLM 请求（15s 超时保护），失败不阻断流程。
- **P0-03 续写竞态（确认）**：continueWriting 已有 isGenerating 保护，本任务确认保护充分（含 UI disabled 绑定），若无遗漏则不改。
- **P0-04 项目切换竞态**：character/worldbook store 增加请求版本号（loadRequestId）机制，丢弃过期请求结果。
- **P0-07 移除 API Key 加密**：移除 safeStorage，明文存储，兼容解密旧数据，配合 P1-14 日志过滤。

### P1 级（本版本应修复）
- **P1-01 世界书映射差异化**：syncWorldbookFromCharacter 按关键词差异化设置 injectPos/priority（秘密→author_note/9，风格→author_note/7，其余→system/5）。
- **P1-02 世界书注入状态提示**：ContextWeaver 返回注入条目数，右侧面板显示，0 条时淡色提示。
- **P1-03 深度分析取消按钮**：DeepAnalysisPanel 增加取消按钮 + AbortController。
- **P1-04 风格激活按项目持久化**：activeStyleId 从全局改为按项目存储（projects 表新增字段或 project_meta）。
- **P1-05 仿写空文本校验**：polishText 调用前校验 selectedText 非空。
- **P1-06 导入同名角色冲突提示**：导入前名称匹配，冲突时弹框选择覆盖/跳过/创建副本。
- **P1-07 API 错误类型细化**：按 HTTP 状态码映射中文提示（401/429/5xx/网络/404）。
- **P1-08 LLM 截断检测提示**：检查 finish_reason === 'length'，显示黄色警告。
- **P1-09 统一 LLM 并发控制**：apiService 导出单例 globalSemaphore（maxConcurrency=6），所有 LLM 调用路径 acquire/release。
- **P1-10 磁盘空间不足友好提示**：捕获 ENOSPC 错误转中文提示。
- **P1-11 批量导入失败反馈**：逐项导入收集结果，弹摘要对话框。
- **P1-13 发布版禁用 DevTools**：生产环境 webPreferences.devTools = false。
- **P1-14 日志过滤敏感信息**：logger 过滤 sk- 开头字符串，超 500 字符截断。
- **P1-15 IPC 错误处理中间件**：新建 withErrorHandler 高阶函数统一包裹 IPC handler。
- **P1-16 关键数据转换单元测试**：Vitest 测试 characterCardToRow/normalizeChar/parseCharacterJson。

## Impact
- Affected specs: final-remaining-issues-audit（P0-07 反转其 safeStorage 决策）、zero-issue-final-audit
- Affected code:
  - 主进程：main.ts（IPC handler、close 拦截、syncWorldbook）、ConfigStore.ts（加密移除）、LLMService.ts（提供者分支、并发、错误细化）、ContextWeaver.ts（注入状态）、Logger.ts（过滤、ENOSPC）、workers/distill-worker-entry.ts（对话示例补全）
  - 前端 store：writing.ts（自动保存间隔）、character.ts（版本号）、worldbook.ts（版本号、注入状态）、style.ts（按项目持久化）、settings.ts（本地模型配置）
  - 前端视图：DeepAnalysisPanel.vue（取消、导入冲突）、SettingsView.vue（备份/恢复/本地模型）、WriterView/EditorSurface（写作建议面板、仿写校验）、App.vue（close 拦截 IPC 响应）
  - 新增：ipc-utils.ts（错误中间件）、src/__tests__/（单元测试）
  - 数据库：projects 表新增 active_style_id 字段（迁移）

## ADDED Requirements

### Requirement: 项目备份与恢复（S-01）
系统 SHALL 提供项目级完整数据导出与导入功能，导出为 `.sillynovel`（ZIP）格式，含稿件、角色、世界书、风格、剧场历史、项目元数据；导入时校验完整性并支持冲突处理。

#### Scenario: 导出当前项目
- **WHEN** 用户在设置/项目管理页点击"导出项目"
- **THEN** 系统将当前项目全部数据打包为 `.sillynovel` 文件并下载，过程中显示进度

#### Scenario: 导入项目且 ID 冲突
- **WHEN** 用户导入 `.sillynovel` 文件且项目 ID 已存在
- **THEN** 系统提示选择"覆盖已有项目"或"作为新项目导入"，用户确认后执行对应策略

### Requirement: 切换/关闭前未保存提示（S-02）
系统 SHALL 在窗口关闭前由主进程通过 IPC 通知渲染进程检查 isDirty，若为 true 则弹出三选项模态框（保存/不保存/取消），选择取消时阻止窗口关闭。

#### Scenario: 关闭窗口时有未保存修改
- **WHEN** 用户关闭窗口且 isDirty 为 true
- **THEN** 主进程监听 close 事件，通过 IPC 通知渲染进程，渲染进程弹模态框，用户选择"保存"则保存后允许关闭，"不保存"则直接关闭，"取消"则阻止关闭

### Requirement: 本地 LLM 推理接口（S-03）
系统 SHALL 支持 Ollama 等本地推理服务，设置页可配置本地端点和模型名，LLM 调用根据提供者自动切换目标。

#### Scenario: 本地模型不可用
- **WHEN** 用户选择本地模型但 Ollama 未启动
- **THEN** 显示中文提示"无法连接到本地模型，请检查Ollama是否启动"

### Requirement: AI 写作建议（S-04）
系统 SHALL 提供剧情矛盾检测与角色一致性提醒，返回结构化 conflicts/deviations JSON 并在右侧面板展示。

#### Scenario: 分析当前章节
- **WHEN** 用户点击"分析当前章节"按钮
- **THEN** 系统提取章节文本+激活角色卡+世界书，调用 LLM 返回 conflicts 和 deviations 列表，展示在面板

### Requirement: 对话示例补全（P0-02）
系统 SHALL 在蒸馏解析后若 dialogueExamples < 2，自动由主进程代理发起补全 LLM 请求生成至少 3 组对话，15s 超时保护，失败不阻断流程。

### Requirement: 项目切换请求版本号（P0-04）
系统 SHALL 在 character/worldbook store 使用请求版本号机制，快速切换项目时丢弃过期请求结果。

### Requirement: 统一 LLM 并发控制（P1-09）
系统 SHALL 在 apiService 导出单例 globalSemaphore（maxConcurrency=6），所有 LLM 调用路径 acquire/release，确保全局并发不超限。

### Requirement: IPC 错误处理中间件（P1-15）
系统 SHALL 提供 withErrorHandler 高阶函数统一包裹 IPC handler，自动捕获异常并返回标准化 `{ success: false, error, code }`。

### Requirement: 关键数据转换单元测试（P1-16）
系统 SHALL 使用 Vitest 为 characterCardToRow/normalizeChar/parseCharacterJson 编写单元测试，覆盖正常/旧数据/边界值。

## MODIFIED Requirements

### Requirement: API Key 存储（P0-07）
API Key SHALL 以明文形式存储于 electron-store（移除 safeStorage 加密）。应用启动时检测旧版加密数据并解密重新明文存储。日志输出 SHALL 过滤 sk- 开头字符串防止泄露。

### Requirement: 风格卡激活状态持久化（P1-04）
风格卡激活状态 SHALL 按项目存储（projects 表 active_style_id 字段），而非全局存储。项目加载时自动恢复，切换时同步更新。

## REMOVED Requirements

### Requirement: API Key safeStorage 加密
**Reason**: 用户明确要求移除，本地环境加密有解密失败风险，且 P1-14 日志过滤可防止明文泄露。
**Migration**: 应用启动时检测旧版 base64 加密数据，调用 safeStorage.decryptString 解密后以明文重新存储，之后移除 safeStorage 调用。
