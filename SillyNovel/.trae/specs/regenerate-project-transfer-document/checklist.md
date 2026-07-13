# Checklist

## 数据采集完整性
- [x] 项目结构与技术栈信息完整（package.json / tsconfig / 目录树）
- [x] 架构分层与进程模型清晰（主进程 / 渲染进程 / Worker / preload）
- [x] 9 大核心模块详情完整（创作 / 角色 / 世界书 / 风格 / 剧场 / 蒸馏 / 深度分析 / ContextWeaver / crash recovery）
- [x] IPC 通道完整清单（80+ 个，含通道名 / 模块 / 参数 / 返回值）— 实测 90+ 个
- [x] 数据层完整细节（所有表 DDL / 14 个迁移脚本 / 软删除策略）— 实测 15 个 CREATE TABLE（14 业务 + 1 元数据）
- [x] UI 层完整细节（组件树 / 路由 / stores / 设计系统 tokens.css）
- [x] L1/L2/L3 三层提示词系统完整（触发条件 / 参数 / 工作原理）
- [x] 8 条核心链路数据流完整（creation-continue / character-injection / worldbook-injection / style-injection / theater / distill / import-export / crash-recovery）
- [x] 硬约束 70+ 条完整（分类整理自 project_memory.md）— 实测 104 条
- [x] 构建打包与运行信息完整（scripts / vite.config / electron-builder / CI）

## 文档结构验证
- [x] 包含 12 个一级章节
- [x] 章节顺序：项目名称 → 技术栈 → 项目结构 → 架构分层 → 核心模块 → IPC 清单 → 数据层 → UI 层 → L1/L2/L3 → 核心链路 → 硬约束 → 构建打包
- [x] 每个章节有 2-4 级子标题
- [x] 使用表格展示 IPC 清单、数据库表、组件清单
- [x] 使用代码块展示关键代码示例（标注语言）

## 文档格式合规
- [x] 纯 Markdown 文本，无寒暄/解释/提示
- [x] 代码引用使用相对路径（src/... 或 electron-main/...）
- [x] 标题层级正确（# ## ### ####）
- [x] 表格格式正确（| 列1 | 列2 |）
- [x] 代码块标注语言（```typescript / ```sql / ```bash）

## 自包含性验证
- [x] 新智能体仅阅读此文档即可理解项目目标
- [x] 新智能体仅阅读此文档即可理解技术栈
- [x] 新智能体仅阅读此文档即可理解架构分层
- [x] 新智能体仅阅读此文档即可理解每个模块的职责
- [x] 新智能体仅阅读此文档即可理解 IPC 通道
- [x] 新智能体仅阅读此文档即可理解数据库 schema
- [x] 新智能体仅阅读此文档即可理解 UI 组件树
- [x] 新智能体仅阅读此文档即可理解 L1/L2/L3 提示词系统
- [x] 新智能体仅阅读此文档即可理解 8 条核心链路
- [x] 新智能体仅阅读此文档即可理解所有硬约束
- [x] 新智能体仅阅读此文档即可理解构建打包流程

## 文件输出验证
- [x] 文件已写入 `C:\Users\heor\Documents\AI\SillyNovel\UI\SillyNovel-项目知识转移.md`
- [x] 文件大小合理（实测 205,215 字节 ≈ 200KB，覆盖全部内容）
- [x] 文件编码为 UTF-8
