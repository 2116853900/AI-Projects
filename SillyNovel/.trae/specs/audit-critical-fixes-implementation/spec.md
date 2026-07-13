# 关键修复实现审核 Spec

## Why
上一轮完成了 critical-fixes-and-feature-enhancements spec 的 23 项任务实现，并在修复启动崩溃时调整了 Logger.ts 和 preload.cjs。需要系统性审核这些修改是否引入了 bug、是否存在不合理的设计、以及是否与现有功能冲突，确保交付质量。

## What Changes
- 审核本轮两项紧急修复（Logger.ts 路径初始化、preload.cjs IPC 同步）的正确性和副作用
- 审核 critical-fixes spec 中 23 项任务（4S + 4P0 + 15P1）的实现质量
- 识别潜在 bug、竞态条件、资源泄漏、类型不一致、架构矛盾
- 输出审核报告，列出发现项及修复建议

## Impact
- Affected specs: critical-fixes-and-feature-enhancements
- Affected code:
  - electron-main/services/Logger.ts（紧急修复）
  - electron-main/preload.cjs（紧急修复）
  - electron-main/services/ConfigStore.ts（P0-07）
  - electron-main/services/LLMService.ts（P1-07/08/09, S-03）
  - electron-main/services/apiService.ts（P1-09）
  - electron-main/services/characterTransform.ts（P1-16）
  - electron-main/ipc-utils.ts（P1-15）
  - electron-main/main.ts（综合）
  - electron-main/workers/distill-worker-entry.ts（P0-02）
  - electron-main/workers/DistillWorker.ts（P0-02）
  - src/stores/character.ts、worldbook.ts、style.ts、writing.ts、settings.ts（P0-03/04, S-02/03）
  - src/views/SettingsView.vue（S-03）
  - src/views/writer/DeepAnalysisPanel.vue（P1-03/06/11）
  - src/views/writer/EditorSurface.vue、FloatingToolbar.vue（P1-05）
  - src/views/writer/WritingSuggestionsPanel.vue（S-04）
  - src/views/writer/ContextPanel.vue（S-04）
  - src/App.vue（S-02）
  - src/types/electron.d.ts
  - electron-main/db/migrations/007_add_active_style_id.sql（P1-04）
  - src/__tests__/*.test.ts（P1-16）
  - vitest.config.ts、package.json

## ADDED Requirements

### Requirement: 紧急修复正确性审核
系统 SHALL 审核本轮两项紧急修复的正确性。

#### Scenario: Logger.ts 路径初始化审核
- **WHEN** 审核 Logger.ts 构造函数修改
- **THEN** 验证 app.getPath('userData') 在 app 模块加载后即可使用（无需 isReady），try/catch 回退逻辑健全，不会在打包环境崩溃

#### Scenario: preload.cjs IPC 同步审核
- **WHEN** 审核 preload.cjs 新增 IPC
- **THEN** 验证所有新增 IPC（onCheckDirty/onSaveBeforeClose/analyzeWriting/setActiveForProject/getActiveForProject/exportProject/importProject/importProjectConfirm）与 preload.ts 和 main.ts 的 handler 一一对应，参数签名一致

### Requirement: 23 项任务实现质量审核
系统 SHALL 审核 23 项任务的实现质量，识别潜在 bug。

#### Scenario: S 级功能审核
- **WHEN** 审核 S-01 至 S-04 实现
- **THEN** 验证：S-01 导出/导入事务化和错误回滚；S-02 窗口关闭拦截无死锁；S-03 本地模型连接失败提示；S-04 分析失败降级处理

#### Scenario: P0 级修复审核
- **WHEN** 审核 P0-02/03/04/07 实现
- **THEN** 验证：P0-02 补全超时不阻塞主流程；P0-03 isGenerating 保护充分；P0-04 loadRequestId 机制无竞态窗口；P0-07 加密迁移逻辑安全

#### Scenario: P1 级修复审核
- **WHEN** 审核 P1-01 至 P1-16 实现
- **THEN** 验证：并发控制无死锁；错误处理中间件不吞异常；日志过滤不误伤；单元测试覆盖边界；风格持久化无跨项目污染

### Requirement: 架构一致性审核
系统 SHALL 审核修改是否与现有架构约束一致。

#### Scenario: 类型一致性
- **WHEN** 审核 preload.ts、preload.cjs、electron.d.ts、main.ts
- **THEN** 验证所有 IPC 通道名、参数类型、返回类型四处一致

#### Scenario: 资源管理
- **WHEN** 审核新增的事件监听器、定时器、AbortController
- **THEN** 验证在 onUnmounted 或 finally 中正确释放，无泄漏

#### Scenario: 数据完整性
- **WHEN** 审核数据库迁移和事务
- **THEN** 验证 007 迁移可重复执行，导入事务失败时回滚完整

## MODIFIED Requirements
（无）

## REMOVED Requirements
（无）
