# Tasks

> 目标：产出 `c:\Users\heor\Documents\AI\SillyNovel\后端技术实施方案.md`，满足 spec.md 全部要求。

- [x] Task 1: 完整阅读并核对现有资产
  - [x] SubTask 1.1: 阅读 `UI/SillyNovel核心研发纲要（最终版）.md` 全文（数据结构、禁止行为、编织器、去 AI 味、SQL、IPC 速查表、分阶段计划）
  - [x] SubTask 1.2: 阅读 `UI/ui完成总结与后端衔接文档.md` 全文（页面/组件/路由/Store 建议/IPC 清单/设计令牌）
  - [x] SubTask 1.3: 抽查关键前端文件确认 props/emits 与静态占位情况：`src/App.vue` / `src/router/index.ts` / `src/views/WriterView.vue` / `src/views/CharacterWorkshop.vue` / `src/views/WorldbookView.vue` / `src/views/StyleLabView.vue` / `src/views/TheaterView.vue` / `src/views/SettingsView.vue` / 各 `src/components/S*.vue` / 各页面子组件
  - [x] SubTask 1.4: 抽查 `src/views/theater/`、`src/views/style-lab/`、`src/views/worldbook/`、`src/views/characters/`、`src/views/writer/` 至少 1 个代表组件，确认实际 props/emits 与衔接文档是否一致

- [x] Task 2: 编写方案 §1 现有 UI 代码理解总结
  - [x] SubTask 2.1: 列出 6 个路由 + 视图文件路径 + 核心交互元素
  - [x] SubTask 2.2: 列出跨页面复用组件（15 个）与各页面子组件的 props/emits 占位情况
  - [x] SubTask 2.3: 列出每个页面的待绑定交互点清单（含组件文件路径 + 建议 IPC 频道）
  - [x] SubTask 2.4: 确认 `App.vue` Grid 布局、AppTitlebar variant、AppStatusBar variant 与 items/progress 来源

- [x] Task 3: 编写方案 §2 技术栈与架构确认
  - [x] SubTask 3.1: 列出最终技术栈与版本（Electron ^31 / Vue 3.5 / Naive UI 2.40 / better-sqlite3 ^11 / electron-store ^10 / Pinia ^2.3 / milkdown / vite-plugin-electron / electron-builder ^24）
  - [x] SubTask 3.2: 明确主进程 / 渲染进程 / preload 职责边界
  - [x] SubTask 3.3: 描述完整数据流向 + 流式数据路径
  - [x] SubTask 3.4: 描述 CSP 与 contextIsolation 安全策略

- [x] Task 4: 编写方案 §3 数据结构与接口定义细化
  - [x] SubTask 4.1: §3.1 TypeScript 接口（覆盖研发纲要 §3 全部 18+ 接口，含字段默认值建议）
  - [x] SubTask 4.2: §3.2 数据库表结构 SQL（12 张表 + 全部索引，与研发纲要 §9.4 一致）
  - [x] SubTask 4.3: §3.3 IPC 通信协议完整表格（覆盖 api / settings / file / db / dialog / log / search / window / worldbook 等全部频道）
  - [x] SubTask 4.4: §3.4 Pinia Store 结构（8 个 Store 的 state/getters/actions 草稿，每个 action 描述逻辑流程）

- [x] Task 5: 编写方案 §4 核心模块实现方案
  - [x] SubTask 5.1: §4.1 阶段 0 Electron 集成增强（vite-plugin-electron 配置 / main.ts 结构 / logger 模块 / preload.ts API 暴露清单 / 数据库迁移与回滚）
  - [x] SubTask 5.2: §4.2 阶段 1 API 代理与编织引擎（callLLM 签名 / 错误映射表 / Semaphore 类 / ContextWeaver 纯函数 / 占位符替换 / 流式输出机制 / AiPolisher L3）
  - [x] SubTask 5.3: §4.3 阶段 2 角色工坊（蒸馏流程 / 世界书自动 upsert 规则 / 删除联动 / 导入导出）
  - [x] SubTask 5.4: §4.4 阶段 3 世界书房（triggers JSON 字段 / CRUD / 自动提取 Prompt / 编织器集成时机 / 注入可视化）
  - [x] SubTask 5.5: §4.5 阶段 4 写作与风格实验室（milkdown 集成 / 续写 / 仿写 / 分支生成 / 拖拽角色插入 / 去 AI 味 L1L2L3 集成 / L2 参数表）
  - [x] SubTask 5.6: §4.6 阶段 5 交互剧场（询问模式 / 推演模式 / 消息解析 / 插入正文 / 对话保存为示例 / 历史持久化）
  - [x] SubTask 5.7: §4.7 阶段 6–7 打磨与打包（微交互 / 错误报告导出 / electron-builder 配置 / better-sqlite3 原生模块编译 / 体积控制）

- [x] Task 6: 编写方案 §5 错误处理与日志策略
  - [x] SubTask 6.1: 全局异常捕获（主进程 + 渲染进程 + Vue errorHandler）
  - [x] SubTask 6.2: IPC handler 错误处理模板
  - [x] SubTask 6.3: 用户提示映射表（401 / 429 / 超时 / 网络错误 / JSON 解析失败 / 文件读写失败 / 数据库锁定 / 流式中断）
  - [x] SubTask 6.4: 日志导出 IPC 实现要点

- [x] Task 7: 编写方案 §6 开发顺序与依赖关系
  - [x] SubTask 7.1: 阶段依赖图（0 → 1 → 2/3 并行 → 4/5 → 6 → 7）
  - [x] SubTask 7.2: 每阶段前置条件清单（依赖模块 / UI 组件 / 数据库表）

- [x] Task 8: 编写方案 §7 潜在风险与应对
  - [x] SubTask 8.1: 至少 5 个技术难点 + 应对方案（流式断连 / 世界书匹配性能 / API 限流 / better-sqlite3 编译 / 超长文稿编辑器性能 / API Key 安全）— 实际产出 8 个风险 R1-R8

- [x] Task 9: 一致性自审
  - [x] SubTask 9.1: 核对所有命名（IPC 频道 / 函数名 / Store 名 / 表名 / 字段名）与研发纲要、UI 衔接文档完全一致
  - [x] SubTask 9.2: 核对方案无任何要求修改 UI 视觉层的描述（与研发纲要 §4.2 一致）
  - [x] SubTask 9.3: 核对方案不写具体实现代码，仅含签名 / 表格 / 步骤
  - [x] SubTask 9.4: 核对覆盖 spec.md 全部 Requirement（§1–§7 + 输出格式 + UI 红线）

- [x] Task 10: 写入文件并交付
  - [x] SubTask 10.1: 将完整方案写入 `c:\Users\heor\Documents\AI\SillyNovel\后端技术实施方案.md`（实际 2204 行）

# Task Dependencies

- Task 1 须先完成（资产阅读与核对）
- Task 2–Task 8 顺序执行（方案的章节顺序）
- Task 9 须在 Task 2–Task 8 全部完成后执行
- Task 10 须在 Task 9 通过后执行
