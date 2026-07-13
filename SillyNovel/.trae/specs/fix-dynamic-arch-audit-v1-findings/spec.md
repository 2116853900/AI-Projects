# Fix Dynamic Arch Audit V1 Findings Spec

## Why

DYNAMIC-ARCH-AUDIT-V1 审查发现 50 个架构级缺陷（4 Critical + 9 High + 19 Medium + 18 Low），其中 4 个 Critical 问题导致核心功能完全失效且无用户反馈：
- 角色字段保存永远失败且静默通过（DYN-0011+DYN-0012）
- project:import 路径遍历校验形同虚设（DYN-0020）
- 崩溃恢复失败仍清除快照导致数据永久丢失（DYN-0033）

必须立即进行全面修复，恢复核心功能可用性并消除静默失败链路。

## What Changes

### P0 Critical 修复（4 项）
- **DYN-0011**：saveCharacter 的 INSERT 改为 `ON CONFLICT(id) DO UPDATE SET is_deleted=0, ...`，避免软删除+INSERT 相同 id 触发 UNIQUE 冲突
- **DYN-0012**：character.ts 的 saveCharacter 检查 IPC 返回的 result.success，失败时 throw 错误并弹窗
- **DYN-0020**：project:import 路径遍历校验从 `resolvedImportPath.includes('..')` 改为在原始 `filePath` 上校验 `..` 模式
- **DYN-0033**：App.vue 的 restoreFromSnapshot 返回 Promise<boolean>，autoSave 失败时不清除快照

### P1 High 修复（9 项）
- **DYN-0001**：callStream 取消时先保存 currentTaskId 到局部变量，避免 await 期间被覆写
- **DYN-0009**：character:create 的 7 个字段组 INSERT 包裹事务
- **DYN-0013**：CharacterWorkshop.vue 的 handleEdit 添加未保存确认框
- **DYN-0017**：db:character:list 和 character:load 的 SQL 添加 `AND is_deleted = 0`
- **DYN-0024**：worldbookTransform 补全 injectStats 读取链路
- **DYN-0027**：ContextWeaver 和 ai.ts 实际消费 coherence 字段
- **DYN-0029**：theater 模式隔离 freeCreationInstruction
- **DYN-0038**：switchChapter 先 setCurrentChapter 再 setEditorContent，避免 autoSave 竞态
- **RACE-0001**：autoSave 引入 savePromise 串行化机制
- **SYNC-0001**：characterStore.deleteCharacter 后通知 theaterStore 清理 activeCharacters

### P2 Medium 修复（19 项，关键项）
- **DYN-0002**：truncatedWarning 10 秒自动清空
- **DYN-0003**：appendToEditor 后立即 scheduleAutoSave
- **DYN-0006**：章节切换时复位 currentTaskId/isGenerating
- **DYN-0010**：DetailPanel enterEdit 添加未保存确认
- **DYN-0016**：handleSave 添加 isSaving 锁
- **DYN-0019**：project:import JSON 解析失败返回友好错误
- **DYN-0026**：trash:restore 后 worldbookStore 自动刷新
- **DYN-0028**：新建风格卡 parameters 补全 coherence 字段
- **DYN-0030**：clearMessages 失败弹窗
- **DYN-0032**：beforeunload 同时清除 snapshot
- **DYN-0034**：启动崩溃检测阈值从 5000 降至 2000
- **DYN-0037**：autoSave 引入 isSaving 锁
- **DYN-0040**：剧场与续写使用独立 semaphore
- **RACE-0002**：generateBranches 每个分支独立 taskId
- **SYNC-0005**：loadProject 后立即清空 creationStore
- 其余 4 项 Medium 见 tasks.md

### P3 Low 修复（18 项）
- 静默失败反馈补全、payload 类型清理、注释修正、资源释放顺序等

## Impact

- Affected specs: dynamic-arch-audit-v1
- Affected code:
  - `electron-main/ipc/db.ts` (saveCharacter UNIQUE 修复)
  - `electron-main/ipc/project.ts` (路径遍历校验)
  - `electron-main/ipc/character.ts` (事务包裹)
  - `electron-main/ipc/theater.ts` (freeCreationInstruction 隔离)
  - `electron-main/ipc/ai.ts` (独立 semaphore)
  - `electron-main/services/ContextWeaver.ts` (coherence 消费)
  - `electron-main/services/transform/worldbookTransform.ts` (injectStats 链路)
  - `src/App.vue` (崩溃恢复)
  - `src/stores/character.ts` (result.success 检查)
  - `src/stores/writing.ts` (autoSave 锁、switchChapter 竞态)
  - `src/stores/theater.ts` (clearMessages 反馈、幽灵角色清理)
  - `src/stores/style.ts` (coherence 持久化)
  - `src/stores/creation.ts` (loadProject 清空)
  - `src/views/CharacterWorkshop.vue` (handleEdit 确认、isSaving 锁)
  - `src/views/characters/DetailPanel.vue` (enterEdit 确认)
  - `src/views/SettingsView.vue` (回收站刷新)
  - `src/views/writer/EditorSurface.vue` (onChunk 卸载守卫)

