# 静默失败歼灭与守卫条件无害化审查 Spec

## Why
SillyNovel 项目中存在大量 IPC handler 和 store 在异常路径下静默返回空数组或伪装成功（`{ canceled: true }`）的情况，用户在遇到数据库错误、窗口未就绪、配置损坏等问题时得不到任何反馈，会误以为"没有数据"或"自己取消了操作"。同时，多个状态变量（isGenerating/isEditing/formatting 等）作为重入锁使用，可能误伤正常操作（如编辑锁阻止角色切换、生成锁阻止页面导航）。本次审查旨在系统性扫描这两类问题，产出问题清单与影响范围图，为后续修复提供依据。

## What Changes
- 扫描 1.1：`if (...) return` 前置条件模式扫描，识别 catch 中 `return []` / `return null` / `return undefined` / `return { success: false }` 且无前端通知的静默失败点
- 扫描 1.2：try...catch 块扫描，检查 catch 中是否只有 logger 而无前端通知、是否将原始错误返回前端、是否缺少 finally 释放资源、JSON.parse 是否有 try-catch 包裹
- 扫描 1.3：IPC 调用前端处理扫描，检查 `window.silly.*` 调用是否处理 `result.success === false`、失败时是否显示错误提示、是否有 `.then()` 无 `.catch()`
- 扫描 1.4：文件/路径/权限/配置校验扫描，检查失败处是否有用户反馈、路径遍历防护是否完整、配置写入白名单是否严格
- 扫描 2.1：搜索所有状态变量（isEditing/isGenerating/isFormatting/isDistilling/isLoading/isSaving/isImporting/isExporting 等）
- 扫描 2.2：为每个状态变量构建影响范围图（定义位置、被阻断的操作清单）
- 扫描 2.3：逐一评估误伤（应该阻断 vs 误伤 vs 需评估），特别检查 DetailPanel.vue enterEdit 守卫和 watch 同步是否彻底
- 产出：纯 Markdown 格式的审查报告章节，包含三部分（静默失败问题清单表格、守卫条件影响范围图、16 字段问题清单）

## Impact
- Affected specs: 无（本次为审查任务，不修改代码）
- Affected code:
  - `electron-main/ipc/*.ts`（所有 IPC handler）
  - `electron-main/services/*.ts`（ConfigStore、DatabaseService、LLMService 等）
  - `src/stores/*.ts`（writing、creation、character、worldbook、style、settings 等）
  - `src/**/*.vue`（所有 Vue 组件，特别关注 DetailPanel.vue）
  - `src/**/*.ts`（排除 stores 的前端工具/服务）

## ADDED Requirements

### Requirement: 静默失败问题清单
审查报告 SHALL 包含第一部分"静默失败问题清单"，以 Markdown 表格呈现，列包含：问题ID（SILENT-XXXX 格式）、severity（Critical/High/Medium/Low）、file、line、模式类型（if-return / try-catch-no-notify / ipc-no-error-handling / file-validation-no-feedback）、问题描述、应有行为、风险等级。

#### Scenario: 静默失败问题被完整识别
- **WHEN** 扫描所有 IPC handler 和 store
- **THEN** 所有 catch 中 return [] 且无前端通知的点位被列入清单
- **AND** 所有前置条件 return 伪装成功的点位被标注为 Critical

#### Scenario: dialog-window 伪装取消被识别
- **WHEN** mainWindow 为 null 时 dialog:open/dialog:save 返回 `{ canceled: true, filePaths: [] }`
- **THEN** 该问题被列入清单并标注为静默失败

### Requirement: 守卫条件影响范围图
审查报告 SHALL 包含第二部分"守卫条件影响范围图"，为每个状态变量列出：状态变量名、定义位置（文件:行）、被阻断的操作清单、误伤评估（应该阻断/误伤/需评估）。

#### Scenario: 编辑锁影响范围被完整描绘
- **WHEN** 扫描 isEditing 状态变量
- **THEN** 列出所有被 isEditing 阻断的操作（角色切换、章节切换、保存等）
- **AND** 评估每个阻断是否为误伤

#### Scenario: 生成锁影响范围被完整描绘
- **WHEN** 扫描 isGenerating 状态变量
- **THEN** 列出所有被 isGenerating 阻断的操作（继续生成、保存、页面导航等）
- **AND** 评估每个阻断是否为误伤

#### Scenario: DetailPanel.vue enterEdit 守卫被验证
- **WHEN** 检查刚修复的 DetailPanel.vue enterEdit 守卫
- **THEN** 验证守卫是否彻底（是否在所有退出路径重置 isEditing）
- **AND** 验证 watch 同步是否彻底（角色切换时是否正确清理编辑状态）

### Requirement: 16 字段问题清单
审查报告 SHALL 包含第三部分"发现的问题清单"，每个问题包含 16 个字段：id、severity、file、line、dimension、role、title、story_impact、current_behavior、expected_behavior、trigger、impact、fix_suggested、is_regression、introduced_by、previous_id。

#### Scenario: 每个问题字段完整
- **WHEN** 记录发现的问题
- **THEN** 16 个字段全部填写，无遗漏
- **AND** is_regression 字段标注是否为回归问题
- **AND** fix_suggested 字段给出具体的修复建议
