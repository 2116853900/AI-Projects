# SillyNovel 阻塞项修复 Spec

## Why

最终综合审核发现 5 项必须修复的阻塞问题：L3 流式后处理缺失（续写/分支生成无去 AI 味）、角色删除级联 LIKE 误删世界书（可能丢失用户数据）、硬删除违反 D-03 红线（无回收站）、两个 Vue 组件内存泄漏。这些问题影响功能正确性、数据安全和长期稳定性，必须在交付前修复。

## What Changes

- **AI-11**：在 `ai:call-stream` 流式完成回调中调用 `aiPolisher.polish`，仅 medium/heavy 时执行，替换原始文本并保留 originalText 支持撤销
- **S-03**：将 `db:character:delete` 的 `LIKE '%${name}%'` 改为按 `char-wb-${id}` ID 模式精确删除关联世界书条目
- **S-04**：将 characters/worldbook_entries/style_roles/chapters 的 DELETE 改为 UPDATE is_deleted=1；新增回收站 IPC 和设置页回收站面板
- **S-01**：StyleLabView.vue 在 onUnmounted 中移除所有 addEventListener 注册的监听器
- **S-02**：CharacterWorkshop.vue 同 S-01

## Impact

- Affected specs: final-comprehensive-audit（阻塞项修复）
- Affected code:
  - `electron-main/main.ts` — ai:call-stream handler、db:character:delete、db:worldbook:delete、style:delete、db:chapter:delete、新增回收站 IPC
  - `electron-main/services/AiPolisher.ts` — 无需修改（现有 polish 方法已满足）
  - `src/views/StyleLabView.vue` — 补充 onUnmounted 清理
  - `src/views/CharacterWorkshop.vue` — 补充 onUnmounted 清理
  - `src/views/SettingsView.vue` — 新增回收站面板入口
  - `src/stores/settings.ts` — 新增回收站相关 action（如需要）

## ADDED Requirements

### Requirement: L3 流式后处理

`ai:call-stream` handler 在流式文本完全接收后、发送 `ai:stream-done` 事件前，SHALL 调用 `aiPolisher.polish` 进行 L3 后处理。

#### Scenario: medium/heavy 模式下续写

- **WHEN** 用户在 humanityLevel 为 medium 或 heavy 时调用续写（ai:call-stream）
- **THEN** 流式完成后对 fullText 应用 L3 后处理（连接词稀释、句式打散、删除万能开头）
- **AND** `ai:stream-done` 事件携带的 fullText 为后处理结果
- **AND** 原始未处理文本通过 originalText 字段返回，支持用户撤销

#### Scenario: off/light 模式下续写

- **WHEN** humanityLevel 为 off 或 light
- **THEN** 不执行 L3 后处理，直接返回原始流式文本

### Requirement: 角色删除精确清理世界书

`db:character:delete` SHALL 按 `char-wb-${character.id}` ID 模式精确删除角色关联的世界书条目，禁止使用 LIKE 模糊匹配。

#### Scenario: 删除角色

- **WHEN** 用户删除角色
- **THEN** 仅删除 ID 为 `char-wb-${character.id}` 的世界书条目
- **AND** 不影响其他包含该角色名的世界书条目

### Requirement: 软删除与回收站

characters、worldbook_entries、style_roles、chapters 表的删除操作 SHALL 使用软删除（UPDATE is_deleted=1, deleted_at=now），而非硬删除。

#### Scenario: 删除角色/世界书/风格卡/章节

- **WHEN** 用户删除任意上述实体
- **THEN** 该实体标记为 is_deleted=1，deleted_at=当前时间
- **AND** 实体不再出现在常规列表查询中（已有 WHERE is_deleted=0 过滤）
- **AND** 实体可通过回收站恢复

#### Scenario: 回收站访问

- **WHEN** 用户在设置页点击"回收站"入口
- **THEN** 显示所有 is_deleted=1 的实体列表（按类型分类）
- **AND** 每项支持"恢复"操作（UPDATE is_deleted=0, deleted_at=NULL）

### Requirement: Vue 组件事件监听器清理

StyleLabView.vue 和 CharacterWorkshop.vue SHALL 在 onUnmounted 中移除所有 onMounted 中通过 addEventListener 注册的事件监听器。

#### Scenario: 组件反复挂载/卸载

- **WHEN** 用户在页面间反复切换 10 次
- **THEN** 内存中事件监听器数量不增长

## MODIFIED Requirements

### Requirement: ai:call-stream handler

**原实现**：流式完成后直接发送 `ai:stream-done` 事件，携带原始 fullText。

**新实现**：流式完成后，若 humanityLevel 为 medium/heavy，调用 `aiPolisher.polish(fullText, aiLevel)`，用 polished.text 替换 fullText 后再发送 `ai:stream-done` 事件。

### Requirement: db:character:delete handler

**原实现**：使用 `DELETE FROM worldbook_entries WHERE keywords LIKE '%${row.name}%'` 级联删除。

**新实现**：使用 `UPDATE worldbook_entries SET is_deleted=1, deleted_at=datetime('now') WHERE id = ?` 删除 ID 为 `char-wb-${id}` 的条目；角色本身改为 `UPDATE characters SET is_deleted=1, deleted_at=datetime('now') WHERE id = ?`。

### Requirement: db:worldbook:delete / style:delete / db:chapter:delete handlers

**原实现**：使用 `DELETE FROM <table> WHERE id = ?` 硬删除。

**新实现**：使用 `UPDATE <table> SET is_deleted=1, deleted_at=datetime('now') WHERE id = ?` 软删除。

## REMOVED Requirements

无
