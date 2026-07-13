# 修复 OMNIBUS-FINAL-V4 审查全部发现 Spec

## Why

OMNIBUS-FINAL-V4 审查发现 146 个唯一问题（8 Critical / 28 High / 65 Medium / 45 Low），其中 Critical 问题导致核心功能失效、数据永久丢失、UI 欺骗用户等严重后果。本 Spec 旨在系统性修复所有问题，建立零隐患基线，为下一个大版本迭代奠定基础。

## What Changes

### P0 — Critical 修复（8项，立即执行）
- **OMNI-C0003**: 修复 emotionalIntensity 注入条件错误（creation.ts:271）
- **OMNI-C0002**: 修复 normalizeWorldbook 默认 injectPos 违反 DB CHECK（distill-worker-entry.ts:608）
- **OMNI-C0001**: 修复 worldbook_relations 硬删除违反软删除铁律（project.ts:183,638）
- **OMNI-C0005**: 实现 worldbook_inject_stats 表写入逻辑（注入统计功能）
- **OMNI-C0004**: 移除剧场模式创作控制滑块（UI 欺骗）
- **OMNI-C0006**: 新增迁移为 character_fields/character_relations 添加 is_deleted 列并改为软删除
- **OMNI-C0007**: 修复 5个列表IPC静默吞错返回 []（db.ts）
- **OMNI-C0008**: 修复 db:project:current 静默吞错返回 null（db.ts）

### P1 — High 修复（28项）
- **OMNI-H0001**: 实现 truncatedWarning 写入逻辑（writing.ts onDone 回调）
- **OMNI-H0002**: 修复 cancelGeneration 流式期间失效（currentTaskId 提前赋值）
- **OMNI-H0003**: TensionChart 添加 watch 刷新（theater/TensionChart.vue）
- **OMNI-H0004**: theater:send 两次 INSERT 包裹事务（theater.ts:155-165）
- **OMNI-H0005**: loadHistory 改为 ASC 排序（db.ts:674-679）
- **OMNI-H0006**: 剧场历史截断 slice(-10) 改为 slice(-20)（theater.ts:314）
- **OMNI-H0007**: project:import 增加路径遍历防护（project.ts:442-443）
- **OMNI-H0008**: project:export 自定义模式限制保存路径（project.ts:392-402）
- **OMNI-H0009**: styleAdapter.ts 从 card.parameters 读取3字段（styleAdapter.ts:29-31）
- **OMNI-H0010**: callStream payload 添加 maxTokens 字段（preload.ts:202）
- **OMNI-H0011**: isCharacterResult 增加 !('controlItems' in first) 条件（guards.ts:11-18）
- **OMNI-H0012**: createDiscreteApi 传入 darkTheme（App.vue:54）
- **OMNI-H0013**: 导出补充 3张业务表（project.ts:315-342）
- **OMNI-H0014**: handleSave 改为先 IPC 保存再变更 store（CharacterWorkshop.vue:311-384）
- **OMNI-H0015**: appendToEditor 改为通过 writingStore action 修改（creation.ts:621-622）
- **OMNI-H0016**: polishText 改为通过 creationStore action 修改（writing.ts:797/811）
- **OMNI-H0017**: abortInFlightRequests acquire creationStore generationGuard（writing.ts:537-559）
- **OMNI-H0018**: 26处 console.error 改为 reportError（character/worldbook/style/theater stores）
- **OMNI-H0019**: ContextWeaver 剧场模式代码层面强制隔离滑块注入（ContextWeaver.ts:183-186）
- **OMNI-H0020**: Semaphore.release 开发环境改为 logger.error（Semaphore.ts:72-74）
- **OMNI-H0021**: 4处 mainWindow! 改为安全检查（main.ts 等）
- **OMNI-H0022**: style:adopt-branch JSON.parse catch 块补充错误处理（style.ts:311-319）
- **OMNI-H0023**: Logger.sanitize 增加文件路径过滤（Logger.ts:43-44）
- **OMNI-H0024**: preload.ts 18处 any 替换为具体类型
- **OMNI-H0025**: db:character:list 消除 N+1 查询（db.ts:225-240）
- **OMNI-H0026**: CharacterGrid 添加 loading 状态
- **OMNI-H0027**: CharacterGrid 添加 error 状态
- **OMNI-H0028**: ContinuePanel 分隔条添加键盘操作支持

