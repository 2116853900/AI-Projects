# Tasks

- [x] Task 1: 采集项目结构与技术栈信息
  - 读取 `package.json` 获取依赖和 scripts
  - 读取 `tsconfig.json` / `tsconfig.app.json` / `tsconfig.electron.json` / `tsconfig.node.json`
  - 列出 `src/` 和 `electron-main/` 的完整目录树
  - 读取 `architecture-summary.json` 获取符号索引概览
  - 验证：技术栈、依赖、目录结构信息完整 ✅

- [x] Task 2: 采集架构分层与进程模型
  - 读取 `electron-main/main.ts` 获取主进程入口
  - 读取 `electron-main/preload.ts` 获取 preload 暴露的 API
  - 读取 `src/main.ts` 获取渲染进程入口
  - 识别 Worker 文件（distill-worker 等）
  - 验证：进程模型、IPC 架构、Worker 模型清晰 ✅

- [x] Task 3: 采集 9 大核心模块详情
  - 创作模块：`src/stores/creation.ts` + `electron-main/services/context-weaver/slider-instructions.ts`
  - 角色模块：`src/stores/character.ts` + `electron-main/types/character.ts`
  - 世界书模块：`src/stores/worldbook.ts` + `electron-main/types/worldbook.ts`
  - 风格模块：`src/stores/style.ts` + `electron-main/services/style/`
  - 剧场模块：`src/stores/theater.ts`
  - 蒸馏模块：`electron-main/services/distill/`
  - 深度分析模块：`electron-main/services/deep-analysis/`
  - ContextWeaver：`electron-main/services/ContextWeaver.ts`
  - Crash Recovery：`src/stores/writing.ts` 中的快照逻辑
  - 验证：每个模块的职责、数据流、关键函数清晰 ✅

- [x] Task 4: 采集 IPC 通道完整清单
  - 从 `architecture-summary.json` 的 `ipc` 字段提取所有 IPC 通道
  - 从 `electron-main/ipc/` 目录读取每个 handler 文件
  - 整理为表格：通道名 | 模块 | 参数 | 返回值 | 说明
  - 验证：80+ 个 IPC 通道全部覆盖（实测 90+ 个）✅

- [x] Task 5: 采集数据层完整细节
  - 读取 `electron-main/db/schema.sql` 或 migrations 目录
  - 列出所有表及其字段、约束、索引
  - 整理 14 个迁移脚本的变更内容
  - 记录软删除策略（is_deleted / deleted_at）
  - 验证：所有表 DDL、迁移历史、软删除策略完整 ✅

- [x] Task 6: 采集 UI 层完整细节
  - 读取 `src/views/` 下的所有视图组件
  - 读取 `src/components/` 下的所有组件
  - 读取 `src/stores/` 下的所有 Pinia stores
  - 读取 `src/router/` 路由配置
  - 读取 `src/styles/tokens.css` 设计系统
  - 整理组件树、props/state、路由、设计 token
  - 验证：组件树、路由、stores、设计系统完整 ✅

- [x] Task 7: 采集 L1/L2/L3 三层提示词系统
  - 读取 `electron-main/services/context-weaver/` 目录
  - 读取 L1 去AI指令（aiLevel 控制）
  - 读取 L2 人性化扰动（humanityLevel 控制，temperature/frequency_penalty/presence_penalty）
  - 读取 L3 AiPolisher 后处理
  - 读取 ContextWeaver.build() 的消息组装顺序
  - 验证：三层系统的触发条件、参数、工作原理清晰 ✅

- [x] Task 8: 整理 8 条核心链路数据流
  - 基于 `linkages.config.json` 的 8 条链路
  - 每条链路绘制完整数据流（从 UI 到 LLM 到 DB）
  - creation-continue / character-injection / worldbook-injection / style-injection / theater / distill / import-export / crash-recovery
  - 验证：8 条链路的数据流完整、符号引用准确 ✅

- [x] Task 9: 整理硬约束与开发规范
  - 读取 `c:\Users\heor\.trae-cn\memory\projects\-c-Users-heor-Documents-AI-SillyNovel\project_memory.md`
  - 分类整理 70+ 条硬约束（架构、IPC、DB、UI、LLM、错误处理等）
  - 验证：所有硬约束分类清晰、无遗漏（实测 104 条）✅

- [x] Task 10: 采集构建打包与运行信息
  - 读取 `package.json` 的 scripts（dev/build/repack/update-index 等）
  - 读取 `vite.config.ts` 构建配置
  - 读取 `electron-builder.yml` 或类似打包配置
  - 读取 `.github/workflows/` CI 配置
  - 验证：构建、打包、CI 流程完整 ✅

- [x] Task 11: 生成完整 Markdown 文档
  - 按第 1-12 章节顺序组织内容
  - 使用纯 Markdown 格式（标题、表格、代码块、列表）
  - 覆盖写入 `C:\Users\heor\Documents\AI\SillyNovel\UI\SillyNovel-项目知识转移.md`
  - 验证：文档包含 12 个一级章节、格式合规 ✅（实测 205,215 字节）

- [x] Task 12: 验证文档完整性与自包含性
  - 校验 12 个一级章节齐全 ✅
  - 校验 IPC 通道清单完整（80+ 个）✅（实测 90+）
  - 校验数据库表清单完整 ✅（14 业务表 + 1 元数据表）
  - 校验 8 条核心链路数据流完整 ✅
  - 校验硬约束 70+ 条完整 ✅（实测 104 条）
  - 校验文档为纯 Markdown，无寒暄内容 ✅
  - 验证：新智能体仅阅读此文档即可理解软件全部内容 ✅

# Task Dependencies
- Task 1-10 可并行执行（独立采集）
- Task 11 依赖 Task 1-10（需所有素材）
- Task 12 依赖 Task 11（需文档生成完成）
