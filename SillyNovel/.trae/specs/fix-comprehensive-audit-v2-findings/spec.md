# 全面修复审核发现 Spec

## Why
`comprehensive-bug-audit-v2` 审核发现 144 个问题（12 🔴 严重 + 25 🟠 高危 + 53 🟡 中危 + 54 🔵 低危）。其中 P0 严重问题导致数据丢失、并发失效、类型检查盲区、XSS、UI 永久卡死等阻断性缺陷；P1 高危问题导致功能失效、竞态、线程泄漏。必须立即修复才能交付可用版本。

本 spec 聚焦 P0（12 项）+ P1（25 项）+ 关键 P2（影响核心功能的中危）共 ~50 项问题的修复，低危问题（54 项）作为技术债排期处理，不在本次范围。

## What Changes

### 阶段一：P0 严重问题修复（12 项）
- 修复 S-01 导入/导出丢失 character_fields/character_relations 表 + overwrite 未级联清理 + worldbook ON CONFLICT 字段缺失
- 修复 apiService.Semaphore.setMax 双重自增 + release 下溢（并发上限失效）
- 修复 App.vue Ctrl+S 不持久化 + 关闭窗口"保存"失败仍强制关窗（数据丢失）
- 新增 tsconfig.electron.json 覆盖 electron-main/ 目录（类型检查盲区）
- 修复 EditorSurface 创建世界书条目 projectId 为空 + EditorPane v-html XSS
- 修复 characterRowToCard 解析 appearance_json 无 try/catch
- 修复 DistillWorker.terminate() 不 reject 已 pending Promise（UI 永久卡死）
- 修复 TheaterView.onInsertAll 未 await 异步操作

### 阶段二：P1 高危问题修复（25 项）
- 主进程：ChatMessage 未导入、onSaveBeforeClose 死代码清理、deleted_at 类型统一、chapter:list 参数歧义、deep:evaluate 无超时
- LLMService：流式重试重复输出、currentModelProvider 竞态、acquire 不响应 abort
- ContextWeaver：weaveContext 同步 encode 阻塞主进程
- ConfigStore：API Key 明文落盘恢复 safeStorage、maxConcurrency 配置生效
- Worker：线程泄漏（发送响应后退出）、exit 事件不 cleanup、handleLlmRequest 竞态
- writing.ts：{{char:XX}} 清理误删全文占位符
- 视图层：章节软删除、删除提示矛盾、错误静默吞没、跨项目污染、fieldGroups 重名
- 配置/组件：db.query 类型、AppStatusBar 网格、Ctrl+K 双重触发、搜索竞态

### 阶段三：P2 关键中危修复（选择性）
- SSE 解析兼容 \r\n\r\n + data: 无空格写法
- ContextWeaver 关键词匹配大小写 + priority NaN 防御
- Logger sanitize 阈值降低 + 日志轮转 TOCTOU 修复
- AiPolisher try/catch 包裹 + heavy changed 误报
- jsonUtils 调试日志 + 对象边界括号配对
- StyleAnalyzer 使用 extractJson + 显式 temperature
- Stores：closeProjectTag idx 守卫、sendMessage 双重发送、settings autoSaveInterval=0

### 阶段四：验证
- vue-tsc + vite build 零错误
- vitest 全部通过
- repack 打包成功 + 启动无错误

## Impact
- Affected specs: comprehensive-bug-audit-v2, fix-audit-findings
- Affected code:
  - electron-main/main.ts（S-01 导入导出、IPC handler）
  - electron-main/services/apiService.ts（Semaphore 修复）
  - electron-main/services/LLMService.ts（流式重试、竞态、SSE）
  - electron-main/services/ContextWeaver.ts（性能、匹配）
  - electron-main/services/ConfigStore.ts（safeStorage、maxConcurrency）
  - electron-main/services/Logger.ts（sanitize、轮转）
  - electron-main/services/AiPolisher.ts（try/catch、changed）
  - electron-main/services/characterTransform.ts（try/catch）
  - electron-main/services/jsonUtils.ts（日志、边界）
  - electron-main/services/StyleAnalyzer.ts（extractJson、temperature）
  - electron-main/workers/DistillWorker.ts（terminate、exit、竞态）
  - electron-main/workers/distill-worker-entry.ts（线程退出、容错）
  - electron-main/preload.cjs / preload.ts（死代码清理）
  - src/types/electron.d.ts（类型修正）
  - src/App.vue（保存流程、搜索竞态、Ctrl+K）
  - src/stores/writing.ts（占位符清理、closeProjectTag）
  - src/stores/theater.ts（sendMessage 双重）
  - src/stores/settings.ts（autoSaveInterval=0）
  - src/views/writer/EditorSurface.vue（projectId）
  - src/views/style-lab/EditorPane.vue（XSS）
  - src/views/TheaterView.vue（await）
  - src/views/CharacterWorkshop.vue（提示、错误、fieldGroups）
  - src/components/AppStatusBar.vue（grid-row）
  - tsconfig.json / 新增 tsconfig.electron.json

