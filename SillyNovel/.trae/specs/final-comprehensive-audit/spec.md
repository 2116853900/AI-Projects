# SillyNovel 最终综合审核 Spec

## Why

SillyNovel 的所有开发、UI 重构、后端实现、缓存命中率优化和三轮工作流回归测试均已完成。在正式交付前，需要以项目验收专家的身份进行一次最终综合审核，判断软件是否真正达到交付标准。审核必须基于实际源代码和权威文档，不得凭记忆或推测，每个问题必须给出具体文件路径和行号。

## What Changes

- **维度 1：功能完整性审核** — 从研发纲要提取全部功能点清单，逐条在源代码中验证实现、正确性、完整性
- **维度 2：UI 交互对应性审核** — 检查 UI 中每个交互元素是否正确连接后端功能，交互状态是否符合设计规范
- **维度 3：程序健壮性审核** — 发现运行时错误、数据丢失、性能下降、安全问题的潜在缺陷
- **维度 4：可优化方面审核** — 识别影响用户体验、代码可维护性、运行效率的改进点
- **汇总报告** — 将四个维度汇总为一份完整的审核报告，给出交付建议

## Impact

- Affected specs: 所有现有 specs（audit-and-fill-5-modules-gaps, bind-ui-functionality, fix-exe-and-deliver-full-features, fix-ui-polish-and-frontend-bug, optimize-cache-hit-rate 等）
- Affected code: 全项目源代码（electron-main/ + src/）
- Affected docs: 研发纲要、后端技术实施方案、UI设计规范、UI完成总结

**审核范围**：整个 SillyNovel 项目
**审核依据**（按优先级排序）：
1. `SillyNovel核心研发纲要（最终版）.md` — 最高权威
2. `后端技术实施方案.md` — 详细技术规格
3. `SillyNovel-UI设计规范文档.md` — 组件规范、设计令牌、交互状态
4. `ui完成总结与后端衔接文档.md` — 已实现 UI 与后端交互点
5. 已完成的项目源代码 — 实际交付物

## ADDED Requirements

### Requirement: 四维度独立审核

审核 SHALL 覆盖以下四个维度，每个维度输出一份分报告：

1. **功能完整性** — 研发纲要定义的所有功能点（全局功能、四个核心模块、去AI味引擎、交互打磨）是否在代码中完整实现
2. **UI 交互对应性** — UI 中每个交互元素（按钮、输入框、拖拽区域）是否正确连接后端功能，交互状态是否符合设计规范
3. **程序健壮性** — 错误处理、边界情况、内存资源、安全检查
4. **可优化方面** — 性能、用户体验、代码质量、日志监控

#### Scenario: 功能点验证

- **WHEN** 审核功能完整性
- **THEN** 从研发纲要提取全部功能点清单，逐条在源代码中验证：是否实现（找到对应组件/方法/IPC handler）、是否正确（代码逻辑与需求一致）、是否完整（无 stub、无死代码）

#### Scenario: UI 交互对应性验证

- **WHEN** 审核 UI 交互对应性
- **THEN** 从 UI 完成总结文档提取所有预留交互点，逐一检查源代码：按钮点击是否触发正确 action/IPC、输入框是否双向绑定、拖拽区域是否实现 drop 逻辑、右键菜单是否调用正确方法

#### Scenario: 健壮性问题发现

- **WHEN** 审核程序健壮性
- **THEN** 检查所有 IPC handler 是否包含 try-catch、边界情况（空状态/极限输入/并发冲突/异常数据）、内存资源（事件监听/文件句柄/AbortController）、安全（API Key 加密/渲染进程网络隔离/数据本地存储）

#### Scenario: 优化建议输出

- **WHEN** 审核可优化方面
- **THEN** 识别性能优化点、用户体验改进、代码质量问题、日志监控缺口，输出具体可执行的优化建议

### Requirement: 审核证据规范

每个审核发现 SHALL 包含：
- 具体文件路径（绝对路径或相对项目根的路径）
- 具体行号或行号范围
- 问题描述
- 严重程度（阻塞/严重/一般/建议）
- 修复建议（如适用）

**禁止**：凭记忆或推测的判断、无具体位置的空泛描述、不可执行的优化建议。

### Requirement: 最终审核报告格式

审核结果 SHALL 汇总为一份完整报告，格式如下：

```
# SillyNovel 最终综合审核报告

## 审核概要
- 审核日期：
- 审核范围：
- 总体结论：[通过 / 有条件通过 / 不通过]

## 一、功能完整性
（功能点验证表 + 缺失清单）

## 二、UI 交互对应性
（对应性检查表 + 不一致清单）

## 三、程序健壮性
（问题清单，按严重程度排序）

## 四、可优化方面
（优化建议清单，按优先级排序）

## 五、综合结论与交付建议
[明确是否可交付，列出必须修复的阻塞项和可延后修复的建议项]
```

#### Scenario: 阻塞问题处理

- **WHEN** 审核发现阻塞问题
- **THEN** 需先修复阻塞问题再重新审核，直到全部通过

## MODIFIED Requirements

### Requirement: 审核执行方式

审核 SHALL 通过读取实际源代码文件进行，不能凭记忆或推测。关键路径包括：
- `electron-main/main.ts` — IPC handler 注册
- `electron-main/services/*.ts` — 核心服务（ContextWeaver, LLMService, DatabaseService, ConfigStore, AiPolisher, Logger, Semaphore）
- `electron-main/db/migrations/*.sql` — 数据库结构
- `src/stores/*.ts` — Pinia store 状态管理
- `src/views/**/*.vue` — Vue 组件 UI 交互
- `src/components/*.vue` — 公共组件
- `src/router/index.ts` — 路由配置
- `src/styles/tokens.css` — 设计令牌

## REMOVED Requirements

无（本次为纯审核任务，不移除任何现有需求）
