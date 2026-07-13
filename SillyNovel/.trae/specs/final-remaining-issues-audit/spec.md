# 终审彻查残留问题修复 Spec

## Why

前 6+ 轮审计已修复大量问题，但 3 个并行深度审计子代理又发现 **2 个 P0、17 个 P1、35 个 P2** 共 54 个残留问题，分布在数据完整性、错误恢复、异步竞态、资源泄漏、安全性、UI/UX、架构一致性 7 个维度。用户要求"严肃彻查所有还没有发现的问题然后修复，直到没有问题为止"，必须本轮彻底清零。

## What Changes

### P0 阻断级（2 项，必修）
- **项目软删除级联**：`project:delete` 时同步软删除其下 characters/worldbook_entries/style_roles/chapters；`trash:restore` 时反向恢复
- **退出竞态修复**：`before-quit` 先中止所有进行中的 AI 流（abortControllers），再关闭 DB

### P1 重要级（17 项，必修）
**错误恢复（2 项）**：
- 封装 `safeSend(sender, channel, ...args)` 替换所有 `event.sender.send` 调用，检查 `isDestroyed()`
- API Key 在 safeStorage 不可用时拒绝保存而非明文存储

**异步竞态（2 项）**：
- `loadProject` 移除重复加载，完全依赖各视图 watcher
- `deleteCharacter`/`deleteEntry` 用过滤后列表设置 currentCharacterId

**资源泄漏（5 项）**：
- StyleLabView/ControlsWrapper/EditorPane onUnmounted 清理防抖定时器
- RightTriggeredBadge 添加 onUnmounted 清理 pulseTimer
- LLM SSE Reader 用 try/finally 释放 reader（cancel + releaseLock）
- worldbook highlightTriggered 定时器累积修复（clearTimeout + 单例）

**架构一致性（5 项）**：
- 默认模型名统一为 `deepseek-chat`（character.ts:23 + main.ts 5 处回退默认值）
- `trash:restore` 角色恢复时用 `id = ? OR id LIKE 'char-wb-?-%'` 恢复字段级条目
- `electron.d.ts` 同步 preload.ts 实际暴露的 7 处签名
- `db:chapter:get`/`db:project:get` 错误返回统一为 `{ success: false, error }`
- IPC 错误处理统一为 `{ success: false, error }` 不 throw（settings:get/set、db:list 类）

**UI/UX 关键缺陷（3 项）**：
- 路由添加未保存守卫（writingStore.isDirty 时弹确认对话框）
- AppTitlebar worldbook variant 窗口控制按钮添加 @click 功能
- DistillStrip "拖拽文本到此处"提示移除或实现 drop 事件

### P2 改进级（35 项，选择性修复关键项）
- 查询补齐 `is_deleted = 0` 过滤（character:delete、chapter:save）
- TheaterView onMounted 与 watch immediate 去重
- libraryPath/logPath 路径校验（必须绝对路径）
- DeepAnalysisPanel 硬编码颜色改为 design tokens
- window.prompt 替换为 Naive UI dialog（WorldbookView/ChapterTree）
- DistillStrip "拖拽"提示改为"点击开始"
- EditorSurface 移除硬编码示例文本
- 日志 INFO 降级为 DEBUG（成功路径）
- DistillWorker humanityLevel 链接用户设置
- `: any` 类型治理（重点 IPC 边界）
- 可访问性 aria-label 补齐（关键按钮）

## Impact

