# SillyNovel 架构级深度审查（动态行为模拟版）Spec

## Why
SillyNovel 即将进入下一个大版本迭代，需在交付前建立"零隐患基线"。过往审查（OMNIBUS-FINAL-V4 等）将代码当成静止文本逐文件检查，漏网了 `project:import` 静默失败、`DetailPanel.vue` 编辑锁误伤切换、`watch` 跳过同步等严重 Bug。本次审查方法论彻底升级：**从静态分析转向动态行为模拟**，让代码在脑海中"跑"起来，穷尽系统在正常、异常、边界、并发条件下的一切设计缺陷。

三个必须铭记的血泪教训：
1. `project:import` 路径白名单拒绝 → 用户界面毫无反馈（失败路径反馈缺失）
2. `DetailPanel.vue` 编辑锁 `if (isEditing) return` → 误伤切换角色时的草稿同步（守卫条件过载）
3. 角色切换后面板不更新 → `watch` 因编辑模式跳过关键同步（状态锁定导致协同断裂）

根本原因：过去审查未把代码当成"随时间演化、受用户行为驱动、各模块相互影响的动态系统"。

## What Changes
- 新增 `DYNAMIC-ARCH-AUDIT-REPORT.md` 审查报告，输出到项目根目录
- 审查不修改任何源码，仅产出诊断报告（修复工作由后续 spec 承接）
- 审查覆盖 `electron-main/`、`src/`、`migrations/` 全部文件

## Impact
- 受影响的代码：无（纯审查任务，不修改源码）
- 受影响的资源：仅在项目根目录新增 `DYNAMIC-ARCH-AUDIT-REPORT.md`
- 受影响的规范：无

## ADDED Requirements

### Requirement: 动态行为模拟审查（权重 50%）
系统 SHALL 对 8 条核心用户操作流进行动态行为模拟，每条流必须覆盖正常路径、至少 3 个异常路径和边界/并发条件，并对每一步操作检查 6 个维度（状态一致性、锁生命周期、错误可见性、恢复能力、时序依赖、并发安全）。

#### Scenario: 8 条操作流全覆盖
- **WHEN** 动态行为模拟完成
- **THEN** 必须完成以下 8 条操作流的模拟：
  1. 创作续写全流程（滑块调整→续写→流式生成→插入正文→目录刷新→切换章节）
  2. 角色深度编辑与切换（新建→编辑→保存→切换→切回→验证）
  3. 项目导入导出全流程（导出→切换项目→导入→数据完整性验证）
  4. 世界书创建、触发与注入（P0/P1/P2 条目→触发续写→验证注入）
  5. 风格卡应用与切换（激活→续写→切换→再续写）
  6. 交互剧场全流程（添加角色→推演→消息→张力曲线→插入正文）
  7. 应用生命周期与崩溃恢复（打开→写作→崩溃→重启→恢复）
  8. 并发与资源竞争专项（蒸馏+续写并发、切换项目、自动保存冲突）

#### Scenario: 六维度检查
- **WHEN** 模拟每一步操作
- **THEN** 必须同时检查以下 6 个维度并记录结果：
  - **State（状态一致性）**：Pinia Store、Vue 响应式数据、DB 记录、localStorage 是否一致
  - **Lock（锁生命周期）**：锁获取/释放/超时机制
  - **Feedback（错误可见性）**：失败时用户是否看到 message.error/dialog.error/UI 变化
  - **Recovery（恢复能力）**：失败后用户能否重试或返回上一步
  - **Timing（时序依赖）**：是否存在隐式依赖异步副作用
  - **Concurrency（并发安全）**：快速切换/取消/重复点击是否状态错乱

#### Scenario: 异常路径注入
- **WHEN** 模拟每条操作流
- **THEN** 必须注入至少 3 个异常路径（网络故障、校验拒绝、并发冲突、资源不足等），观察系统反应

### Requirement: 全项目模式化问题扫描（权重 30%）
系统 SHALL 对全项目执行 4 类模式化扫描，比简单 grep 更深入，需理解上下文。

#### Scenario: 静默失败全面歼灭
- **WHEN** 扫描完成
- **THEN** 必须检查：
  - 所有 `if (...) return` 前置条件，条件不满足时是否返回错误或调用 message.error
  - 所有 try...catch 块，catch 中是否只有 logger.error 而无前端通知
  - 所有 IPC 调用的前端代码，是否处理了 result.success === false
  - 所有涉及文件、路径、权限、配置校验的代码，失败处是否有反馈

