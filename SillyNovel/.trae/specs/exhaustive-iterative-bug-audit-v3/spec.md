# 穷尽迭代式全局 Bug 审计 v3 Spec

## Why

前两轮针对"叙事约束指纹"功能的审查（深入审查 + 细致审查）共发现并修复 7 个问题，包括 2 个严重 bug（续写/剧场 styleRole 遗漏 narrativeConstraint）、UI 回归（max-height: 40vh）、硬编码颜色、正则字符类错误等。用户反馈"目前一直会检查出 bug"，表明：

- **单点审查已不足以覆盖全局**：每次只审查新功能代码，遗漏了与新功能交互的旧代码路径
- **静态分析无法发现运行时问题**：vue-tsc + vite build 通过不代表运行时无 bug
- **缺乏系统性迭代验证**：修复后未对相关交互链路做回归验证，可能引入新问题

本次审计目标是**全项目穷尽式迭代排查**，覆盖所有可能被忽视的角落，循环迭代直到连续两轮零新发现问题。

## What Changes

- **全项目 13 维度审计**：类型系统、LLM 交互、ContextWeaver、数据库、IPC、UI tokens、错误处理、监听器、竞态、Vue 响应式、软删除、project_memory 硬约束、Prompt 完整性
- **迭代式验证**：每轮发现→修复→回归验证，循环直到连续两轮零新问题
- **跨功能交互验证**：重点审查四层风格指纹与续写/剧场/仿写/分支/排版/深度分析/风格检测的交互
- **静态 + 动态结合**：vue-tsc + vite build + vitest 静态验证，必要时通过日志/CDP 验证运行时行为
- **不引入新功能**：仅修复 bug，不做重构/优化/增强

## Impact

- Affected specs:
  - `add-narrative-constraint-fingerprint`（本次回归验证其 7 个 Task 实现）
  - `upgrade-style-lab-three-layer-fingerprints`（本次验证三层指纹与四层指纹的协同）
  - `zero-issue-final-audit`（本次复用其数据一致性全链路方法）
- Affected code: 全项目 `electron-main/` + `src/` + DB migrations，具体文件随审计发现而定

## ADDED Requirements

### Requirement: 全项目 13 维度穷尽审计

系统 SHALL 对全项目执行 13 个维度的穷尽式审计，每个维度必须给出明确的"通过/不通过"结论，不通过项必须附具体证据（文件:行号 + 问题描述）。

#### Scenario: 类型系统一致性

- **WHEN** 检查 `electron-main/types/index.ts` 中所有接口定义与实际使用点
- **THEN** StyleRole / StyleCard / NarrativeConstraint / StructuralStyle / AuthorFingerprint 接口字段在 DB Row ↔ IPC ↔ Store ↔ UI 全链路类型一致
- **AND** 无 any 类型绕过类型检查的关键路径（worker 入口、IPC handler 返回值除外）
- **AND** vue-tsc -b --force 零错误

#### Scenario: LLM 交互路径完整性

- **WHEN** 检查所有构造 styleRole 并经 ContextWeaver 注入 system 消息的 LLM 调用路径
- **THEN** continueWriting / theater.send / polishText / generateBranches / formatText / distill / style:analyze / style:generate-from-text 8 条路径全部验证
- **AND** 每条路径明确记录是否传递 narrativeConstraint 及原因（设计上不传递的需注释说明）
- **AND** polishText 的 styleCard 深拷贝确实包含 narrativeConstraint 字段
- **AND** distill worker 不直接调用 LLM（project_memory 硬约束）

#### Scenario: ContextWeaver 注入逻辑

- **WHEN** 检查 ContextWeaver.ts 的注入顺序与条件
- **THEN** 全局指令 → L1 风格指纹 → L2 结构性 → L3 作者思想 → L4 叙事约束 → 世界书 → 角色卡，顺序与 project_memory 约束一致
- **AND** getNarrativeConstraint 兼容 narrativeConstraintJson（JSON 字符串）和 narrativeConstraint（对象）两种形式
- **AND** buildNarrativeConstraintSection 五字段全"不适用"时返回空字符串不注入
- **AND** 注入位在技术性指纹之后、世界书之前

#### Scenario: 数据库读写一致性

- **WHEN** 检查 style_roles 表的 narrative_constraint_json 列
- **THEN** migration 011 已创建该列
- **AND** 所有 INSERT INTO style_roles 语句（4 处）包含 narrative_constraint_json 字段
- **AND** styleCardToRow 序列化 narrativeConstraint 为 JSON 字符串
- **AND** styleRowToCard 反序列化 narrative_constraint_json 为对象
- **AND** 空值存 NULL，非空值存 JSON 字符串

#### Scenario: IPC 处理完整性

- **WHEN** 检查所有 style:* / theater:* / ai:* / chapter:* / character:* / worldbook:* IPC handler
- **THEN** 每个 handler 包含 try-catch 和日志（project_memory 硬约束）
- **AND** 错误返回包含中文提示（project_memory 硬约束）
- **AND** preload.ts 与 preload.cjs 的 IPC 暴露一致

#### Scenario: 前端 UI 与 design tokens 合规

- **WHEN** 检查所有 .vue 文件的 `<style>` 块
- **THEN** 无硬编码颜色值（#xxx / rgb / rgba），全部使用 tokens.css 的 CSS 变量
- **AND** 无遗留的 max-height: 40vh 限制 textarea 高度（project_memory 硬约束）
- **AND** 2K 分辨率媒体查询存在且字号调整符合 project_memory 规范

#### Scenario: 错误处理与日志