## ADDED Requirements

### Requirement: S-01 导入导出数据完整
系统 SHALL 确保项目导出/导入包含 character_fields 和 character_relations 表数据，且 overwrite 策略级联清理所有子表。

#### Scenario: 导出包含字段组和关系
- **WHEN** 用户导出项目
- **THEN** .sillynovel 文件包含 character_fields.json 和 character_relations.json

#### Scenario: 导入恢复完整数据
- **WHEN** 用户导入项目（new 或 overwrite 策略）
- **THEN** 角色卡字段组、角色关系、世界书深度字段全部恢复

#### Scenario: overwrite 级联清理
- **WHEN** 用户用 overwrite 策略导入
- **THEN** 旧项目的 character_fields/character_relations 被硬删除后再导入新数据

### Requirement: 并发控制可靠
系统 SHALL 确保Semaphore 不会因 setMax 或 release 导致 current 计数错乱或跌破 0。

#### Scenario: setMax 不双重自增
- **WHEN** 切换模型提供者触发 setMax
- **THEN** current 计数正确，不会突破 maxConcurrency 上限

#### Scenario: release 下溢保护
- **WHEN** release 被多次调用或 current 已为 0
- **THEN** 记录 warn 日志并跳过，不会变成负数

### Requirement: 手动保存持久化
系统 SHALL 确保用户按 Ctrl+S 时内容真正写入数据库。

#### Scenario: Ctrl+S 持久化
- **WHEN** 用户在 writer 路由按 Ctrl+S
- **THEN** 调用 autoSave 写库，isDirty 置 false

### Requirement: 关闭窗口保存失败不丢数据
系统 SHALL 确保保存失败时窗口不被强制关闭。

#### Scenario: 保存失败保留窗口
- **WHEN** 用户选"保存"但 autoSave 抛错
- **THEN** 窗口保留，显示错误提示，用户可重试

### Requirement: electron-main 类型检查覆盖
系统 SHALL 确保 electron-main/ 目录被 tsconfig 覆盖，vue-tsc 能捕获类型错误。

#### Scenario: 类型错误被捕获
- **WHEN** electron-main/ 下文件含类型错误
- **THEN** npm run build 时 vue-tsc 报错

### Requirement: 视图层安全
系统 SHALL 确保用户可编辑文本不通过 v-html 渲染，世界书条目创建时 projectId 非空。

#### Scenario: 无 XSS
- **WHEN** 风格卡 sampleText 含恶意 HTML
- **THEN** 通过文本插值渲染，不执行脚本

#### Scenario: 世界书条目归属正确
- **WHEN** 从编辑器选中文本添加到世界书
- **THEN** 条目 projectId 为当前项目 ID

### Requirement: 蒸馏取消不卡死
系统 SHALL 确保蒸馏取消时 run() Promise 被 reject，UI 状态正确恢复。

#### Scenario: 取消蒸馏
- **WHEN** 用户在蒸馏中点击取消
- **THEN** terminate() 主动 reject Promise，isDistilling 置 false

### Requirement: LLM 调用可靠
系统 SHALL 确保流式响应中途网络错误不导致重复输出，acquire 响应 abort 信号。

#### Scenario: 流式网络错误不重试
- **WHEN** 流式响应已推送 chunk 后网络中断
- **THEN** 不重试，直接抛错

#### Scenario: acquire 响应取消
- **WHEN** 信号量已满且用户点取消
- **THEN** acquire 立即 reject AbortError

### Requirement: IPC 死代码清理
系统 SHALL 移除 onSaveBeforeClose / window:save-done 等永不触发的死代码。

#### Scenario: 死代码移除
- **WHEN** 审查 preload.cjs/preload.ts/electron.d.ts
- **THEN** 不含 onSaveBeforeClose 声明和 window:save-before-close 监听

## MODIFIED Requirements

### Requirement: ContextWeaver 性能
系统 SHALL 确保 weaveContext 不阻塞主进程超过 100ms。

#### Scenario: 长历史不卡顿
- **WHEN** 项目积累 200+ 历史消息
- **THEN** weaveContext 执行期间 UI 响应，不出现无响应

## REMOVED Requirements
（无）