## ADDED Requirements

### Requirement: P0 Critical 静默失败链路修复

系统 SHALL 确保角色字段保存、项目导入路径校验、崩溃恢复三个核心链路在失败时显式反馈，且成功路径不引入数据丢失风险。

#### Scenario: 角色字段保存成功
- **WHEN** 用户编辑角色字段后点击保存
- **THEN** DB 通过 `ON CONFLICT(id) DO UPDATE` 完成 UPSERT，store 检查 result.success，UI 显示"角色已保存"

#### Scenario: 角色字段保存失败
- **WHEN** DB 写入失败（如磁盘满）
- **THEN** store 抛出错误，UI 显示"保存失败：{错误原因}"，不显示成功提示

#### Scenario: project:import 路径遍历防护
- **WHEN** 用户选择包含 `..` 的路径
- **THEN** 在原始 filePath 上校验 `..` 模式，拒绝导入并显示"文件路径不合法"

#### Scenario: 崩溃恢复失败保留快照
- **WHEN** 用户选择恢复快照但 autoSave 失败
- **THEN** 不清除 crashRecoverySnapshot，UI 显示"恢复失败，可重试"

### Requirement: P1 High 并发与时序修复

系统 SHALL 通过锁机制、串行化和独立资源池消除 autoSave 竞态、switchChapter 竞态和 callStream 取消时序问题。

#### Scenario: autoSave 并发安全
- **WHEN** 多个调用点并发触发 autoSave
- **THEN** 通过 savePromise 串行化，后保存基于最新内容，不发生覆盖

#### Scenario: switchChapter 章节内容隔离
- **WHEN** 用户快速切换章节
- **THEN** 先 setCurrentChapter 再 setEditorContent，旧章节 autoSave 不污染新章节

#### Scenario: callStream 取消不丢失 taskId
- **WHEN** 用户在 callStream await 期间点击取消
- **THEN** currentTaskId 已保存到局部变量，取消信号正确发送，流被中止

### Requirement: P1 High 数据完整性与同步修复

系统 SHALL 确保角色创建事务完整、字段组查询过滤软删除、删除角色后剧场同步清理、coherence 滑块生效、剧场模式指令隔离、注入统计链路完整。

#### Scenario: 角色创建事务原子性
- **WHEN** character:create 创建 7 个字段组时中途失败
- **THEN** 事务回滚，不留孤儿字段组，UI 显示错误

#### Scenario: 删除角色后剧场清理
- **WHEN** 用户删除角色 X，剧场 activeCharacters 含 X
- **THEN** theaterStore 收到通知，自动从 activeCharacters 移除 X

#### Scenario: coherence 滑块生效
- **WHEN** 用户调整"连贯"滑块到 7.5
- **THEN** ContextWeaver 将 coherence 映射到 LLM 参数，生成文字连贯性变化

#### Scenario: 剧场模式指令隔离
- **WHEN** 用户在剧场模式发送消息
- **THEN** freeCreationInstruction 不被注入 L2，剧场只受剧场专属指令控制

### Requirement: P2 Medium 体验完整性修复

系统 SHALL 补全 truncatedWarning 自动清空、编辑未保存确认、isSaving 锁、回收站刷新、snapshot 清理、5 秒崩溃阈值、独立 semaphore、generateBranches taskId 隔离、loadProject creationStore 清空等 19 项体验缺陷。

### Requirement: P3 Low 清理与反馈补全

系统 SHALL 补全 18 项 Low 级别的静默失败反馈、类型清理、资源释放顺序、注释修正等。

## MODIFIED Requirements

### Requirement: 软删除一致性

软删除实现 SHALL 使用 `ON CONFLICT(id) DO UPDATE SET is_deleted=0, deleted_at=NULL, ...` 替代"软删除+INSERT 相同 id"模式，所有查询 SHALL 包含 `WHERE is_deleted = 0` 过滤。

### Requirement: autoSave 并发安全

autoSave SHALL 使用 savePromise 串行化机制，确保并发调用按顺序执行；isSaving 锁 SHALL 防止 handleSave 重复触发。

### Requirement: 崩溃恢复数据安全

restoreFromSnapshot SHALL 返回 Promise<boolean>，失败时 SHALL NOT 清除 crashRecoverySnapshot；beforeunload SHALL 同时清除 snapshot 和 bootTime；启动崩溃检测阈值 SHALL 为 2000ms。