- **Affected specs**: zero-issue-final-audit, deep-exhaustive-audit（在它们基础上深化）
- **Affected code**:
  - `electron-main/main.ts` — project:delete 级联、before-quit、safeSend、IPC 错误统一、trash:restore
  - `electron-main/services/ConfigStore.ts` — safeStorage 回退策略
  - `electron-main/services/LLMService.ts` — SSE reader 释放
  - `electron-main/workers/DistillWorker.ts` — humanityLevel 透传
  - `src/stores/writing.ts` — loadProject 去重
  - `src/stores/character.ts` — deleteCharacter 选中、selectedModel 默认值
  - `src/stores/worldbook.ts` — highlightTriggered 定时器、deleteEntry
  - `src/views/StyleLabView.vue` — onUnmounted 清理定时器
  - `src/views/style-lab/ControlsWrapper.vue` — onUnmounted 清理定时器
  - `src/views/style-lab/EditorPane.vue` — onUnmounted 清理定时器
  - `src/views/worldbook/RightTriggeredBadge.vue` — 添加 onUnmounted
  - `src/views/TheaterView.vue` — onMounted/watch 去重
  - `src/views/writer/DeepAnalysisPanel.vue` — design tokens
  - `src/views/characters/DistillStrip.vue` — 移除拖拽提示
  - `src/views/writer/EditorSurface.vue` — 移除示例文本
  - `src/views/WorldbookView.vue` — window.prompt 替换
  - `src/views/writer/ChapterTree.vue` — window.prompt 替换
  - `src/views/SettingsView.vue` — API 配置校验
  - `src/router/index.ts` — 未保存守卫
  - `src/components/AppTitlebar.vue` — worldbook variant 按钮功能
  - `src/types/electron.d.ts` — 签名同步

## ADDED Requirements

### Requirement: 项目软删除级联
The system SHALL cascade soft-delete to all child resources when a project is soft-deleted.

#### Scenario: 删除项目
- **WHEN** 用户调用 `project:delete(projectId)`
- **THEN** projects 表 UPDATE is_deleted=1，同时 characters/worldbook_entries/style_roles/chapters 全部 UPDATE is_deleted=1

#### Scenario: 恢复项目
- **WHEN** 用户调用 `trash:restore({type:'project', id})`
- **THEN** 项目及其子资源全部 UPDATE is_deleted=0

### Requirement: 应用退出时安全中止 AI 流
The system SHALL abort all in-flight AI streams before closing the database on app quit.

#### Scenario: AI 生成中关闭窗口
- **WHEN** AI 流式调用进行中，用户关闭窗口
- **THEN** 所有 abortControllers 调用 abort()，更新任务状态为 cancelled，然后才关闭 DB

### Requirement: IPC 错误统一返回格式
The system SHALL return `{ success: false, error: string }` for all IPC failures, never throw.

#### Scenario: IPC handler 抛异常
- **WHEN** 任何 IPC handler 内部抛异常
- **THEN** catch 块返回 `{ success: false, error: '中文描述' }`，前端用 `.success` 判断

### Requirement: 路由未保存守卫
The system SHALL warn user before navigating away with unsaved content.

#### Scenario: 编辑器有未保存内容切换路由
- **WHEN** writingStore.isDirty === true 且用户点击 AppRail 切换路由
- **THEN** 弹出 Naive UI dialog "有未保存的更改，是否离开？"，确认后才导航

## MODIFIED Requirements

### Requirement: event.sender.send 安全性
所有 `event.sender.send` 调用 MUST 先检查 `isDestroyed()`，封装为 `safeSend`。

### Requirement: LLM SSE Reader 资源释放
LLMService 的流式读取 MUST 用 try/finally 释放 reader（cancel + releaseLock）。

### Requirement: API Key 加密
safeStorage 不可用时 MUST 拒绝保存 API Key 并提示用户，不得明文存储。

### Requirement: trash:restore 角色字段级条目
角色恢复时 MUST 用 `id = ? OR id LIKE 'char-wb-?-%'` 恢复概览 + 字段级世界书条目。

### Requirement: 默认模型名统一
所有 `apiConfig.model` 默认值和 UI 下拉默认值 MUST 为 `deepseek-chat`。

## REMOVED Requirements

### Requirement: window.prompt 用于用户输入
**Reason**: 破坏视觉一致性，暗色环境下原生 prompt 白色突兀
**Migration**: 替换为 Naive UI `dialog.create` 配合 `h(NInput)`
