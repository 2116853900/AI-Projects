# SillyNovel 比赛级最终全方位审核 Spec

## Why
SillyNovel 即将参加比赛，此前已完成多轮审核（逻辑一致性、UI 设计质量、邻近区域、类型安全、数据链路等），但每轮审核都聚焦特定维度。本次为最终一轮全方位深度排查，覆盖代码质量、UI 交互、多页面协同、数据格式、应用逻辑五大维度，确保软件达到比赛级交付质量，无任何可见缺陷。

## What Changes
- **代码质量审计**：TypeScript 类型安全（any 残留、类型守卫、非空断言）、错误处理一致性（try-catch 覆盖、错误返回格式对称）、IPC 契约一致性（preload.ts vs electron.d.ts vs main.ts handler 三方匹配）、死代码与废弃逻辑清理
- **UI 交互审计**：六大视图视觉一致性（设计 token 使用、硬编码值零容忍）、响应式适配（2K 分辨率/小屏）、交互状态完整性（hover/focus/active/loading/empty/error）、无障碍性（键盘导航/对比度）、滚动行为（各面板可滚动性/滚动条样式）
- **多页面协同审计**：项目上下文绑定（项目切换时各 store 状态重置/刷新竞态）、跨视图数据流（角色→写作、世界书→写作、风格→写作/剧场）、路由守卫与未保存数据保护、状态同步（settings 变更→writing/theater 响应）
- **数据格式审计**：DB schema 完整性（migration vs INSERT/SELECT 列对齐）、数据链路一致性（DB → IPC → Store → UI 各层字段不丢失/类型不变异）、软删除一致性（所有 SELECT 含 WHERE is_deleted = 0）、JSON 序列化（Vue reactive proxy 深拷贝）
- **应用逻辑审计**：ContextWeaver 消息编织（四层裁决框架注入条件、世界书三级注入、token 截断逻辑）、AiPolisher L3 后处理（四档强度触发、三大策略、剧场豁免）、LLM 调用链路（OpenAI/Anthropic 对称性、SSE 解析、重试、超时、截断检测）、深度分析 Worker（进程退出/并发保护/类型守卫）、信号量并发控制
- **回归验证**：vue-tsc 零错误、vitest 全部通过、check-preload-sync 通过、repack 打包成功、CDP 运行时全流程遍历

## Impact
- Affected specs: `zero-issue-final-audit`、`audit-comprehensive-logic-consistency`、`audit-ui-design-quality-and-consistency`、`deepen-audit-nearby-and-residual-issues`、`audit-business-logic-and-frontend-ui`（均为前置审核，本次在其修复基础上做最终回归）
- Affected code: 全项目（electron-main/ + src/），不限定特定文件

## ADDED Requirements

### Requirement: 代码类型安全终审
系统 SHALL 确保 TypeScript 类型安全零缺陷，包括 any 类型残留最小化、类型守卫完备、非空断言安全、IPC 三方契约（preload.ts / electron.d.ts / main.ts handler）参数与返回值类型完全匹配。

#### Scenario: IPC 三方契约一致性
- **WHEN** 对比 preload.ts 暴露的 API 签名、electron.d.ts 声明类型、main.ts handler 实际实现
- **THEN** 三方参数类型与返回值类型完全匹配
- **AND** 无 any 类型用于关键参数（aiLevel/humanityLevel/StyleCard/ChatMessage 等）

#### Scenario: 类型守卫完备性
- **WHEN** distill-worker-entry.ts 处理 LLM 返回的 JSON
- **THEN** isCharacterResult/isWorldbookResult/isStyleResult 对 r[0] 做 null/typeof 检查
- **AND** isStyleResult 检查判别字段而非接受任意非空对象

### Requirement: UI 交互一致性终审
系统 SHALL 确保六大视图视觉一致性零缺陷，包括设计 token 全覆盖（无硬编码颜色/尺寸/字体）、交互状态完整（hover/focus/active/loading/empty/error）、滚动行为正确（各内容面板可垂直滚动）、响应式适配完整（2K 分辨率字体/间距/图标缩放）。

#### Scenario: 硬编码值零容忍
- **WHEN** 扫描所有 .vue 文件的 style 块
- **THEN** 无硬编码颜色值（#XXXXXX / rgb / rgba）
- **AND** 无硬编码字号（除 tokens.css 外）
- **AND** 无硬编码间距（除 tokens.css 外）

#### Scenario: 滚动行为正确
- **WHEN** 任何内容面板内容超出容器高度
- **THEN** 该面板可垂直滚动查看全部内容
- **AND** 不出现内容被裁剪且无法滚动的情况

### Requirement: 多页面协同一致性终审
系统 SHALL 确保项目上下文切换时所有 store 正确重置和刷新，跨视图数据流完整无断裂，状态同步及时。

#### Scenario: 项目切换竞态保护
- **WHEN** 用户快速切换项目
- **THEN** writing/character/worldbook/style/theater store 均取消在途请求
- **AND** 加载新项目数据时不出现旧项目数据残留

#### Scenario: 跨视图数据流
- **WHEN** 在角色工坊修改角色卡
- **THEN** 写作视图的上下文面板中角色信息同步更新
- **AND** 剧场视图的可用角色列表同步更新

### Requirement: 数据格式链路终审
系统 SHALL 确保 DB schema、IPC 传输、Store 状态、UI 显示四层之间的数据字段完整一致，无字段丢失或类型变异。

#### Scenario: 四层字段一致性
- **WHEN** 追踪任意一个字段（如 character.appearanceJson）从 DB 列到 UI 显示
- **THEN** 该字段在 DB schema、INSERT/SELECT、IPC 返回、Store state、UI 渲染各层都存在
- **AND** 类型在各层保持一致（如 DB TEXT → IPC string → Store string → UI string）

#### Scenario: 软删除一致性
- **WHEN** 查询 characters/worldbook/projects/chapters/style_cards 表
- **THEN** 所有 SELECT 语句包含 WHERE is_deleted = 0 过滤
- **AND** 所有 DELETE 操作使用 UPDATE SET is_deleted = 1

### Requirement: 应用逻辑正确性终审
系统 SHALL 确保 ContextWeaver 消息编织、AiPolisher L3 后处理、LLM 调用链路、深度分析 Worker、信号量并发控制五大核心逻辑正确无缺陷。

#### Scenario: ContextWeaver 裁决框架注入条件
- **WHEN** shouldInjectArbitrationFramework 检查注入条件
- **THEN** 正确检测 narrativeTemperature/technicalMode 非空非零
- **AND** 不对空对象产生误判（Object.keys(obj).length > 0）

#### Scenario: AiPolisher 剧场豁免
- **WHEN** AiPolisher 处理剧场模式生成的文本
- **THEN** 跳过 L3 后处理（不改写对话）
- **AND** 仅在 aiLevel 为 medium/heavy 时触发

#### Scenario: LLM 调用 OpenAI/Anthropic 对称性
- **WHEN** 对比 OpenAI 和 Anthropic API 调用路径
- **THEN** 两者都有重试、超时、截断检测、错误处理
- **AND** SSE 解析逻辑对称（data: 前缀、[DONE] 标记、空 chunk 处理）

## MODIFIED Requirements
无

## REMOVED Requirements
无
