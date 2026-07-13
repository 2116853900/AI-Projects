# Checklist

> 验证 `c:\Users\heor\Documents\AI\SillyNovel\后端技术实施方案.md` 是否满足 spec.md 全部要求。

## 内容完整性

- [x] §1 现有 UI 代码理解总结：6 个路由 + 视图文件路径 + 核心交互元素均已列出
- [x] §1 跨页面复用组件（15 个）与页面子组件的 props/emits 占位情况均已列出
- [x] §1 每个页面的待绑定交互点清单均注明所在组件文件路径 + 建议 IPC 频道
- [x] §1 App.vue Grid 布局 / AppTitlebar variant / AppStatusBar variant 与 items/progress 来源已确认

- [x] §2 最终技术栈与版本号完整列出
- [x] §2 主进程 / 渲染进程 / preload 职责边界清晰，无重叠
- [x] §2 完整数据流向 + 流式数据路径已描述
- [x] §2 CSP 与 contextIsolation 安全策略已描述

- [x] §3.1 TypeScript 接口覆盖研发纲要 §3 全部 18+ 接口（Project / Volume / Chapter / CharacterCard / CharacterFieldGroup / Dialogue / CharacterRelation / WorldbookEntry / InjectStat / WorldbookGroup / SceneContext / ContextWeaverInput / ContextWeaverOutput / ChatMessage / StyleRole / StyleConfig / GenerationResult / GenerationBranch / AiTask）
- [x] §3.1 每个字段标注类型、可选标记、默认值建议
- [x] §3.2 数据库 12 张表 + 全部索引完整 SQL，与研发纲要 §9.4 一致
- [x] §3.3 IPC 频道表格覆盖全部所需频道（api / settings / file / db / dialog / log / search / window / worldbook / chapter / character / project / style / theater / ai）
- [x] §3.3 表格列含：频道名 / 模式 / 方向 / 请求参数类型 / 响应类型 / 用途
- [x] §3.4 Pinia 8 个 Store 的 state/getters/actions 草稿均完整
- [x] §3.4 每个 action 描述逻辑流程（IPC 调用 → 联动 → 状态更新）

## 核心模块方案

- [x] §4.1 阶段 0：vite-plugin-electron 配置 / main.ts 结构 / logger 签名 / preload API 清单 / 数据库迁移与回滚 均已描述
- [x] §4.2 阶段 1：callLLM 完整签名 + 默认端点 / 模型 / 超时 / 错误映射表 / Semaphore 类 / ContextWeaver 纯函数 / 占位符替换正则 / 世界书触发匹配算法 / 流式输出机制 / AiPolisher L3 均已描述
- [x] §4.3 阶段 2：蒸馏流程步骤 / 蒸馏 Prompt 引用 / 世界书 upsert 规则（4 类条目 + upsert 逻辑）/ 删除联动 / 导入导出 均已描述
- [x] §4.4 阶段 3：triggers JSON 字段 / CRUD / 自动提取 Prompt 输出格式 / 编织器集成时机 / 注入可视化（高亮 2 秒）均已描述
- [x] §4.5 阶段 4：milkdown 集成 / 续写流程 / 仿写流程 / 分支生成 Prompt 与切分 / 拖拽角色插入 / 去 AI 味 L1L2L3 集成 / L2 参数随机化范围表 均已描述
- [x] §4.6 阶段 5：询问模式 / 推演模式 Prompt 格式 / 消息解析规则 / 插入正文 Markdown 转换 / 对话保存为示例（不自动覆盖）/ 历史持久化（实时存 + 加载 50 条）均已描述
- [x] §4.7 阶段 6–7：微交互 / 错误报告导出（ZIP + 脱敏）/ electron-builder 配置 / better-sqlite3 原生模块编译 / 体积控制目标 均已描述

## 错误处理与依赖

- [x] §5 全局异常捕获（主进程 uncaughtException / unhandledRejection + 渲染进程 window.onerror + Vue errorHandler + IPC 上报）已描述
- [x] §5 IPC handler try-catch 模板与统一返回格式 `{ success: false, error: '中文提示' }` 已描述
- [x] §5 用户提示映射表覆盖 401 / 429 / 超时 / 网络错误 / JSON 解析失败 / 文件读写失败 / 数据库锁定 / 流式中断
- [x] §5 日志导出 IPC `log:export` 实现要点已描述

- [x] §6 阶段依赖图（0 → 1 → 2/3 并行 → 4/5 → 6 → 7）已绘制或列表
- [x] §6 每阶段前置条件清单（依赖模块 / UI 组件 / 数据库表）已列出

- [x] §7 至少 5 个技术难点 + 应对方案（实际 8 个：R1 流式断连 / R2 世界书匹配性能 / R3 API 限流 / R4 better-sqlite3 编译 / R5 超长文稿编辑器性能 / R6 API Key 安全 / R7 milkdown 集成 / R8 跨平台路径与权限）

## 输出格式与红线

- [x] 文档标题为 `# SillyNovel 后端技术实施方案`
- [x] 中文撰写，信息密度高，技术决策均有原因说明
- [x] 函数签名用 TypeScript 语法
- [x] IPC 协议用表格
- [x] 复杂流程用步骤列表
- [x] 不写具体实现代码（仅签名 / 表格 / 步骤）
- [x] 引用的文件路径、组件名、变量名与实际项目匹配
- [x] 命名与研发纲要 / UI 衔接文档完全一致，无同名异义或异名同义（§8.2 显式记录命名冲突解决：`keywords` 而非 `triggers`、`p0/p1/p2` 而非数字、`ai:stream-chunk` 而非 `api:stream-data`）
- [x] 无任何要求修改 UI 视觉层的描述（不修改 `<template>` / `<style scoped>` / tokens.css / 路由路径 / App.vue Grid）
- [x] 若方案要求新增 DOM 节点（如 Teleport 弹窗），已显式标注"需用户确认"（§9.3 列出 6 个开放问题供用户决策）
- [x] 文件已写入 `c:\Users\heor\Documents\AI\SillyNovel\后端技术实施方案.md`（实际 2204 行，章节 §1-§9 完整）