- **WHEN** 检查所有 IPC handler、API 调用、数据库操作
- **THEN** 全部包含 try-catch（project_memory 硬约束）
- **AND** catch 块记录 logger 日志
- **AND** 错误返回使用中文提示，不暴露技术栈（project_memory 硬约束）

#### Scenario: 事件监听器泄漏

- **WHEN** 检查所有 onMounted 注册的事件监听器
- **THEN** onUnmounted 中有对应的 removeEventListener
- **AND** 推荐使用 AbortController 统一管理（project_memory 硬约束）
- **AND** 防抖/节流定时器在 onUnmounted 中清理

#### Scenario: 并发竞态保护

- **WHEN** 检查项目切换时的状态更新
- **THEN** writing.ts / theater.ts 的 loadRequestId / continueWritingToken / polishToken / formatToken / sendMessageToken 竞态保护有效
- **AND** 过期请求的回调静默丢弃，不覆盖新状态
- **AND** finally 块检查 token 一致性后再重置 isGenerating

#### Scenario: Vue 响应式与 IPC 序列化

- **WHEN** 检查所有跨 IPC 传递的 Vue reactive 对象
- **THEN** 使用 JSON.parse(JSON.stringify()) 深拷贝为普通对象（project_memory 硬约束）
- **AND** IPC 参数对象、styleRole、styleCard、sendParams 等全部深拷贝

#### Scenario: 软删除一致性

- **WHEN** 检查 characters / worldbook / projects / chapters / style_cards 的 DELETE 操作
- **THEN** 全部使用 UPDATE ... SET is_deleted = 1, deleted_at = datetime('now')（project_memory 硬约束）
- **AND** 所有 SELECT 查询包含 WHERE is_deleted = 0 过滤（project_memory 硬约束）
- **AND** volumes 表 INSERT 不包含 is_deleted 字段（project_memory 硬约束）

#### Scenario: project_memory 硬约束合规

- **WHEN** 逐项核对 project_memory.md 中所有硬约束
- **THEN** ContextWeaver 处理顺序、{{char:XX}} 替换、totalTokens > 32000 截断、OpenAI 兼容端点、信号量并发、AiTaskType 统一、theater 模式统一、ChatMessage.role 统一、IPC 实现完整性全部符合
- **AND** 不一致的项标注为 bug 并修复

#### Scenario: Prompt 完整性

- **WHEN** 检查 deep-style-extract.ts 的第四层字段定义、黄金标准、强制要求
- **THEN** 5 个字段定义与 NarrativeConstraint 接口中文键完全一致
- **AND** 黄金标准示例（刘慈欣《镜子》）5 字段值具体可操作
- **AND** 强制要求清单包含"narrativeConstraint 的 5 个字段全部必填"
- **AND** StyleAnalyzer 解析逻辑与 Prompt 输出 schema 一致

### Requirement: 跨功能交互验证

系统 SHALL 重点验证四层风格指纹与以下功能的交互链路：

#### Scenario: 续写流程注入叙事约束

- **WHEN** 激活含叙事约束的风格卡，执行续写
- **THEN** ContextWeaver 构建的 system 消息包含【叙事约束·你必须严格遵守的克制边界】块
- **AND** 续写结果符合叙事约束（如无情感直抒、无装饰性技术描写）

#### Scenario: 剧场模式注入三层+四层指纹

- **WHEN** 激活含完整四层指纹的风格卡，剧场模式发送消息
- **THEN** system 消息包含技术性 + 结构性 + 作者思想 + 叙事约束四块
- **AND** 推演结果符合所有四层约束

#### Scenario: 仿写保留叙事约束

- **WHEN** 使用含叙事约束的风格卡对选中文本执行仿写
- **THEN** 仿写后的文本符合叙事约束（深拷贝的 styleCard 包含 narrativeConstraint）

#### Scenario: 风格检测与编辑器联动

- **WHEN** 打开风格检测面板，编辑器内容变化
- **THEN** 防抖 500ms 重新扫描
- **AND** 忽略状态在新一轮扫描中保留
- **AND** 点击问题项滚动编辑器到对应位置
- **AND** 点击修改按钮选中违规文本

#### Scenario: 深度分析与风格检测协同

- **WHEN** 深度分析生成四层指纹后，立即打开风格检测
- **THEN** styleStore.currentStyle.narrativeConstraint 已更新
- **AND** hasConstraint 计算属性正确判断字段有效性
- **AND** generateRules 生成对应检测规则

### Requirement: 迭代式验证循环

系统 SHALL 执行迭代式验证循环，直到连续两轮零新发现问题：

#### Scenario: 迭代循环

- **WHEN** 完成一轮 13 维度审计 + 跨功能交互验证
- **THEN** 修复所有发现的问题
- **AND** 运行 vue-tsc + vite build + vitest 验证零错误
- **AND** 重新执行一轮审计
- **AND** 若新轮次发现新问题，继续循环；若连续两轮零新问题，审计完成

#### Scenario: 回归验证

- **WHEN** 每次修复后
- **THEN** 运行 vue-tsc -b --force 验证类型
- **AND** 运行 vite build 验证构建
- **AND** 运行 vitest 验证测试
- **AND** 检查修复是否引入新的类型/运行时/功能问题

## MODIFIED Requirements

### Requirement: 审计范围扩展

[基于 `zero-issue-final-audit` 的数据一致性全链路方法，扩展到全项目 13 维度]

本次审计不仅验证数据一致性，还验证：
- 类型系统跨进程一致性
- LLM 交互路径完整性（8 条路径全覆盖）
- project_memory 硬约束逐项合规
- 跨功能交互（四层指纹 × 6 个功能点）
- Prompt 与解析逻辑一致性

## REMOVED Requirements

无（本次为审计+修复，不删除任何现有功能）
