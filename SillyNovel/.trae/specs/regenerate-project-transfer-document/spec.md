# 项目转移文档重新生成 Spec

## Why
现有 `SillyNovel-项目知识转移.md` 已严重过时——自上次生成后项目经历了 80+ 个 spec 工作流（创作模块、滑块档位、三层风格指纹、三层记忆世界书、深度分析、ContextWeaver 仲裁框架、L1/L2/L3 三层提示词系统、OMNIBUS v4 修复等），架构、数据层、IPC 通道、UI 组件均发生重大变化。新智能体若仅依靠旧文档将无法理解当前软件的全部内容，需要重新生成一份完整、准确、自包含的项目转移文档。

## What Changes
- 覆盖更新 `C:\Users\heor\Documents\AI\SillyNovel\UI\SillyNovel-项目知识转移.md`
- 整合 `architecture-summary.json` + `linkages.config.json` 的符号索引数据
- 整合 `project_memory.md` 中的全部硬约束（70+ 条）
- 覆盖所有最新功能模块（创作、角色、世界书、风格、剧场、蒸馏、深度分析、ContextWeaver、crash recovery）
- 覆盖最新的 IPC 通道清单（80+ 个）
- 覆盖最新的数据库 schema（含 14 个迁移脚本）
- 覆盖 L1/L2/L3 三层提示词系统的完整工作原理
- 覆盖 8 条核心链路的完整数据流

## Impact
- Affected specs: 无（纯文档输出任务）
- Affected code: 无（不修改任何源码）
- Affected resources: 仅覆盖更新 `UI/SillyNovel-项目知识转移.md`

## ADDED Requirements

### Requirement: 文档自包含性
系统 SHALL 生成一份自包含的 Markdown 文档，新智能体仅阅读此文档即可理解软件全部内容，无需额外沟通或查阅其他资料。

#### Scenario: 零额外沟通接手
- **WHEN** 新智能体接收到此文档
- **THEN** 能理解项目目标、技术栈、架构分层、进程模型
- **AND** 能理解每个模块的职责、数据流、IPC 通道
- **AND** 能理解数据库 schema、迁移历史、数据流
- **AND** 能理解 UI 组件树、路由、状态管理
- **AND** 能理解 L1/L2/L3 三层提示词系统
- **AND** 能理解所有硬约束和开发规范

### Requirement: 文档结构（12 个章节）
系统 SHALL 生成包含以下 12 个一级章节的文档：

1. **项目名称与定位** — SillyNovel 是什么、解决什么问题
2. **技术栈与开发环境** — Electron 31 / Vue 3 / TypeScript / better-sqlite3 / ts-morph 等
3. **项目结构总览** — 目录树 + 每个目录的职责
4. **架构分层与进程模型** — 主进程 / 渲染进程 / Worker / preload 的职责划分
5. **核心模块详解** — 9 大模块（创作、角色、世界书、风格、剧场、蒸馏、深度分析、ContextWeaver、crash recovery）
6. **IPC 通道完整清单** — 80+ 个 IPC 通道的名称、参数、返回值、所属模块
7. **数据层完整细节** — SQLite schema、14 个迁移脚本、表关系、软删除策略
8. **UI 层完整细节** — 组件树、路由、stores、设计系统（tokens.css）
9. **L1/L2/L3 三层提示词系统** — ContextWeaver 仲裁框架、L1 去AI指令、L2 人性化扰动、L3 AiPolisher 后处理
10. **8 条核心链路数据流** — creation-continue / character-injection / worldbook-injection / style-injection / theater / distill / import-export / crash-recovery
11. **硬约束与开发规范** — project_memory.md 的 70+ 条硬约束
12. **构建打包与运行** — npm scripts、repack、tsconfig references、CI workflow

### Requirement: 数据来源优先级
系统 SHALL 按以下优先级获取数据：
1. **实测优先**：直接读取源码文件获取最新信息
2. **符号索引**：使用 `architecture-summary.json` + `linkages.config.json` 作为快速查询入口
3. **记忆约束**：使用 `project_memory.md` 获取硬约束
4. **历史 spec**：仅作为变更历史参考，不作为当前状态依据

### Requirement: 代码引用规范
系统 SHALL 在文档中使用相对路径引用代码文件，格式为 `src/path/to/file.ts` 或 `electron-main/path/to/file.ts`，不使用绝对路径。

### Requirement: 文档格式合规
系统 SHALL 确保文档为纯 Markdown 文本：
- 使用 `#` `##` `###` 标题层级
- 使用代码块（标注语言）展示代码示例
- 使用表格展示 IPC 清单、数据库表、组件清单
- 使用列表展示约束、步骤
- 不含寒暄、解释、提示等非 Markdown 内容

## 设计决策

1. **覆盖更新**：直接覆盖旧文档，不保留历史版本（避免混淆）
2. **实测优先**：不依赖旧文档内容，全部从源码重新采集
3. **符号索引辅助**：使用 `architecture-summary.json` 快速定位符号，但最终内容从源码读取
4. **12 章节结构**：比旧文档的 10 章节多 2 章（L1/L2/L3 提示词系统 + 8 条核心链路），覆盖最新架构
5. **分段输出**：文档可能很长，支持分多次输出后拼接