#### Scenario: 守卫条件无害化审查
- **WHEN** 扫描完成
- **THEN** 必须对每个状态变量（isEditing/isGenerating/isFormatting/isDistilling 等）：
  - 构建"影响范围图"：列出所有被 `if (thisState) return` 阻断的操作
  - 逐一评估：哪些是应该阻断的，哪些是被误伤的
  - 重点检查：编辑锁是否阻止角色切换？生成锁是否阻止内容保存？格式化锁是否阻止项目切换？

#### Scenario: 跨组件/跨 Store 状态同步验证
- **WHEN** 扫描完成
- **THEN** 必须构建全局状态依赖图，验证：
  - characterStore.createCharacter 后 worldbookStore 是否刷新
  - writingStore.switchProject 后 creationStore 是否清空
  - editorContent 变更后 isDirty/wordCount/headings 是否自动更新

#### Scenario: 异步时序与竞态条件分析
- **WHEN** 扫描完成
- **THEN** 必须检查：
  - 所有 `const result = await api();` 后更新 UI 的模式，await 期间组件是否可能已卸载
  - 所有 currentTaskId/abortController 赋值点，确保异步操作发起前就已可用
  - 所有 watch/computed 依赖的数据是否可能异步加载，是否存在初始 undefined 导致崩溃

### Requirement: 架构维度与历史债务审查（权重 20%）
系统 SHALL 结合动态模拟发现，完成架构割裂分析、五大超大任务方案更新和架构健康度评估。

#### Scenario: 架构割裂深度分析
- **WHEN** 架构分析完成
- **THEN** 必须检查：
  - 范式冲突：组件内直接调用 window.silly.xxx 的老代码，ipc 层含业务逻辑的越界代码
  - 类型代沟：新接口是否因依赖旧松散类型而降低类型安全
  - 遗留孤岛：根据 architecture-summary.json 找出未被任何文件 import 的组件/函数/模块

#### Scenario: 五大超大任务渐进式方案
- **WHEN** 方案更新完成
- **THEN** 必须基于本次审查新发现的问题，重新评估优先级并给出更安全的拆分步骤：
  1. writingStore 拆分
  2. DeepAnalysisPanel 拆分（蒸馏状态必须先提升到全局 Store）
  3. 提示词外部化
  4. IPC 样板消除
  5. 类型统一

#### Scenario: 架构健康度综合评估
- **WHEN** 评估完成
- **THEN** 必须输出：
  - 全局依赖图：标记循环依赖和分层违规
  - 状态地图：每个关键状态的所有者、生产者、消费者
  - 资源锁地图：所有并发锁的类型、保护范围、释放条件、风险点

### Requirement: 最终报告产出
系统 SHALL 生成 `DYNAMIC-ARCH-AUDIT-REPORT.md`，包含 6 个部分。

#### Scenario: 报告结构完整
- **WHEN** 报告生成完成
- **THEN** 报告必须包含：
  1. 执行摘要：架构级缺陷总数（按严重度）、最致命的 5 个设计缺陷、必须立刻实施的 3 个架构修复方案
  2. 8 条用户操作流韧性测试报告：每条流一张表格（检查点/正常路径结果/异常路径结果/发现的问题 ID）
  3. 全项目模式化问题清单：按"静默失败/守卫条件过载/状态不同步/并发时序缺陷"分类
  4. 架构健康度评估：依赖图、状态地图、锁地图、架构割裂专题
  5. 超大任务优化方案：5 个方案的详细渐进实施路线图
  6. 附录：原有 15 个维度的补充发现

#### Scenario: 问题分级标准
- **WHEN** 对发现的问题分级
- **THEN** 必须遵循四级分类：
  - Critical（C）：阻断性缺陷，影响核心功能或导致数据丢失/损坏/泄露
  - High（H）：严重影响用户体验或功能正确性，但非完全阻断
  - Medium（M）：影响体验、可维护性或存在潜在风险
  - Low（L）：建议性优化，非功能性问题

#### Scenario: 问题条目 16 字段规范
- **WHEN** 记录每个问题
- **THEN** 必须包含 16 个字段：id、severity、file、line、dimension、role、title、story_impact、current_behavior、expected_behavior、trigger、impact、fix_suggested、is_regression、introduced_by、previous_id