### P2 — Medium 修复（65项，按模块分组）
- 后端 IPC 层 8项
- 后端核心服务 7项
- Worker/迁移 4项
- 前端 Store 6项
- 角色工坊 5项
- 世界书 4项
- 风格实验室 5项
- 创作模块 4项
- 写作编辑器 6项
- 交互剧场 5项
- 设置/其他 6项
- 类型/工具 5项

### P3 — Low 修复（45项，按类型分组）
- any 类型 15项
- a11y 8项
- UI 令牌 5项
- 性能 4项
- 类型安全 4项
- 文档 3项
- 其他 6项

## Impact

- **Affected specs**: omnibus-final-v4-audit（审查报告作为修复依据）
- **Affected code**: 
  - electron-main/ipc/*.ts（project/db/character/worldbook/style/creation/theater/settings）
  - electron-main/services/*.ts（ContextWeaver/Logger/Semaphore）
  - electron-main/workers/distill-worker-entry.ts
  - electron-main/types/guards.ts
  - electron-main/preload.ts
  - electron-main/main.ts
  - electron-main/db/migrations/（新增迁移 014/015）
  - src/stores/*.ts（writing/character/worldbook/style/creation/theater/settings）
  - src/views/*.vue（CharacterWorkshop/TheaterView/StyleLabView/CreationView/WriterView/SettingsView/App.vue 等）
  - src/utils/styleAdapter.ts
  - src/types/electron.d.ts

## ADDED Requirements

### Requirement: 软删除一致性扩展
系统 SHALL 为 character_fields 和 character_relations 表添加 is_deleted/deleted_at 列，并将所有 DELETE FROM 操作改为 UPDATE ... SET is_deleted=1。

#### Scenario: 删除项目后恢复
- **WHEN** 用户删除项目并从回收站恢复
- **THEN** 角色字段组、关系网络、世界书关系全部完整恢复

### Requirement: 世界书注入统计
系统 SHALL 在 ContextWeaver 触发世界书注入后，写入 worldbook_inject_stats 表（count 累加，last_injected_at 更新）。

#### Scenario: 世界书条目被注入
- **WHEN** 任何 LLM 调用触发了世界书条目注入
- **THEN** worldbook_inject_stats 表对应记录 count+1，last_injected_at 更新为当前时间

### Requirement: IPC 错误透传
系统 SHALL 让所有列表 IPC 在失败时返回 `{success: false, error: '中文错误提示'}`，前端显示错误状态而非空列表。

#### Scenario: 数据库查询失败
- **WHEN** db:character:list 等列表 IPC 查询失败
- **THEN** 返回 `{success: false, error: '...'}`，前端显示错误提示

## MODIFIED Requirements

### Requirement: 创作续写链路完整性
修复 emotionalIntensity 注入条件、truncatedWarning 写入、cancelGeneration 流式期间生效、callStream maxTokens 三端一致，确保创作续写链路6滑块值全旅程无丢失。

### Requirement: 交互剧场功能正确性
移除剧场模式创作控制滑块、TensionChart 添加 watch 刷新、theater:send 包裹事务、loadHistory ASC 排序、历史截断改为20条。

### Requirement: 项目导入导出完整性
导出补充3张业务表、导入增加路径遍历防护、导出限制保存路径、worldbook_relations 改为软删除。

### Requirement: 类型安全与契约一致性
preload.ts 消除 any、isCharacterResult 修复类型守卫、callStream maxTokens 三端对齐、mainWindow! 安全检查。

## REMOVED Requirements

### Requirement: 剧场模式创作控制滑块
**Reason**: 违反"创作指令隔离"铁律（剧场模式绝对不能包含6滑块提示词块），且当前实现 IPC 层硬隔离导致 UI 欺骗
**Migration**: 移除 TheaterView.vue 中的创作控制区，或改为只读展示并标注"剧场模式不使用创作控制"
