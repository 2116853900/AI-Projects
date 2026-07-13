# SillyNovel 项目知识转移文档

> 本文档为 SillyNovel 项目的完整知识转移文档，新智能体仅阅读此文档即可理解软件全部内容。
> 
> - 生成日期：2026-07-13
> - 文档版本：v2.0（基于 80+ spec 工作流后的最新架构）
> - 数据来源：项目源码实测 + architecture-summary.json + project_memory.md

---

# 1. 项目名称与定位

## 1.1 项目名称

**SillyNovel**（中文：疯癫小说 / 趣味小说）

一句话描述：**AI 驱动的小说创作桌面应用**（来源于 `package.json` 中的 `description` 字段）。

## 1.2 软件定位

SillyNovel 是一款面向中文长篇小说创作者的**本地优先（local-first）AI 辅助创作桌面软件**。它将大语言模型（LLM）能力与专业写作工作流深度耦合，以 SQLite 作为本地持久化层、以 Electron 作为跨平台桌面外壳，让作者在不离开创作环境的前提下完成"角色塑造—世界观构建—风格提炼—章节撰写—剧场演绎—深度蒸馏"的完整闭环。

与纯云端 AI 写作工具不同，SillyNovel 强调：

- **数据本地化**：项目、章节、角色卡、世界书、风格指纹全部存储在本地 SQLite 数据库，可导出为 `.zip` 包离线迁移
- **可控上下文织造**：通过 `ContextWeaver`（上下文织造器）将角色卡、世界书条目、风格指纹、场景上下文按优先级注入 LLM，避免"AI 自由发挥"导致的设定漂移
- **桌面级体验**：原生窗口、自定义标题栏、全局快捷键、崩溃恢复快照，提供近 IDE 的写作体验

## 1.3 目标用户

| 用户画像 | 核心诉求 |
|---------|---------|
| 中文长篇网络小说作者 | 需要管理大量角色、世界观设定，并希望 AI 在保持设定一致性前提下续写 |
| 严肃文学/类型小说创作者 | 希望提炼并复用个人写作风格（句式节奏、叙事距离、留白技巧） |
| AI 小说玩家 / SillyTavern 用户迁移者 | 习惯角色卡 + 世界书范式，希望获得更强的创作工作流与本地化体验 |
| 多项目并行创作者 | 需要在多个小说项目间切换，且每个项目有独立的角色库、世界书、风格库 |

## 1.4 解决的核心问题

1. **设定遗忘**：长篇创作中 AI 容易遗忘早期设定，SillyNovel 通过世界书优先级（p0/p1/p2）+ 关键词触发注入机制解决
2. **角色扁平化**：通过深度蒸馏（Distill）从样本文本反向提取角色卡多维字段（核心人设、隐藏人设、真实人设、思维片段、反应模式、对话样例）
3. **风格漂移**：通过风格指纹（StyleFingerprint）+ 结构化风格（StructuralStyle）+ 作者指纹（AuthorFingerprint）三层风格建模，约束 AI 输出贴合作者个人风格
4. **上下文超长**：通过 `gpt-tokenizer` 精确估算 token，并通过 `ContextWeaver` 智能裁剪历史与条目
5. **多模型适配**：兼容云端模型（OpenAI / Anthropic 协议）与本地模型（自定义 endpoint），支持动态超时与并发信号量

## 1.5 核心价值主张

> **让 AI 成为忠于你设定的合作者，而非自由发挥的代笔人。**

SillyNovel 的差异化竞争力体现在三层：

- **L1 风格层**：从样本文本中蒸馏出可量化的风格指纹，约束 AI 的句式、节奏、修辞
- **L2 角色与世界层**：通过结构化角色卡 + 三级优先级世界书，确保设定一致性
- **L3 创作控制层**：通过"创作模块"的滑块档位化（sliderTiers）+ 临时指令 + 剧场控制，让作者对 AI 输出进行细粒度调控

## 1.6 当前版本与状态

- 版本号：`0.1.0`（见 `package.json`）
- 应用 ID：`com.sillynovel.app`
- 打包目标：Windows portable（`SillyNovel-Portable-${version}.exe`），架构 x64
- 入口：`dist-electron/main.js`（主进程），`dist/index.html`（渲染进程）

# 2. 技术栈与开发环境

## 2.1 技术栈总览

SillyNovel 采用 **Electron + Vue 3 + TypeScript** 的主流桌面应用技术栈，结合 Vite 进行构建，SQLite 作为本地数据库，Milkdown 作为富文本编辑器内核。

### 2.1.1 运行时依赖（dependencies）

| 技术 | 版本 | 用途 |
|------|------|------|
| `vue` | ^3.5.13 | 渲染进程 UI 框架，采用组合式 API |
| `vue-router` | ^4.5.0 | 前端路由，管理写作/角色/世界书/风格/剧场/创作/设置等视图切换 |
| `pinia` | ^3.0.4 | 状态管理，承载 character/worldbook/style/writing/creation/theater/settings/projectContext 共 8 个 store |
| `naive-ui` | ^2.40.1 | Vue 3 组件库，提供消息提示、对话框、滑块、输入等基础组件 |
| `better-sqlite3` | ^12.11.1 | 同步 SQLite 绑定，主进程持久化层核心，性能优于异步驱动 |
| `electron-store` | ^10.1.0 | 主进程配置持久化（API Key、库路径、窗口尺寸等） |
| `@milkdown/core` | ^7.21.2 | 富文本编辑器内核，用于写作编辑器表面 |
| `@milkdown/preset-commonmark` | ^7.21.2 | Milkdown 的 CommonMark 预设 |
| `@milkdown/theme-nord` | ^7.21.2 | Milkdown 的 Nord 主题 |
| `gpt-tokenizer` | ^2.9.0 | 本地 token 估算，用于 ContextWeaver 裁剪上下文 |
| `jszip` | ^3.10.1 | 项目导入/导出打包，错误报告 zip 生成 |

### 2.1.2 开发依赖（devDependencies）

| 技术 | 版本 | 用途 |
|------|------|------|
| `electron` | ^31.7.7 | 桌面应用外壳，提供主进程/渲染进程/IPC 能力 |
| `electron-builder` | ^26.15.3 | 打包工具，输出 Windows portable 可执行文件 |
| `typescript` | ~5.7.2 | 类型系统，全量 strict 模式 |
| `vue-tsc` | ^2.2.0 | Vue SFC 类型检查，集成于 `npm run build` |
| `vite` | ^6.0.5 | 构建工具与开发服务器 |
| `@vitejs/plugin-vue` | ^5.2.1 | Vite 的 Vue SFC 支持 |
| `vite-plugin-electron` | ^1.1.0 | Vite 的 Electron 主进程/preload 集成 |
| `vite-plugin-electron-renderer` | ^1.0.0 | Vite 的 Electron 渲染进程集成 |
| `vitest` | ^4.1.10 | 单元测试框架，覆盖 transform/ContextWeaver/LLMService 等 |
| `ts-morph` | ^28.0.0 | TypeScript 编译器 API，用于 `generate-arch-summary.ts` 自动生成架构索引 |
| `sharp` | ^0.35.3 | 图像处理，用于生成多尺寸应用图标 |
| `to-ico` | ^1.1.5 | ICO 格式转换，生成 Windows 应用图标 |
| `@types/node` | ^26.1.0 | Node.js 类型定义 |
| `@types/better-sqlite3` | ^7.6.13 | better-sqlite3 类型定义 |

## 2.2 TypeScript 配置

项目采用 **项目引用（project references）** 模式，根 `tsconfig.json` 仅作引用入口，实际配置分散在三个子配置中：

| 配置文件 | 作用域 | target | module | 关键特性 |
|---------|--------|--------|--------|---------|
| `tsconfig.json` | 根引用入口 | — | — | 仅 `references` 指向三个子配置 |
| `tsconfig.app.json` | 渲染进程 `src/**` | ES2020 | ESNext | DOM lib、`@/*` 路径别名、strict、isolatedModules |
| `tsconfig.node.json` | `vite.config.ts` | ES2022 | ESNext | 仅 Vite 配置文件类型检查 |
| `tsconfig.electron.json` | 主进程 `electron-main/**` + 共享 `src/shared/**` + `src/data/sliderTiers.ts` + `src/utils/sliderTiers.ts` | ES2022 | ESNext | composite、esModuleInterop、resolveJsonModule、`@/*` 别名 |

### 2.2.1 关键编译选项（统一）

```json
{
  "strict": true,
  "noUnusedLocals": true,
  "noUnusedParameters": true,
  "noFallthroughCasesInSwitch": true,
  "moduleResolution": "bundler",
  "allowImportingTsExtensions": true,
  "isolatedModules": true,
  "moduleDetection": "force",
  "skipLibCheck": true
}
```

### 2.2.2 路径别名

```json
{
  "baseUrl": ".",
  "paths": {
    "@/*": ["src/*"]
  }
}
```

> 该别名在 `tsconfig.app.json` 与 `tsconfig.electron.json` 中均存在，确保主进程与渲染进程可共享 `src/shared/`、`src/data/sliderTiers.ts` 等模块。

## 2.3 Node.js 与包管理器

| 项目 | 要求 |
|------|------|
| Node.js 版本 | **20.x**（依据 `.github/workflows/update-indexes.yml` 中 `node-version: "20"`） |
| 包管理器 | **npm**（项目根目录存在 `package-lock.json`，无 `pnpm-lock.yaml` 或 `yarn.lock`） |
| 安装命令 | `npm ci`（CI）/ `npm install`（本地） |

## 2.4 electron-builder 配置

打包配置内嵌于 `package.json` 的 `build` 字段（无独立 `electron-builder.yml`）：

```json
{
  "appId": "com.sillynovel.app",
  "productName": "SillyNovel",
  "directories": {
    "output": "release2",
    "buildResources": "build-resources"
  },
  "files": [
    "dist/**/*",
    "dist-electron/**/*",
    "package.json"
  ],
  "asar": false,
  "asarUnpack": [
    "**/*.node",
    "node_modules/better-sqlite3/**/*"
  ],
  "win": {
    "icon": "build-resources/icon.ico",
    "target": [
      { "target": "portable", "arch": ["x64"] }
    ]
  },
  "portable": {
    "artifactName": "SillyNovel-Portable-${version}.exe"
  }
}
```

> 关键决策：`asar: false` + `asarUnpack` 将 `better-sqlite3` 的原生 `.node` 文件解包，避免 native 模块加载失败。

## 2.5 npm scripts 速览

| 命令 | 作用 |
|------|------|
| `npm run dev` | 启动 Vite 开发服务器 |
| `npm test` | 运行 vitest 单元测试 |
| `npm run test:e2e` | 运行导入/导出端到端测试 |
| `npm run build` | 检查 preload 同步 + vue-tsc 类型检查 + Vite 构建 |
| `npm run build:icons` | 生成多尺寸应用图标 |
| `npm run pack` | 构建图标 + 构建产物 + electron-builder 打包 Windows |
| `npm run pack:dir` | 同上但仅解包目录，不生成 portable exe |
| `npm run repack` | 重新打包原生模块（`repack.mjs`） |
| `npm run update-index` | 通过 `ts-morph` 重新生成 `architecture-summary.json` |

## 2.6 .npmrc

项目根目录**不存在** `.npmrc` 文件，使用 npm 默认配置。

# 3. 项目结构总览

## 3.1 顶层目录树

```
SillyNovel/
┣ .github/                      # GitHub Actions 工作流
┃ ┗ workflows/
┃   ┗ update-indexes.yml         # 自动更新 architecture-summary.json
┣ .trae/                         # Trae IDE 规范与审计脚本
┃ ┣ audit/                       # CDP 审计、store 检查、API 表面检查等脚本
┃ ┗ specs/                       # 各类功能规范与任务清单
┣ UI/                            # 原始 UI 设计稿（HTML/PNG/规范文档）
┣ build-resources/               # 打包资源（icon.ico/icon.png）
┣ dist/                          # Vite 构建产物（渲染进程）
┣ dist-electron/                 # 主进程构建产物 + preload + workers + migrations
┣ docs/                          # 文档
┣ electron-main/                 # Electron 主进程源码（核心业务逻辑）
┣ public/                        # Vite 公共静态资源
┣ release/                       # 旧打包输出目录
┣ release2/                      # 当前打包输出目录（electron-builder output）
┣ screenshots/                   # 应用截图
┣ scripts/                       # 构建/审计/验证脚本
┣ src/                           # Vue 3 渲染进程源码
┣ architecture-summary.json      # ts-morph 自动生成的架构索引
┣ index.html                     # Vite 入口 HTML
┣ package.json                   # 依赖与脚本
┣ package-lock.json              # npm 锁文件
┣ repack.mjs                     # 原生模块重打包脚本
┣ build-icons.mjs                # 图标生成脚本
┣ tsconfig.json                  # TS 配置入口（references）
┣ tsconfig.app.json              # 渲染进程 TS 配置
┣ tsconfig.electron.json         # 主进程 TS 配置
┗ tsconfig.node.json             # Vite 配置文件 TS 配置
```

## 3.2 `electron-main/` 主进程目录树

```
electron-main/                   # 主进程根目录
┣ config/
┃ ┗ constants.ts                  # 全局常量（API 默认配置、蒸馏超时、token 上限等）
┣ db/
┃ ┣ migrations/                   # SQL 迁移脚本（001-016）
┃ ┃ ┣ 001_init.sql                # 初始化表结构
┃ ┃ ┣ 002_remove_role_check.sql
┃ ┃ ┣ 003_add_create_to_ai_tasks_type.sql
┃ ┃ ┣ 003_remove_role_check_retry.sql
┃ ┃ ┣ 004_add_formOfAddress_field.sql
┃ ┃ ┣ 005_add_deep_style_fields.sql
┃ ┃ ┣ 006_add_deep_asset_fields.sql
┃ ┃ ┣ 007_add_active_style_id.sql
┃ ┃ ┣ 008_add_structural_and_author_fingerprints.sql
┃ ┃ ┣ 009_worldbook_three_tier.sql
┃ ┃ ┣ 010_add_conflict_tags.sql
┃ ┃ ┣ 011_add_narrative_constraint_fingerprint.sql
┃ ┃ ┣ 012_add_creation_draft.sql
┃ ┃ ┣ 013_add_presets_table.sql
┃ ┃ ┣ 014_add_is_deleted_to_character_sub_tables.sql
┃ ┃ ┣ 015_fix_worldbook_relations_deleted_at_type.sql
┃ ┃ ┗ 016_add_missing_indexes.sql
┃ ┗ MigrationService.ts           # 迁移执行器，按版本号顺序执行 SQL
┣ ipc/                           # IPC 通道处理器（按业务域拆分）
┃ ┣ ai.ts                        # AI 调用、流式、取消、上下文织造
┃ ┣ chapter.ts                   # 章节加载、关闭、搜索
┃ ┣ character.ts                 # 角色卡 CRUD、蒸馏
┃ ┣ creation.ts                  # 创作草稿存取
┃ ┣ db.ts                        # 通用数据库查询、角色/世界书/章节/项目 CRUD
┃ ┣ dialog-window.ts             # 文件对话框、窗口最小化/最大化/关闭
┃ ┣ distill-deep.ts              # 深度蒸馏（角色/世界书/风格/预设）
┃ ┣ helpers.ts                   # safeSend、diskFullError、ensureDefaultProject
┃ ┣ log-trash.ts                 # 日志写入、回收站列表/恢复、错误报告导出
┃ ┣ project.ts                   # 项目切换/创建/打开/删除/导入/导出
┃ ┣ settings.ts                  # 配置 get/set
┃ ┣ shortcut.ts                  # 全局快捷键注册/注销
┃ ┣ style.ts                     # 风格卡/预设/风格分析/风格采用
┃ ┣ theater.ts                   # 交互剧场消息、对话样例保存、插入编辑器
┃ ┣ types.ts                     # IpcContext 类型定义
┃ ┗ worldbook.ts                 # 世界书条目/关系/从文本提取/导出
┣ prompts/                       # LLM 提示词模板
┃ ┣ deep-character-extract.ts    # 深度角色提取 prompt
┃ ┣ deep-preset-extract.ts       # 深度预设提取 prompt
┃ ┣ deep-style-extract.ts        # 深度风格提取 prompt
┃ ┗ deep-worldbuilding-extract.ts # 深度世界观提取 prompt
┣ services/                      # 业务服务层
┃ ┣ context-weaver/              # 上下文织造器子模块
┃ ┃ ┣ arbitration.ts             # 冲突仲裁框架
┃ ┃ ┣ slider-instructions.ts     # 滑块档位化指令构建
┃ ┃ ┣ system-builders.ts         # L1/L2/L3 系统消息构建
┃ ┃ ┣ user-message.ts            # 用户消息构建与占位符替换
┃ ┃ ┗ utils.ts                   # 字段查找、排序、token 估算、触发判断
┃ ┣ transform/                   # 数据库行 ↔ 业务对象转换
┃ ┃ ┣ characterFieldTransform.ts
┃ ┃ ┣ characterTransform.ts
┃ ┃ ┣ messageTransform.ts
┃ ┃ ┣ styleTransform.ts
┃ ┃ ┣ utils.ts
┃ ┃ ┗ worldbookTransform.ts
┃ ┣ AiPolisher.ts                # AI 润色服务
┃ ┣ ConfigStore.ts               # electron-store 封装，含 API Key 加密迁移
┃ ┣ ContextWeaver.ts             # 上下文织造器入口
┃ ┣ DatabaseService.ts           # better-sqlite3 封装，单例
┃ ┣ EvaluateService.ts           # 蒸馏结果评估（完整度、深度、相似度）
┃ ┣ LLMService.ts                # LLM 调用核心，支持流式/并发/重试
┃ ┣ Logger.ts                    # 文件日志
┃ ┣ Semaphore.ts                 # 并发信号量
┃ ┣ StyleAnalyzer.ts             # 风格分析器
┃ ┗ jsonUtils.ts                 # LLM 返回 JSON 提取
┣ types/                         # 类型定义（与渲染进程共享）
┃ ┣ ai.ts                        # ChatMessage/Dialogue/AiTask
┃ ┣ api.ts                       # ApiConfig/AppConfig/LogEntry
┃ ┣ character.ts                 # CharacterCard/Role/Secret/SceneSlice
┃ ┣ common.ts                    # ChapterRow/ProjectRow/ChatMessageRow
┃ ┣ creation.ts                  # ContextWeaverInput/Output/CreationDraft
┃ ┣ distill.ts                   # DistillMode/Result/PresetCard
┃ ┣ guards.ts                    # 类型守卫
┃ ┣ index.ts                     # 统一导出
┃ ┣ style.ts                     # StyleFingerprint/StructuralStyle/StyleRole
┃ ┗ worldbook.ts                 # WorldbookEntry/Relation/SceneContext
┣ utils/                         # 工具函数
┃ ┣ dynamicTimeout.ts            # 动态超时计算（基于文本长度与模型类型）
┃ ┣ errorMapping.ts              # 错误信息中文化、SQLite 错误映射
┃ ┗ humanityLevel.ts             # 人性化等级 off/light/medium/heavy → 数值
┣ workers/                       # Worker 线程
┃ ┣ DistillWorker.ts             # 蒸馏 Worker 管理器
┃ ┗ distill-worker-entry.ts      # Worker 入口，含分段/解析/去重/完整度检查
┣ ipc-utils.ts                   # withErrorHandler IPC 包装器
┣ main.ts                        # 主进程入口，初始化窗口/数据库/IPC
┣ preload.cjs                    # CommonJS preload 兼容文件
┗ preload.ts                     # preload 源码，暴露 SillyAPI 到 window
```

## 3.3 `src/` 渲染进程目录树

```
src/                             # 渲染进程根目录
┣ __tests__/                     # 单元测试
┃ ┣ AiPolisher.test.ts
┃ ┣ ContextWeaver.test.ts
┃ ┣ LLMService.test.ts
┃ ┣ Semaphore.test.ts
┃ ┣ characterCardToRow.test.ts
┃ ┣ normalizeChar.test.ts
┃ ┣ parseCharacterJson.test.ts
┃ ┗ styleChecker.test.ts
┣ components/                    # 全局组件
┃ ┣ AppRail.vue                  # 应用左侧导航栏
┃ ┗ AppStatusBar.vue             # 底部状态栏
┣ data/
┃ ┗ sliderTiers.ts               # 滑块档位数据（label/userDescription/llmHint）
┣ directives/
┃ ┗ autoResize.ts                # textarea 自适应高度指令
┣ providers/
┃ ┗ NaiveProvider.vue            # Naive UI 消息/对话框 Provider 封装
┣ router/
┃ ┗ index.ts                     # Vue Router 配置
┣ services/
┃ ┗ styleChecker.ts              # 风格检查器（句式/对白/修辞检测）
┣ shared/
┃ ┗ sampleText.ts                # 样本文本转消息序列
┣ stores/                        # Pinia 状态管理
┃ ┣ character.ts                 # 角色库 store
┃ ┣ creation.ts                  # 创作模块 store（writing/continue/rewrite）
┃ ┣ projectContext.ts            # 当前项目上下文 store
┃ ┣ settings.ts                  # 设置 store
┃ ┣ style.ts                     # 风格库 store
┃ ┣ theater.ts                   # 交互剧场 store
┃ ┣ worldbook.ts                 # 世界书 store
┃ ┗ writing.ts                   # 写作编辑器 store（含崩溃恢复快照）
┣ styles/
┃ ┣ tokens.css                   # 设计令牌（颜色/间距/字号）
┃ ┗ ui-components.css            # 通用 UI 组件样式
┣ types/
┃ ┗ electron.d.ts                # window.silly 类型声明
┣ utils/
┃ ┣ errorReport.ts               # 错误上报（调用 naive-ui message）
┃ ┣ raceGuard.ts                 # 竞态守卫（acquire/isValid）
┃ ┣ reactive.ts                  # toPlain 深度解包响应式
┃ ┣ sliderTiers.ts               # snapToTier/getTierIndex/getTierData
┃ ┗ styleAdapter.ts              # StyleCard → StyleRole 适配
┣ views/                         # 视图组件
┃ ┣ characters/                  # 角色工坊子组件
┃ ┃ ┣ CharacterCard.vue
┃ ┃ ┣ CharacterGrid.vue
┃ ┃ ┣ CharacterToolbar.vue
┃ ┃ ┣ DetailFooter.vue
┃ ┃ ┣ DetailPanel.vue
┃ ┃ ┗ FieldGroup.vue
┃ ┣ creation/                    # 创作模块子组件
┃ ┃ ┣ ContinuePanel.vue
┃ ┃ ┣ ControlPanel.vue
┃ ┃ ┣ OutputArea.vue
┃ ┃ ┣ RewritePanel.vue
┃ ┃ ┗ WritingPanel.vue
┃ ┣ style-lab/                   # 风格实验室子组件（22 个）
┃ ┃ ┣ AiActions.vue
┃ ┃ ┣ AiCursor.vue
┃ ┃ ┣ AiOutputArea.vue
┃ ┃ ┣ AuthorFingerprintEditor.vue
┃ ┃ ┣ BranchCard.vue
┃ ┃ ┣ BtnNewStyle.vue
┃ ┃ ┣ ControlsWrapper.vue
┃ ┃ ┣ CtrlDropdown.vue
┃ ┃ ┣ CtrlRowCompact.vue
┃ ┃ ┣ CtrlSlider.vue
┃ ┃ ┣ CtrlToggle.vue
┃ ┃ ┣ CtrlValue.vue
┃ ┃ ┣ EditorLabel.vue
┃ ┃ ┣ FloatingToolbar.vue
┃ ┃ ┣ FtBtn.vue
┃ ┃ ┣ GenBadge.vue
┃ ┃ ┣ HistoryItem.vue
┃ ┃ ┣ NarrativeConstraintEditor.vue
┃ ┃ ┣ PaneDivider.vue
┃ ┃ ┣ PanelSectionHeader.vue
┃ ┃ ┣ StructuralStyleEditor.vue
┃ ┃ ┣ StyleCard.vue
┃ ┃ ┗ StyleListWrapper.vue
┃ ┣ theater/                     # 交互剧场子组件（54 个）
┃ ┃ ┣ BtnFilledBrand.vue
┃ ┃ ┣ BtnGhostBrand.vue
┃ ┃ ┣ CharCard.vue
┃ ┃ ┣ CharCardAvatar.vue
┃ ┃ ┣ CharCardDesc.vue
┃ ┃ ┣ CharCardInfo.vue
┃ ┃ ┣ CharCardName.vue
┃ ┃ ┣ CharChip.vue
┃ ┃ ┣ CharChipAdd.vue
┃ ┃ ┣ CharChips.vue
┃ ┃ ┣ CharList.vue
┃ ┃ ┣ ChatHeader.vue
┃ ┃ ┣ ChatInputArea.vue
┃ ┃ ┣ ChatInputBox.vue
┃ ┃ ┣ ChatMessages.vue
┃ ┃ ┣ ChatTextarea.vue
┃ ┃ ┣ ChatToolbar.vue
┃ ┃ ┣ ChatTools.vue
┃ ┃ ┣ DrawerContent.vue
┃ ┃ ┣ DrawerFooter.vue
┃ ┃ ┣ DrawerHeader.vue
┃ ┃ ┣ DrawerIconBtn.vue
┃ ┃ ┣ DrawerIcons.vue
┃ ┃ ┣ DrawerToggle.vue
┃ ┃ ┣ FormInput.vue
┃ ┃ ┣ FormLabel.vue
┃ ┃ ┣ FormSection.vue
┃ ┃ ┣ FormSelect.vue
┃ ┃ ┣ GodDivider.vue
┃ ┃ ┣ GodIconCircle.vue
┃ ┃ ┣ GodPill.vue
┃ ┃ ┣ InsertAllRow.vue
┃ ┃ ┣ ModeOption.vue
┃ ┃ ┣ ModeToggle.vue
┃ ┃ ┣ MsgAction.vue
┃ ┃ ┣ MsgAvatar.vue
┃ ┃ ┣ MsgBubble.vue
┃ ┃ ┣ MsgContent.vue
┃ ┃ ┣ MsgGod.vue
┃ ┃ ┣ MsgName.vue
┃ ┃ ┣ MsgRow.vue
┃ ┃ ┣ MsgSystem.vue
┃ ┃ ┣ ReactionTimeline.vue
┃ ┃ ┣ RoleTag.vue
┃ ┃ ┣ SecretIndicator.vue
┃ ┃ ┣ SendArea.vue
┃ ┃ ┣ SendBtn.vue
┃ ┃ ┣ SendHint.vue
┃ ┃ ┣ StatCard.vue
┃ ┃ ┣ StatLabel.vue
┃ ┃ ┣ StatValue.vue
┃ ┃ ┣ StatsGrid.vue
┃ ┃ ┣ StatsSection.vue
┃ ┃ ┣ TensionChart.vue
┃ ┃ ┣ TensionSection.vue
┃ ┃ ┣ TimelineContent.vue
┃ ┃ ┣ TimelineDot.vue
┃ ┃ ┣ TimelineHeader.vue
┃ ┃ ┣ TimelineItem.vue
┃ ┃ ┣ TimelineName.vue
┃ ┃ ┗ ToolBtn.vue
┃ ┣ worldbook/                   # 世界书子组件
┃ ┃ ┣ BadgeKeyword.vue
┃ ┃ ┣ ContentTextarea.vue
┃ ┃ ┣ InjectChart.vue
┃ ┃ ┣ KeywordChips.vue
┃ ┃ ┣ LeftHeader.vue
┃ ┃ ┣ MetaSelect.vue
┃ ┃ ┣ RightFooter.vue
┃ ┃ ┣ RightTitleInput.vue
┃ ┃ ┣ RightTriggeredBadge.vue
┃ ┃ ┗ TreeDivider.vue
┃ ┣ writer/                      # 写作编辑器子组件
┃ ┃ ┣ BranchPanel.vue
┃ ┃ ┣ ChapterTree.vue
┃ ┃ ┣ ContextPanel.vue
┃ ┃ ┣ DeepAnalysisPanel.vue
┃ ┃ ┣ EditorSurface.vue
┃ ┃ ┣ EditorTabs.vue
┃ ┃ ┣ FloatingToolbar.vue
┃ ┃ ┣ FontSettingsPopover.vue
┃ ┃ ┣ PolishComparePanel.vue
┃ ┃ ┣ StyleCheckPanel.vue
┃ ┃ ┗ WritingSuggestionsPanel.vue
┃ ┣ CharacterWorkshop.vue        # 角色工坊视图
┃ ┣ CreationView.vue             # 创作视图
┃ ┣ SettingsView.vue             # 设置视图
┃ ┣ StyleLabView.vue             # 风格实验室视图
┃ ┣ TheaterView.vue              # 交互剧场视图
┃ ┣ WorldbookView.vue            # 世界书视图
┃ ┗ WriterView.vue               # 写作视图
┣ App.vue                        # 应用根组件
┣ main.ts                        # 渲染进程入口
┗ vite-env.d.ts                  # Vite 环境类型声明
```

## 3.4 `scripts/` 脚本目录树

```
scripts/                         # 构建/审计/验证脚本
┣ generate-arch-summary.ts       # 用 ts-morph 生成 architecture-summary.json
┣ check-preload-sync.mjs         # 检查 preload.ts 与 preload.cjs 同步
┣ test-import-export.mjs         # 端到端导入导出测试
┣ evaluate_distillation.js       # 蒸馏质量评估
┣ cdp-*.cjs                      # CDP（Chrome DevTools Protocol）自动化审计脚本
┣ check_*.cjs                    # 各类检查脚本（API key、数据库、环境、GC）
┣ task*.cjs                      # 分模块任务脚本
┣ verify_*.cjs                   # 验证脚本（持久化、上下文绑定、D12）
┣ scenario*.mjs                  # 场景测试脚本
┣ *.json                         # 审计/检查结果 JSON
┗ *.md                           # 审计报告 Markdown
```

## 3.5 `.github/` 工作流目录树

```
.github/
┗ workflows/
  ┗ update-indexes.yml           # 推送 src/ 或 electron-main/ 后自动更新架构索引
```

`update-indexes.yml` 的作用：当 `main` 分支收到涉及 `src/**` 或 `electron-main/**` 的推送时，在 Ubuntu + Node 20 环境中运行 `npm ci && npm run update-index`，将重新生成的 `architecture-summary.json` 提交回仓库。

## 3.6 `electron/` 目录

项目根目录下**不存在** `electron/` 目录。所有主进程代码统一放置于 `electron-main/`。

## 3.7 关键文件清单

| 文件路径 | 职责 | 为何需要 |
|---------|------|---------|
| `package.json` | 依赖声明、npm scripts、electron-builder 配置 | 项目唯一入口清单，构建与打包依赖此文件 |
| `electron-main/main.ts` | 主进程入口，创建窗口、初始化数据库/IPC/迁移 | Electron 应用启动入口，无法缺失 |
| `electron-main/preload.ts` | preload 脚本，通过 contextBridge 暴露 SillyAPI | 渲染进程与主进程通信的唯一安全桥梁 |
| `electron-main/preload.cjs` | preload 的 CommonJS 版本 | Electron 在某些场景要求 CJS preload，需与 TS 版本同步 |
| `electron-main/ipc-utils.ts` | `withErrorHandler` IPC 包装器、错误中文化 | 统一 IPC 错误处理，避免每个 handler 重复 try/catch |
| `electron-main/services/DatabaseService.ts` | better-sqlite3 单例封装 | 主进程数据访问核心，所有 IPC handler 依赖 |
| `electron-main/services/LLMService.ts` | LLM 调用核心，支持流式/并发/重试 | AI 能力的统一出口，1208 行规模，是项目核心 |
| `electron-main/services/ContextWeaver.ts` | 上下文织造器入口 | 将角色/世界书/风格/场景织造成 LLM 消息序列，是差异化核心 |
| `electron-main/services/ConfigStore.ts` | electron-store 封装 + API Key 加密迁移 | 持久化配置，含敏感信息加密 |
| `electron-main/services/EvaluateService.ts` | 蒸馏结果评估 | 量化蒸馏质量，决定是否需要二次蒸馏 |
| `electron-main/workers/DistillWorker.ts` | Worker 线程管理器 | 蒸馏是 CPU 密集任务，放 Worker 避免阻塞主进程 |
| `electron-main/workers/distill-worker-entry.ts` | Worker 入口，含分段/解析/去重/完整度检查 | 实际执行蒸馏逻辑，1717+ 行 |
| `electron-main/db/MigrationService.ts` | SQL 迁移执行器 | 数据库版本演进，按 001-016 顺序执行 |
| `electron-main/config/constants.ts` | 全局常量 | 集中管理超时、token 上限、阈值等魔法数字 |
| `electron-main/types/index.ts` | 类型统一导出 | 主进程与渲染进程共享类型契约 |
| `src/main.ts` | 渲染进程入口 | 创建 Vue app、挂载 Pinia/Router、注入全局样式 |
| `src/App.vue` | 应用根组件 | 承载 RouterView 与全局 Provider |
| `src/router/index.ts` | 路由配置 | 七大视图（写作/角色/世界书/风格/剧场/创作/设置）切换 |
| `src/stores/writing.ts` | 写作编辑器 store | 含崩溃恢复快照，是写作体验核心 |
| `src/stores/creation.ts` | 创作模块 store | 管理 writing/continue/rewrite 三态与滑块指令 |
| `src/stores/character.ts` | 角色库 store | 角色卡状态与 IPC 交互 |
| `src/stores/worldbook.ts` | 世界书 store | 世界书条目状态与触发 |
| `src/stores/style.ts` | 风格库 store | 风格卡/预设状态 |
| `src/stores/theater.ts` | 交互剧场 store | 剧场消息、控制项、张力图 |
| `src/data/sliderTiers.ts` | 滑块档位数据 | 创作模块滑块档位化的数据源，主进程也引用 |
| `src/utils/sliderTiers.ts` | 滑块档位工具函数 | snapToTier/getTierIndex/getTierData |
| `src/services/styleChecker.ts` | 风格检查器 | 编辑器内的句式/对白/修辞检测 |
| `architecture-summary.json` | ts-morph 生成的架构索引 | 项目自我描述文件，供 AI 助手快速理解结构 |
| `tsconfig.json` | TS 配置入口 | 项目引用模式根 |
| `tsconfig.app.json` | 渲染进程 TS 配置 | strict + bundler + 路径别名 |
| `tsconfig.electron.json` | 主进程 TS 配置 | composite + 共享 src 子集 |
| `tsconfig.node.json` | Vite 配置 TS 配置 | 仅 vite.config.ts |
| `index.html` | Vite 入口 HTML | 渲染进程挂载点 |
| `vite.config.ts` | Vite 配置 | Electron 插件集成、构建优化 |
| `.github/workflows/update-indexes.yml` | CI 工作流 | 自动维护架构索引 |
| `build-resources/icon.ico` | Windows 应用图标 | 打包必需 |
| `repack.mjs` | 原生模块重打包 | 解决 better-sqlite3 跨环境 ABI 问题 |
| `build-icons.mjs` | 图标生成 | 从 PNG 生成多尺寸 ICO |


---

# 4. 架构分层与进程模型

SillyNovel 基于 Electron 31 + Vue 3 + TypeScript 构建，采用典型的 Electron 四层架构：主进程、Preload 桥接、渲染进程、Worker Threads。各层职责严格隔离，通过 IPC 与 postMessage 通信，所有用户数据本地存储，渲染进程不直接访问网络或文件系统。

## 4.1 主进程职责

主进程由 `electron-main/main.ts` 入口启动，承担窗口管理、IPC 注册、数据库、LLM 代理、文件系统、全局快捷键、CSP 配置、应用生命周期等核心职责。

| 职责 | 关键文件 | 说明 |
| --- | --- | --- |
| 应用入口 | `electron-main/main.ts` | `app.whenReady()` 串联初始化链：Semaphore → ConfigStore → apiKey 加密迁移 → import-config.json 一次性导入 → DatabaseService → MigrationService → ensureDefaultProject → electron-store `styleCards` 迁移到 `style_roles` 表 → ensureDefaultStyleTemplates → registerIpcHandlers → CSP → createWindow |
| 窗口管理 | `electron-main/main.ts` | `createWindow()` 创建 `BrowserWindow`（1440×900），`autoHideMenuBar: true` + `titleBarStyle: 'hidden'` + `setMenuBarVisibility(false)` 隐藏原生菜单栏；`webPreferences` 强制 `contextIsolation: true` + `nodeIntegration: false` + `sandbox: true`；生产环境 `devTools: !app.isPackaged`；CDP 调试时通过 `--remote-debugging-port` 显式打开 DevTools |
| 关闭拦截 | `electron-main/main.ts` | `mainWindow.on('close')` 拦截关闭，通过 `window:check-dirty` 事件询问渲染进程脏数据，渲染进程回复 `'close' \| 'cancel'` 后决定是否销毁；带 10 秒超时强制关闭兜底，`closingGuard` 防止重复触发 |
| IPC 注册 | `electron-main/main.ts` | `registerIpcHandlers()` 创建 `IpcContext`（含 `mainWindow`、`abortControllers`、`importMetaCache`、`aiSemaphore`），按 16 个 `register*IpcHandlers(ctx)` 函数分发到 `electron-main/ipc/*.ts` |
| 数据库 | `electron-main/services/DatabaseService.ts` | `initDatabaseService(dbPath)` 初始化 better-sqlite3 同步连接；`MigrationService` 执行 14 个迁移脚本；`ensureDefaultProject()` 幂等创建 `default-project`；`ensureDefaultStyleTemplates()` 插入 3 张预设风格卡（古风雅韵 / 现代都市 / 科幻冷峻） |
| 配置存储 | `electron-main/services/ConfigStore.ts` | `initConfigStore()` 初始化 electron-store；`migrateApiKeyEncryption()` 一次性迁移旧版 safeStorage 加密 apiKey 为明文；支持 `import-config.json` 一次性明文导入后删除 |
| LLM 代理 | `electron-main/services/LLMService.ts` | 渲染进程与 Worker Threads 均不直接访问网络，所有 LLM 请求由主进程 `LLMService` 统一代理；支持 OpenAI 兼容端点（`/v1/chat/completions` SSE 流式）与 Anthropic 原生 API；`Semaphore`（max=3）控制并发 |
| 信号量 | `electron-main/services/Semaphore.ts` | 主进程全局 `aiSemaphore = new Semaphore(3)`，延迟到 `app.whenReady()` 内初始化避免 Logger 路径回退 |
| 全局异常 | `electron-main/main.ts` | `process.on('uncaughtException')` / `process.on('unhandledRejection')` 捕获异常，仅记录日志 + `dialog.showErrorBox` 提示用户，不自动退出避免数据丢失 |
| 应用退出 | `electron-main/main.ts` | `app.on('before-quit')` 中止所有 `abortControllers` 中的 AI 流、`globalShortcut.unregisterAll()`、`getDatabaseService().close()` |
| 全局快捷键 | `electron-main/ipc/shortcut.ts` | 通过 `globalShortcut` 注册/注销系统级快捷键，触发时通过 `shortcut:triggered` 事件通知渲染进程 |

## 4.2 渲染进程职责

渲染进程入口为 `src/main.ts`，基于 Vue 3 + Pinia + Vue Router 构建完整 UI，通过 `window.silly` 访问主进程能力。

| 职责 | 关键文件 | 说明 |
| --- | --- | --- |
| 应用入口 | `src/main.ts` | `createApp(App)` + `app.use(createPinia())` + `app.use(router)` + `app.mount('#app')`；引入 `styles/tokens.css`（设计令牌）与 `styles/ui-components.css`（组件样式） |
| UI 组件 | `src/App.vue` 及 `src/components/**/*.vue` | Vue 3 单文件组件，使用 Naive UI 作为基础组件库，根级包裹 `<n-message-provider>` 与 `<n-dialog-provider>` 提供 message/dialog 上下文 |
| 状态管理 | `src/stores/*.ts` | 8 个 Pinia store：`writing`、`creation`、`character`、`worldbook`、`style`、`theater`、`settings`、`projectContext`；`projectContext` 托管 `currentProjectId` / `currentChapterId`，消除子 store 循环依赖 |
| 路由 | `src/router/index.ts` | Vue Router 管理页面切换（写作、角色、世界书、风格、剧场、设置等） |
| IPC 调用 | `src/stores/*.ts` 及组件 | 通过 `window.silly.*` 命名空间调用主进程 IPC，所有 Vue reactive proxy 对象在 IPC 序列化前通过 `JSON.parse(JSON.stringify())` 或 `toPlain()` 深拷贝为普通对象 |
| 竞态保护 | `src/utils/raceGuard.ts` | `createRaceGuard()` 提供 `acquire()` / `isValid(token)` 令牌机制，项目切换/快速操作时丢弃过期回调 |
| 错误报告 | `src/utils/errorReport.ts` | `reportError(scope, action, err, showMessage)` 统一错误处理，向用户展示中文提示 |
| 设计令牌 | `src/styles/tokens.css` | 所有 CSS 值使用设计令牌（`--bg-base-default`、`--text-default` 等），2K 分辨率（`min-width: 1920px` + `min-resolution: 1.5dppx`）媒体查询调整字号 |

## 4.3 Worker Threads 职责

Worker Threads 用于将 CPU 密集的蒸馏任务隔离在独立线程，避免阻塞主进程事件循环。Worker 文件严禁导入 Electron / DB / Logger / LLMService（红线约束），仅做纯计算，LLM 请求通过 `parentPort` 反向请求主进程代理。

| 职责 | 关键文件 | 说明 |
| --- | --- | --- |
| Worker 包装类 | `electron-main/workers/DistillWorker.ts` | 主进程侧 `DistillWorker` 类管理 Worker 生命周期；`run(sourceText, existingCharacters, apiConfig, mode, humanityLevel, existingWorldbook, onProgress, onSegmentProgress)` 启动蒸馏；`terminate()` 取消；监听 Worker 的 `llm-request` / `dialogue-completion-request` 消息，调用 `LLMService` 后通过 `postMessage` 返回 `llm-response` / `dialogue-completion-response` |
| Worker 入口 | `electron-main/workers/distill-worker-entry.ts` | Worker Thread 内运行，纯计算；包含 `segmentText`（按段落切分，单段 ≤ 字符上限）、`parseCharacterJson` / `parseWorldbookJson` / `parseStyleJson` / `parsePresetJson`（JSON 解析 + 3 次重试 + 截断容错 `extractCompleteJsonObjects`）、`deduplicateCharacters` / `deduplicateWorldbookEntries`（去重）、`checkCharacterFieldCompleteness` / `checkWorldbookFieldCompleteness` / `checkStyleFieldCompleteness`（字段完整率检测）、`SimpleSemaphore`（max=4 并发控制）、`requestLlm()`（通过 `parentPort` 请求 LLM，requestId 分发） |
| 支持模式 | `electron-main/workers/distill-worker-entry.ts` | 4 种 `DistillMode`：`character`（角色卡，完整率阈值 85%）、`worldbuilding`（世界书，90%）、`style`（风格指纹，80%）、`preset`（创作预设方案） |
| 类型守卫 | `electron-main/types/guards.ts` | `isCharacterResult` / `isWorldbookResult` / `isStyleResult` / `isPresetResult` 对 `DistillResult` 联合类型做 null 检查与判别字段检查，主进程 `executeDistill` 消费时必须使用类型守卫区分后再写入 DB |

## 4.4 Preload 职责

Preload 脚本由 `electron-main/preload.ts` 编译为 `preload/preload.cjs`，通过 `contextBridge.exposeInMainWorld('silly', api)` 暴露类型安全的 API 命名空间到渲染进程。`contextIsolation: true` 确保 preload 与渲染进程隔离，渲染进程仅能通过 `window.silly.*` 访问白名单 IPC 通道。

| 职责 | 关键文件 | 说明 |
| --- | --- | --- |
| IPC 桥接 | `electron-main/preload.ts` | 所有 `ipcRenderer.invoke('channel', ...args)` 调用封装为命名空间方法，渲染进程不直接接触 `ipcRenderer` |
| 类型安全 | `electron-main/preload.ts` + `src/types/electron.d.ts` | API 参数与返回值均标注具体类型（如 `aiLevel: 'off' \| 'light' \| 'medium' \| 'heavy'`、`style.analyze` 返回 `Promise<{ success; fingerprint?; structuralStyle?; authorFingerprint?; narrativeConstraint?; error? }>`），关键 API 与 `main.ts` handler 双向匹配 |
| 事件监听 | `electron-main/preload.ts` | `onStreamChunk` / `onStreamDone` / `onStreamError` / `onStreamProgress` / `onTruncated` / `onWorldbookTriggered` / `onCheckDirty` / `onOpen`（search） / `onTriggered`（shortcut） / `onProgress`（distill） / `onDistillProgress` / `onEvaluateProgress` 返回取消监听函数，组件 `onUnmounted` 时调用避免泄漏 |
| 流式调用 | `electron-main/preload.ts` | `ai.callStream` 先 `await invoke('ai:call-stream')` 拿到 `taskId`，再注册 `ai:stream-chunk` / `ai:stream-done` / `ai:stream-error` 监听器，监听器内部按 `data.taskId !== taskId` 过滤避免并发串扰；带 15 分钟安全超时；Promise 在 `done` / `error` 事件后才 resolve/reject |
| db 命名空间 | `electron-main/preload.ts` | `db.query` 仅在 `NODE_ENV === 'development'` 暴露，生产环境不暴露原始 SQL 接口 |

## 4.5 IPC 通信架构

IPC 通信统一采用 `ipcRenderer.invoke(channel, ...args)` → `ipcMain.handle(channel, handler)` 的请求-响应模型。主进程通过 `electron-main/ipc-utils.ts` 的 `withErrorHandler(handler, code)` 高阶函数包裹所有 handler，统一捕获异常、记录日志、通过 `mapErrorToChinese` / `mapSqliteError` 将技术错误映射为中文提示，避免向用户暴露技术栈。

| 通信方向 | 机制 | 示例 |
| --- | --- | --- |
| 渲染进程 → 主进程（请求-响应） | `ipcRenderer.invoke` → `ipcMain.handle` | `window.silly.ai.call(payload)` → `ai:call` handler |
| 主进程 → 渲染进程（事件推送） | `webContents.send` → `ipcRenderer.on` | `safeSend(sender, 'ai:stream-chunk', data)` → `onStreamChunk` 监听器 |
| 渲染进程 → 主进程（事件回复） | `ipcRenderer.send` → `ipcMain.on` / `ipcMain.once` | `window:check-dirty-reply` 回复脏数据检查结果 |
| 主进程 → 渲染进程（一次性查询） | `webContents.send` + `ipcMain.once` | `window:check-dirty` 询问脏数据，等待 `window:check-dirty-reply` 一次性回复 |

IPC handler 按模块拆分到 `electron-main/ipc/*.ts`，每个文件导出 `register*IpcHandlers(ctx: IpcContext)` 函数，由 `main.ts` 统一注册。`IpcContext` 携带 `mainWindow`、`abortControllers`（AI 流式调用取消映射）、`importMetaCache`（项目导入 meta 缓存）、`aiSemaphore`（全局并发信号量）。

## 4.6 Worker 通信架构

Worker Threads 通过 `worker_threads` 模块的 `parentPort.postMessage` / `Worker.postMessage` 双向通信。Worker 不直接访问 LLMService，所有 LLM 请求反向通过 `parentPort` 发送给主进程 `DistillWorker`，由主进程代理调用 `LLMService` 后回传结果。

| 通信方向 | 消息类型 | 说明 |
| --- | --- | --- |
| 主进程 → Worker | `start` | `DistillWorker.run()` 通过 `worker.postMessage({ type: 'start', sourceText, existingCharacters, apiConfig, mode, humanityLevel, existingWorldbook })` 启动蒸馏 |
| Worker → 主进程 | `llm-request` | Worker 调用 `requestLlm()` 时通过 `parentPort.postMessage({ type: 'llm-request', requestId, messages, apiConfig, stream })` 请求 LLM 调用 |
| 主进程 → Worker | `llm-response` | 主进程 `DistillWorker` 监听 `llm-request`，调用 `LLMService` 后通过 `worker.postMessage({ type: 'llm-response', requestId, text/error })` 回传 |
| Worker → 主进程 | `dialogue-completion-request` | Worker 请求对话补全（带历史消息） |
| 主进程 → Worker | `dialogue-completion-response` | 主进程回传对话补全结果 |
| Worker → 主进程 | `progress` | Worker 上报进度 `{ stage, percent, message }`，主进程通过 `distill:progress` 事件转发给渲染进程 |
| Worker → 主进程 | `done` / `error` | Worker 完成 or 失败，主进程通过 `distill:run` IPC 返回结果 |
| 主进程 → Worker | `terminate` | `DistillWorker.terminate()` 主动终止 Worker |

Worker 内 `requestLlm()` 使用全局 `Map<requestId, { resolve, reject }>` 分发响应，支持并发 LLM 请求。`SimpleSemaphore`（max=4）控制 Worker 内并发 LLM 调用上限。主进程侧 `executeDistill` 设置整体超时 3600 秒（60 分钟）、单段超时 600 秒（10 分钟），超时通过 `dynamicTimeout.ts` 的 `computeDynamicTimeout` 动态计算（30s + 每 500 字 10s + 每 4096 tokens 30s，本地模型 3x，上限 600s）。

## 4.7 四层架构图

```text
┌─────────────────────────────────────────────────────────────────────┐
│                        渲染进程 (Renderer)                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐  │
│  │  Vue 3 UI    │  │  Pinia Store │  │  Vue Router              │  │
│  │  (App.vue +  │←→│  (writing /  │  │  (写作/角色/世界书/       │  │
│  │  components) │  │   creation / │  │   风格/剧场/设置)        │  │
│  │              │  │   character /│  │                          │  │
│  │  Naive UI    │  │   worldbook /│  └──────────────────────────┘  │
│  │              │  │   style /    │                                │
│  │              │  │   theater /  │                                │
│  │              │  │   settings / │                                │
│  │              │  │   projectCtx)│                                │
│  └──────┬───────┘  └──────┬───────┘                                │
│         │ window.silly.* (contextBridge 暴露)                       │
└─────────┼─────────────────┼─────────────────────────────────────────┘
          │                 │
          ↓ ipcRenderer     ↑ webContents.send
┌─────────┼─────────────────┼─────────────────────────────────────────┐
│        Preload (preload/preload.cjs)                                 │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │  contextBridge.exposeInMainWorld('silly', api)               │   │
│  │  命名空间: settings/db/distill/deep/preset/export/dialog/    │   │
│  │           window/app/ai/weaver/style/creation/theater/       │   │
│  │           trash/character/chapter/search/shortcut/project/   │   │
│  │           worldbook/log + onWorldbookTriggered               │   │
│  └─────────────────────────────────────────────────────────────┘   │
└─────────┬─────────────────┬─────────────────────────────────────────┘
          │ ipcMain.handle  │ worker.postMessage
          ↓                 ↓
┌─────────────────────────────────────────────────────────────────────┐
│                        主进程 (Main)                                 │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐  │
│  │ IPC Handlers │  │ Services     │  │ Lifecycle                │  │
│  │ (ipc/*.ts)   │  │ - Database   │  │ - app.whenReady          │  │
│  │ 16 个 register │  │ - ConfigStore│  │ - before-quit           │  │
│  │  函数         │  │ - LLMService │  │ - uncaughtException      │  │
│  │ withErrorHandler│ │ - ContextWeaver│ - window:check-dirty    │  │
│  │              │  │ - AiPolisher │  └──────────────────────────┘  │
│  │ IpcContext:  │  │ - EvaluateSvc│                                │
│  │  mainWindow  │  │ - StyleAnalyz│                                │
│  │  abortCtrls  │  │ - Semaphore  │                                │
│  │  importMeta  │  │ - Logger     │                                │
│  │  aiSemaphore │  │ - Migrations │                                │
│  └──────┬───────┘  └──────┬───────┘                                │
│         │                 │                                          │
│         │    parentPort.postMessage / worker.postMessage            │
│         ↓                 ↓                                          │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │              Worker Threads (distill-worker-entry.ts)        │   │
│  │  纯计算: segmentText / parseXxxJson / deduplicateXxx /       │   │
│  │          checkXxxFieldCompleteness / SimpleSemaphore         │   │
│  │  LLM 请求反向通过 parentPort → DistillWorker → LLMService    │   │
│  │  红线: 不导入 Electron / DB / Logger / LLMService            │   │
│  └─────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
```

# 5. 核心模块详解

SillyNovel 共有 9 大核心模块，覆盖创作、角色、世界书、风格、剧场、蒸馏、深度分析、ContextWeaver、Crash Recovery。各模块在渲染进程通过 Pinia store 管理 UI 状态，在主进程通过 IPC handler + Service 处理业务逻辑，所有 LLM 请求经 ContextWeaver 编织上下文后由 LLMService 代理调用。

## 5.1 创作模块

创作模块是 SillyNovel 的核心功能，支持三种创作模式：写作（从无到有）、续写（从有到更多）、仿写（从彼到此），通过 19 个高阶创作控制项 + 6 个滑块档位（吸附到 0/2.5/5/7.5/10）精细控制生成结果。

| 维度 | 内容 |
| --- | --- |
| 职责 | 三种创作模式（writing/continue/rewrite）、19 个高阶控制项、6 个档位滑块、5 个内置预设方案、配置快照撤销、输出区流式生成、结果评估、微调、深度分析提取预设加载、草稿持久化 |
| 关键文件 | `src/stores/creation.ts`（832 行，主 store）、`src/stores/writing.ts`（续写/仿写/分支生成/智能排版复用 `buildWeaverInput`）、`electron-main/services/context-weaver/slider-instructions.ts`（滑块档位 LLM 提示词）、`electron-main/ipc/ai.ts`（`ai:call` / `ai:call-stream`）、`electron-main/ipc/creation.ts`（草稿持久化） |
| 关键函数 | `buildWeaverInput(userInput, overrideMode?)` 收集角色/世界书/关系网络/风格卡/场景/临时指令，组装 `ContextWeaverInput`（深拷贝为普通对象）；`streamToEditor(input)` 调用 `ai.callStream` 流式输出到输出区；`generateWriting()` / `generateContinue(customContext?)` / `generateRewrite()` 三种模式入口；`applyPreset(name)` 应用内置或提取的预设；`pushSnapshot()` / `popSnapshot()` 配置快照栈（最多 10 个，Ctrl+Z 撤销）；`refineResult(instruction)` 微调；`evaluateResult(rating)` 本地启发式评估；`cancelGeneration()` 取消；`saveDraft()` / `loadDraft(projectId)` 草稿持久化（防抖 3 秒） |
| 数据流 | 用户输入控制项 → `buildWeaverInput` 收集资产 → `streamToEditor` 调用 `ai.callStream`（type='create'，maxTokens=8192）→ 主进程 `ai:call-stream` handler → ContextWeaver 编织 12 层 system 消息 → LLMService SSE 流式 → `ai:stream-chunk` 实时推送 → `onChunk` 累积到 `outputContent` → `onDone` 清理 `{{char:XX}}` 占位符 + 显示评估条 + 注册 Ctrl+Z 撤销 → 用户确认 `appendToEditor()` 追加到 `editorContent` |
| 关联模块 | 角色模块（`characterIntentions` 过滤激活角色）、世界书模块（条目 + 关系网络）、风格模块（`toStyleRole` 转换）、设置模块（`humanityLevel` 作为 `aiLevel`）、writing 模块（`setGenerating` / `editorContent` / `setEditorContent`）、深度分析模块（`extractedPresets` 加载） |

## 5.2 角色模块

角色模块管理角色卡（CharacterCard），含深度字段（corePersona/hiddenPersona/realPersona/thoughtFragment/reactionPattern/appearanceJson）与旧 fieldGroup 兼容字段，支持 CRUD、导入导出、蒸馏提取、单字段更新、对话示例保存。

| 维度 | 内容 |
| --- | --- |
| 职责 | 角色 CRUD、按项目隔离加载、蒸馏提取（mode='character'）、单字段更新、对话示例保存、导入导出、深度字段优先注入 |
| 关键文件 | `src/stores/character.ts`（store）、`electron-main/ipc/character.ts`（`character:*` IPC）、`electron-main/ipc/db.ts`（`db:character:*` CRUD）、`electron-main/services/transform/characterTransform.ts`（`characterCardToRow` / `characterRowToCard`）、`electron-main/services/transform/characterFieldTransform.ts`（字段组转换）、`electron-main/services/context-weaver/system-builders.ts`（`buildCharacterInfo` 注入） |
| 关键函数 | `loadCharacters(projectId?)` 按项目加载（竞态保护 `loadRequestGuard`）；`saveCharacter(character)` 深拷贝后保存 + 刷新列表；`runDistill(text)` 调用 `distill:run` mode='character'，用 `isCharacterResult` 类型守卫收窄结果；`saveDistillResults(selectedIds)` 批量保存预览角色；`loadCharacterById` / `createCharacter` / `updateCharacterField` / `saveDialogueExample` 新命名空间便捷方法 |
| 数据流 | 渲染进程 `loadCharacters` → `db:character:list` → 主进程批量 JOIN 查询（消除 N+1，1+2N → 3 次查询）→ 返回 `CharacterCard[]`；保存时主进程 `saveCharacter` 事务内 UPSERT 角色 → 软删除旧字段组 + 插入新字段组 → 重建关系 → 联动 upsert 世界书条目（`char-wb-${id}` 汇总条目 + `char-wb-${id}-${fieldKey}` 字段条目，根据标题关键词差异化设置 injectPos/priority：含"秘密"→author_note+p0，含"风格"→author_note+p1，其余→system+p1） |
| 关联模块 | 世界书模块（联动创建角色相关条目）、创作模块（`characterIntentions` 过滤激活角色）、剧场模块（在场角色选择）、蒸馏模块（mode='character'）、ContextWeaver（`buildCharacterInfo` 注入深度字段优先） |

## 5.3 世界书模块

世界书模块管理设定条目（WorldbookEntry），支持 P0/P1/P2 三级优先级、system/author_note 注入位置、关键词触发匹配、P2 关系网络（WorldbookRelation）、AI 提取、导出。

| 维度 | 内容 |
| --- | --- |
| 职责 | 条目 CRUD、按项目隔离加载、P0/P1/P2 三级优先级、system/author_note 注入位置、关键词触发匹配、P2 关系网络 CRUD、AI 提取（`worldbook:extract-from-text`）、导出 JSON、触发高亮、注入状态展示 |
| 关键文件 | `src/stores/worldbook.ts`（store）、`electron-main/ipc/worldbook.ts`（`worldbook:*` IPC）、`electron-main/ipc/db.ts`（`db:worldbook:*` CRUD）、`electron-main/services/transform/worldbookTransform.ts`（`worldbookEntryToRow` / `worldbookRowToEntry` / `relationRowToObject`）、`electron-main/services/context-weaver/utils.ts`（`isTriggered` 关键词匹配）、`electron-main/services/context-weaver/system-builders.ts`（`buildL2Block` 注入 system 条目）、`electron-main/services/context-weaver/user-message.ts`（author_note 条目注入用户消息） |
| 关键函数 | `loadEntries(projectId?)` 按项目加载（缺失 projectId 时惰性解析，绝不加载全量）；`saveEntry` / `deleteEntry` 软删除；`highlightTriggered(ids)` 高亮 2 秒；`setLastInjectionStatus(count, names)` 注入状态；`loadRelations` / `createRelation` / `saveRelation` / `deleteRelation` P2 关系网络；`extractFromText(text, projectId?)` AI 提取；`exportWorldbook` 导出 |
| 数据流 | ContextWeaver 调用 `isTriggered(entry, { userInput, history, sceneLocation })` 关键词匹配 → 分类为 `p0Entries`（P0 强制注入）/ `systemEntries`（system 位置）/ `authorNoteEntries`（author_note 位置）→ `buildL2Block` 注入 system 条目到 L2 指令块 → `buildUserNonHistoryParts` 注入 author_note 条目 + P0 条目 + 关系网络到用户消息 → 触发的条目 ID 通过 `worldbook:triggered` 事件推送给渲染进程 `highlightTriggered` |
| 关联模块 | 角色模块（联动创建 `char-wb-*` 条目）、创作模块（`forcedWorldbookEntryIds` 强制注入）、剧场模块（场景匹配）、ContextWeaver（P0/P1/P2 分级注入 + 仲裁框架 `generateArbitrationHints`） |

## 5.4 风格模块

风格模块管理风格卡（StyleCard），支持四层风格指纹：styleFingerprint（技术性，9 字段含 emotionalResonance）、structuralStyle（结构性，8 字段）、authorFingerprint（作者思想，4 字段）、narrativeConstraint（叙事约束，5 字段），通过 LLM 分析文本生成完整风格卡。

| 维度 | 内容 |
| --- | --- |
| 职责 | 风格卡 CRUD、按项目隔离加载、按项目持久化激活（`projects.active_style_id`）、四层风格指纹 LLM 分析（`style:analyze`）、从文本自动生成完整风格卡（`style:generate-from-text`）、风格卡导入导出 JSON、预设方案管理（`preset:*`）、风格历史加载、分支采纳、结果采纳、配置更新 |
| 关键文件 | `src/stores/style.ts`（store）、`electron-main/ipc/style.ts`（`style:*` + `preset:*` IPC）、`electron-main/services/StyleAnalyzer.ts`（`analyzeStyle` 调用 LLM + `DEEP_STYLE_EXTRACT_PROMPT`）、`electron-main/services/transform/styleTransform.ts`（`styleCardToRow` / `styleRowToCard` / `presetRowToCard`）、`electron-main/services/context-weaver/system-builders.ts`（`buildL3Block` 注入四层指纹）、`src/utils/styleAdapter.ts`（`toStyleRole` StyleCard → StyleRole 转换） |
| 关键函数 | `loadStyleCards(projectId?)` 加载 + 恢复持久化激活 ID；`saveStyleCard(card)` 保存；`analyzeStyle(text)` 调用 `style:analyze` 写入四层指纹（竞态保护 `analyzeStyleGuard`）；`generateFromText(text, name?)` 从文本生成完整风格卡；`createEmptyStyleCard` 创建空卡（含 9 字段 styleFingerprint 默认值，`emotionalResonance: ''`）；`deactivateCurrentStyle` 项目切换时重置 |
| 数据流 | `style:analyze` → `StyleAnalyzer.analyzeStyle` 调用 LLM（`DEEP_STYLE_EXTRACT_PROMPT`）→ 返回 `StyleAnalysisResult`（含 fingerprint + structuralStyle? + authorFingerprint? + narrativeConstraint?）→ `parseStyleJson` 解析（`normalizeStyleFingerprint` 字段兜底 + `sanitizeNarrativeConstraint` "不适用"清洗）→ 写入 `style_roles` 表的 `style_fingerprint_json` / `structural_style_json` / `author_fingerprint_json` / `narrative_constraint_json` 四列 → ContextWeaver `buildL3Block` 读取并注入 L3 指令块 |
| 关联模块 | 创作模块（`toStyleRole` 转换 + `currentStyle`）、剧场模块（`toStyleRole` 转换）、ContextWeaver（L3 指令块 + `buildGuidanceLayer` 理念传递指导）、深度分析模块（StyleAnalyzer 共用 `DEEP_STYLE_EXTRACT_PROMPT`） |

## 5.5 剧场模块

剧场模块提供交互式对话推演，支持 ask（询问单个角色）与 god（上帝指令推演多角色）两种模式，推演结果按"角色名：对话内容"格式解析为气泡消息，可插入到正文或保存为角色对话示例。

| 维度 | 内容 |
| --- | --- |
| 职责 | 对话推演（ask/god 模式）、消息历史分页加载（初始 50 条 + 加载更多）、场景上下文持久化（`chapters.tags` 的 `__scene__:` 标记）、推演控制项（5 个滑块 + 推演风格 + 前情提示 + 角色行为提示）、消息转 Markdown 插入正文、保存对话示例到角色卡、项目切换刷新 |
| 关键文件 | `src/stores/theater.ts`（store）、`electron-main/ipc/theater.ts`（`theater:*` IPC，8 个通道）、`electron-main/ipc/db.ts`（`db:chat-history:*` 历史持久化）、`electron-main/services/context-weaver/system-builders.ts`（`buildTheaterInstructions` 推演指令） |
| 关键函数 | `sendMessage(text, characters, contextText?)` 推演入口（竞态保护 `sendMessageGuard`，零角色防御，历史快照 slice 末尾 20 条）；`parseTheaterResponse(text)` 按"角色名："前缀拆分气泡（同时匹配全角：和半角:）；`loadHistory(projectId?)` 分页加载；`loadMoreHistory` 加载更早历史；`loadScene(chapterId)` 从 `chapters.tags` 回填场景；`insertToEditor(insertFn?)` 最近 5 条 assistant 消息转 Markdown；`saveAsDialogueExample(msg, characterId)`；`refreshForProject(projectId)` 项目切换刷新 |
| 数据流 | `sendMessage` 收集历史快照 + 角色卡 + 世界书 + 关系网络 + 风格卡 + 推演控制项 + 场景上下文 + 占位符 → 深拷贝 → `theater:send` IPC → 主进程 ContextWeaver 编织 → LLMService 调用 → AiPolisher L3 后处理（aiLevel 非 'off' 时）→ 返回 `response` → `parseTheaterResponse` 解析气泡 → push 到 `messages` → 自动截断（>200 条保留最新 200） |
| 关联模块 | 角色模块（`activeCharacters` + `targetCharacterId`）、世界书模块（条目 + 关系网络）、风格模块（`toStyleRole`）、创作模块（`controlItems` 的 `freeCreationInstruction` / `forbiddenElements` / `forcedWorldbookEntryIds` / `rewriteSourceText`）、设置模块（`aiLevel`）、writing 模块（`currentChapterId` / `editorContent` + 场景自动保存 `theater:update-scene`） |

## 5.6 蒸馏模块

蒸馏模块从用户提供的文本中提取深度创作资产：角色卡（mode='character'）、世界书（mode='worldbuilding'）、风格指纹（mode='style'）、创作预设方案（mode='preset'）。CPU 密集计算在 Worker Threads 执行，LLM 请求反向通过主进程代理。

| 维度 | 内容 |
| --- | --- |
| 职责 | 4 种蒸馏模式、文本分段（按段落切分，单段 ≤ 字符上限）、LLM 提取（`DEEP_*_EXTRACT_PROMPT`）、JSON 解析（3 次重试 + 截断容错 `extractCompleteJsonObjects`）、去重（与现有资产比对）、字段完整率检测（角色 85% / 世界书 90% / 风格 80%）、进度上报、主动取消、并发控制（Worker 内 SimpleSemaphore max=4，主进程 MAX_CONCURRENT_DISTILL=3） |
| 关键文件 | `electron-main/ipc/distill-deep.ts`（`distill:run` / `distill:cancel` / `deep:evaluate` IPC + `executeDistill` 函数）、`electron-main/workers/DistillWorker.ts`（Worker 包装类）、`electron-main/workers/distill-worker-entry.ts`（Worker 入口纯计算）、`electron-main/prompts/deep-character-extract.ts` / `deep-worldbuilding-extract.ts` / `deep-style-extract.ts` / `deep-preset-extract.ts`（4 个提取 Prompt）、`electron-main/config/constants.ts`（`DISTILL_TOTAL_TIMEOUT_MS=3600s`、`DISTILL_SEGMENT_CHAR_LIMIT`、`DISTILL_MAX_TOKENS_MAP`、`CHARACTER_COMPLETENESS_THRESHOLD`） |
| 关键函数 | `executeDistill(text, options, sender)` 主进程入口，创建 `DistillWorker` 实例，`onProgress` / `onSegmentProgress` 回调通过 `distill:progress` 事件转发；`DistillWorker.run()` 启动 Worker；`segmentText(text, maxLen)` 按段落切分；`parseCharacterJson` / `parseWorldbookJson` / `parseStyleJson` / `parsePresetJson` 解析 + 重试；`deduplicateCharacters` / `deduplicateWorldbookEntries` 去重；`checkCharacterFieldCompleteness` / `checkWorldbookFieldCompleteness` / `checkStyleFieldCompleteness` 完整率检测；`requestLlm()` Worker 内通过 parentPort 请求 LLM |
| 数据流 | 渲染进程 `distill.run(text, { mode, projectId })` → `distill:run` IPC → `executeDistill` 创建 `DistillWorker` → Worker `segmentText` 分段 → 每段 `requestLlm`（parentPort → 主进程 `LLMService` → 回传）→ `parseXxxJson` 解析 → `deduplicateXxx` 去重 → `checkXxxFieldCompleteness` 检测 → `done` 消息回传 → 主进程 `executeDistill` 用类型守卫（`isCharacterResult` 等）区分 `DistillResult` 联合类型 → 写入 DB → 返回渲染进程 |
| 关联模块 | 角色模块（mode='character' 结果写入 `characters` 表）、世界书模块（mode='worldbuilding'）、风格模块（mode='style' 写入 `style_roles` 表四层指纹列）、深度分析模块（`deep:evaluate` 评估蒸馏结果）、ContextWeaver（蒸馏结果作为创作资产被注入） |

## 5.7 深度分析模块

深度分析模块替代旧蒸馏评估功能，对蒸馏结果与黄金标准比对评估，覆盖角色字段完整率、深度达标率、语义相似度、世界书 P0/P1/P2 分布、风格四层 26 字段完整率，通过 `DeepAnalysisPanel.vue` 展示进度与报告。

| 维度 | 内容 |
| --- | --- |
| 职责 | 角色卡评估（14 字段完整率 + 深度达标率 + 2-gram Jaccard 语义相似度）、世界书评估（11 字段完整率 + P0/P1/P2 三层分布）、风格评估（四层 26 字段：styleFingerprint 9 + structuralStyle 8 + authorFingerprint 4 + narrativeConstraint 5）、整体达标判断、迭代轮次进度上报 |
| 关键文件 | `electron-main/services/EvaluateService.ts`（`evaluateDistillResult` 纯函数）、`electron-main/ipc/distill-deep.ts`（`deep:evaluate` IPC handler）、`src/components/DeepAnalysisPanel.vue`（UI 面板，固定在写作编辑器工具栏） |
| 关键函数 | `evaluateDistillResult(distilledCharacters, distilledWorldbook, distilledStyle)` 主入口，返回 `EvalResult`（含 `success` / `passed` / `rounds` / `characters` / `worldbook` / `style` / `report`）；角色评估：`CORE_CHARACTERS`（5 核心）+ `MINOR_CHARACTERS`（3 次要），`CHARACTER_FIELDS`（14 字段），核心文本字段 2-gram Jaccard 相似度，数组字段深度达标率；世界书评估：`WORLDBOOK_FIELDS`（11 字段）+ P0/P1/P2 计数；风格评估：`STYLE_FIELDS`（9 字段含 emotionalResonance）+ `STRUCTURAL_STYLE_KEYS`（8）+ `AUTHOR_FINGERPRINT_KEYS`（4）+ `NARRATIVE_CONSTRAINT_KEYS`（5），`totalFields = 26` |
| 数据流 | `DeepAnalysisPanel` 调用 `deep.evaluate({ characters?, worldbook?, style? })` → `deep:evaluate` IPC → `evaluateDistillResult` 纯函数执行（不依赖 CDP / 子进程 / 网络）→ 通过 `deep:distill-progress` 与 `deep:evaluate-progress` 事件推送进度（`{ current, total }` 与 `{ round, maxRounds, metrics }`）→ 返回 `EvalResult` → 面板展示报告 |
| 关联模块 | 蒸馏模块（评估蒸馏结果）、风格模块（`StyleAnalyzer` 共用 `DEEP_STYLE_EXTRACT_PROMPT`，`parseStyleJson` 共用解析逻辑）、ContextWeaver（评估结果指导风格指纹注入） |

## 5.8 ContextWeaver

ContextWeaver 是 SillyNovel 的核心上下文编织器，将角色卡、世界书、风格卡、场景、历史消息、用户输入、临时创作指令等组装为 LLM 可消费的消息序列。采用 12 层 system 消息 + 三区架构（system 不可变前缀 + sampleText few-shot 半稳定 + history+user 追加日志），支持 token 估算与历史截断。

| 维度 | 内容 |
| --- | --- |
| 职责 | 12 层 system 消息组装、世界书关键词触发匹配、P0/P1/P2 分级注入、占位符 `{{char:XX}}` 替换、token 估算与历史截断（>32000 时保留最新 10 轮 = 20 条）、仲裁框架注入、L1/L2/L3 三层指令块、滑块档位提示词、理念传递指导层 |
| 关键文件 | `electron-main/services/ContextWeaver.ts`（主入口 `weaveContext(input): ContextWeaverOutput`）、`electron-main/services/context-weaver/system-builders.ts`（system 消息构建：`buildSceneState` / `buildCharacterInfo` / `buildL1Block` / `buildL2Block` / `buildL3Block` / `buildTempInstructions` / `buildTheaterInstructions` / `buildGuidanceLayer` / `buildAuthorFingerprintSection` / `buildStructuralStyleSection`）、`electron-main/services/context-weaver/slider-instructions.ts`（`buildSliderInstruction` 6 滑块档位提示词）、`electron-main/services/context-weaver/arbitration.ts`（`shouldInjectArbitrationFramework` / `generateArbitrationHints` + 4 个框架常量）、`electron-main/services/context-weaver/user-message.ts`（`replacePlaceholders` / `buildUserNonHistoryParts`）、`electron-main/services/context-weaver/utils.ts`（`findField` / `sortWorldbook` / `sortCharacters` / `estimateTokens` / `isTriggered` / `getAuthorFingerprint` / `getStructuralStyle` / `getNarrativeConstraint` / `buildFieldSection` + 常量 `GLOBAL_DIRECTIVE` / `L1_DIRECTIVES` / `MAX_TOKENS`） |
| 12 层 system 消息顺序 | 1. `GLOBAL_DIRECTIVE`（全局指令）→ 2. `customSystemPrefix`（用户自定义前缀，启用时）→ 3. `L1_DIRECTIVES`（L1 去 AI 指令，按 aiLevel 选择）→ 4. `styleRole.description`（风格角色描述）→ 5. `ARBITRATION_FRAMEWORK_PREAMBLE`（仲裁框架前言，触发时）→ 6. `buildL1Block`（L1 叙事约束指纹 5 字段 + 禁止元素）→ 7. `ARBITRATION_FRAMEWORK_L2_HEADER`（L2 头）→ 8. `buildL2Block`（L2 角色卡 + system 世界书条目 + 临时创作指令 + 剧场推演指令）→ 9. `ARBITRATION_FRAMEWORK_L3_HEADER`（L3 头）→ 10. `buildL3Block`（L3 技术性风格指纹 9 字段 + 结构性子风格 8 字段 + 作者思想指纹 4 字段）→ 11. `ARBITRATION_FRAMEWORK_L4_EPILOGUE`（L4 尾声）→ 12. `buildGuidanceLayer`（理念传递指导层）+ `buildSliderInstruction`（滑块档位提示词） |
| 用户消息组装 | `replacePlaceholders(userInput, input)` 替换 `{{char:XX}}` 占位符 → `buildUserNonHistoryParts(sceneState, authorNoteEntries, matchedRelations, p0Entries, userInputProcessed)` 组装非历史部分（场景状态 + author_note 世界书条目 + P0 宪法条目 + 关系网络 + 仲裁提示）→ history 作为独立消息在用户消息之前 → 用户消息合并非历史部分 |
| 数据流 | `weaveContext(input)` 入口 → 世界书 `isTriggered` 关键词匹配分类（P0/system/author_note）→ `replacePlaceholders` 替换占位符 → 按顺序拼接 12 层 system 消息 → `buildUserNonHistoryParts` 组装用户消息非历史部分 → history 作为独立消息 → `estimateTokens` 估算 token → 超 32000 时截断保留最新 20 条 → 返回 `ContextWeaverOutput`（`messages` / `triggeredEntries` / `estimatedTokens` / `metadata: { totalTokens, systemTokens, userTokens, weaverDurationMs }`） |
| 关联模块 | 所有创作类模块（创作/剧场/续写/仿写/分支生成/智能排版均调用 `weaver:build` 或通过 `ai:call` / `ai:call-stream` 间接调用）、风格模块（四层指纹）、世界书模块（触发匹配）、角色模块（`buildCharacterInfo` 深度字段优先） |

## 5.9 Crash Recovery

Crash Recovery 模块通过 5 秒间隔的 localStorage 快照机制，在应用崩溃或异常关闭后恢复未保存的编辑内容，独立于 3 秒防抖 DB 自动保存。

| 维度 | 内容 |
| --- | --- |
| 职责 | 5 秒间隔 localStorage 快照、崩溃后恢复、快照清除、项目归属校验 |
| 关键文件 | `src/stores/writing.ts`（`startCrashRecoverySnapshot` / `stopCrashRecoverySnapshot` / `clearCrashRecoverySnapshot` / `getCrashRecoverySnapshot` 导出函数 + `restoreFromSnapshot` action）、`src/components/EditorSurface.vue`（启动/停止快照定时器 + 启动时检测快照并提示恢复） |
| 关键函数 | `startCrashRecoverySnapshot(getEditorContent, getChapterId, getCurrentProjectId)` 启动 5 秒 `setInterval`，写入 `localStorage['crashRecovery:snapshot']`（含 `content` / `chapterId` / `currentProjectId` / `timestamp`）；`stopCrashRecoverySnapshot()` 清除定时器；`clearCrashRecoverySnapshot()` 删除快照（用户主动放弃或成功恢复后调用）；`getCrashRecoverySnapshot()` 读取快照（解析失败返回 null）；`restoreFromSnapshot(snapshot)` 恢复：写入 `editorContent` → 设置 `currentChapter` → 若 `currentProjectId` 不同则切换项目 → 立即 `autoSave` 落盘 |
| 数据流 | `EditorSurface` `onMounted` 启动快照定时器 → 每 5 秒 `localStorage.setItem` → 应用崩溃 → 下次启动 `EditorSurface` `onMounted` 调用 `getCrashRecoverySnapshot` → 检测到快照 → 弹出确认对话框 → 用户确认 → `restoreFromSnapshot` 恢复 + `autoSave` → `clearCrashRecoverySnapshot` 清除 |
| 关联模块 | writing 模块（`editorContent` / `currentChapterId` / `currentProjectId` / `autoSave`）、projectContext 模块（`setCurrentChapter` / `setCurrentProject`） |

# 6. IPC 通道完整清单

SillyNovel 共有 96 个 IPC 通道（含 `db:query` 仅开发环境），按 16 个模块分组如下。所有 handler 通过 `electron-main/ipc-utils.ts` 的 `withErrorHandler(handler, code)` 包裹，统一异常处理与中文错误映射。事件型通道（主进程 → 渲染进程推送）与 preload API 命名空间见本章末尾。

## 6.1 ai 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `ai:call` | `payload: { type: AiTaskType; input: ContextWeaverInput; maxTokens?: number }` | `Promise<{ success; text?; originalText?; changed?; error?; taskId: string }>` | 非流式 LLM 调用，经 ContextWeaver 编织 + AiPolisher L3 后处理（aiLevel 非 'off' 时），入参校验失败返回 `taskId: ''` |
| `ai:call-stream` | `payload: { type: AiTaskType; input: ContextWeaverInput; maxTokens?: number }` | `Promise<{ success; taskId: string }>` | 流式 LLM 调用，返回 taskId 后通过 `ai:stream-chunk` / `ai:stream-done` / `ai:stream-error` 事件推送结果，入参校验失败返回 `taskId: ''` |
| `ai:cancel` | `taskId: string` | `Promise<{ success; error? }>` | 取消指定 taskId 的流式调用，通过 `abortControllers` 映射 abort |
| `ai:analyze-writing` | `projectId: string, chapterId: string` | `Promise<{ success; conflicts?; deviations?; error? }>` | AI 写作建议，分析当前章节剧情矛盾与角色偏离 |
| `weaver:build` | `input: ContextWeaverInput` | `Promise<{ messages; triggeredEntries; estimatedTokens; metadata?; success?; error? }>` | 调试用，直接调用 ContextWeaver 编织上下文，返回消息序列与触发条目 |

## 6.2 character 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `character:load` | `id: string` | `Promise<{ success; data?; error? }>` | 按 ID 加载单个角色（含字段组和关系） |
| `character:create` | `options?: { name?; role?; projectId? }` | `Promise<{ success; id?; error? }>` | 创建空角色卡，生成新 ID，role 白名单校验（protagonist/supporting/antagonist/group），缺失时默认 'supporting' |
| `character:update-field` | `data: { characterId; fieldKey; content?; preview?; dialogues? }` | `Promise<{ success; error? }>` | 单字段更新（更新 `character_fields` 表指定 `field_key` 的 content） |
| `character:save-dialogue-example` | `data: { characterId; speaker; text }` | `Promise<{ success; error? }>` | 保存对话示例到角色卡（写入 type='dialogue' 字段） |
| `character:distill` | `text: string, selectedModel?: string, projectId?: string` | `Promise<{ success; result?: CharacterCard[]; error? }>` | 废弃兼容通道，转发到 `distill:run`（mode='character'） |

## 6.3 worldbook 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `worldbook:relation-list` | `projectId?: string` | `Promise<WorldbookRelation[]>` | 查询 P2 关系网络列表（直接返回数组） |
| `worldbook:relation-create` | `relation: WorldbookRelation` | `Promise<{ success; id?; error? }>` | 创建关系网络条目 |
| `worldbook:relation-update` | `relation: WorldbookRelation` | `Promise<{ success; error? }>` | 更新关系网络条目 |
| `worldbook:relation-delete` | `id: string` | `Promise<{ success; error? }>` | 删除关系网络条目 |
| `worldbook:load-entry` | `id: string` | `Promise<{ success; data?; error? }>` | 按 ID 加载单个世界书条目 |
| `worldbook:create-entry` | `options?: { title?; projectId?; priority? }` | `Promise<{ success; id?; error? }>` | 创建空世界书条目 |
| `worldbook:extract-from-text` | `data: { text; projectId? }` | `Promise<{ success; entries?; count?; error? }>` | AI 提取世界书（调用 LLM + 解析 JSON + 批量插入） |
| `worldbook:export` | `options?: { projectId?; filePath? }` | `Promise<{ success; count?; filePath?; error? }>` | 导出世界书为 JSON 文件 |

## 6.4 chapter 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `chapter:load` | `chapterId: string` | `Promise<{ success; data?: ChapterRow; error? }>` | 按 chapterId 加载章节内容 |
| `chapter:close` | `chapterId: string` | `Promise<{ success; error? }>` | 关闭章节（释放资源，当前为 no-op） |

## 6.5 style 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `style:list` | `projectId?: string` | `Promise<StyleCard[]>` | 查询风格卡列表（按项目过滤） |
| `style:save` | `card: StyleCard` | `Promise<{ success; id?; error? }>` | 保存风格卡（UPSERT 到 `style_roles` 表） |
| `style:delete` | `id: string` | `Promise<{ success; error? }>` | 删除风格卡（软删除） |
| `style:apply` | `id: string` | `Promise<{ success; error? }>` | 应用风格卡（设置为激活） |
| `style:get-active` | 无 | `Promise<{ success; activeStyleId; error? }>` | 读取持久化的 activeStyleId |
| `style:set-active-for-project` | `projectId: string, styleId: string \| null` | `Promise<{ success; error? }>` | 按项目持久化激活风格卡（写入 `projects.active_style_id`） |
| `style:get-active-for-project` | `projectId: string` | `Promise<{ success; activeStyleId; error? }>` | 读取指定项目的激活风格卡 ID |
| `style:update-config` | `{ styleId; config: Partial<StyleConfig> }` | `Promise<{ success; error? }>` | 更新风格卡配置 |
| `style:adopt-branch` | `{ branchId; resultId? }` | `Promise<{ success; error? }>` | 采纳分支 |
| `style:adopt-result` | `result: string, chapterId?: string` | `Promise<{ success; error? }>` | 采纳结果 |
| `style:load-history` | `{ historyId?; limit?; styleId? }` | `Promise<{ success; data?; error? }>` | 加载风格历史 |
| `style:import` | `{ filePath; projectId }` | `Promise<{ success; id?; error? }>` | 从 JSON 文件导入风格卡（UPSERT） |
| `style:export` | `{ styleId; filePath }` | `Promise<{ success; error? }>` | 导出风格卡到 JSON 文件 |
| `style:analyze` | `text: string` | `Promise<{ success; fingerprint?; structuralStyle?; authorFingerprint?; narrativeConstraint?; error? }>` | LLM 分析文本写作风格，返回四层风格指纹 |
| `style:generate-from-text` | `text: string, name?: string` | `Promise<{ success; styleCard?; error? }>` | 从文本自动生成完整风格卡（分析风格 + 生成描述 + 保存到 DB） |
| `preset:list` | `projectId: string` | `Promise<PresetCard[]>` | 查询创作预设方案列表 |
| `preset:save` | `card: PresetCard` | `Promise<{ success; id?; error? }>` | 保存预设方案 |
| `preset:delete` | `id: string` | `Promise<{ success; error? }>` | 删除预设方案 |

## 6.6 theater 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `theater:send` | `payload: { messages; worldbookEntries; worldbookRelations?; theaterControls?; tempCreationInstructions?; freeCreationInstruction?; forbiddenElements?; forcedWorldbookEntryIds?; rewriteSourceText?; contextText?; activeCharacters; sceneContext; styleRole?; aiLevel?; placeholders?; mode?; userInput; projectId?; chapterId? }` | `Promise<{ success; response?; triggeredEntries?; error? }>` | 剧场推演，调用 ContextWeaver + LLM + AiPolisher 处理 |
| `theater:save-dialogue-example` | `data: { characterId; speaker; text }` | `Promise<{ success; error? }>` | 保存对话示例到角色卡 |
| `theater:insert-to-editor` | `data: { text; chapterId }` | `Promise<{ success; error? }>` | 插入对话到当前章节正文 |
| `theater:clear-history` | `projectId: string` | `Promise<{ success; error? }>` | 清空对话历史 |
| `theater:load-messages` | `{ chapterId }` | `Promise<{ success; messages; error? }>` | 加载剧场消息 |
| `theater:insert-all` | `{ messageIds; chapterId }` | `Promise<{ success; count?; error? }>` | 批量插入消息到章节 |
| `theater:update-scene` | `{ chapterId; scene: SceneContext }` | `Promise<{ success; error? }>` | 更新场景状态（持久化到 `chapters.tags` 的 `__scene__:` 标记） |
| `theater:add-character` | `{ chapterId; characterId }` | `Promise<{ success; presentCharacters?; error? }>` | 添加在场角色 |

## 6.7 distill 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `distill:run` | `text: string, options?: { mode?; selectedModel?; humanityLevel?; projectId? } \| string` | `Promise<{ success; mode; result?: DistillResult; error? }>` | 启动蒸馏任务，创建 DistillWorker，进度通过 `distill:progress` 事件推送 |
| `distill:cancel` | 无 | `Promise<{ success; cancelled?; error? }>` | 主动取消在途蒸馏任务（fire-and-forget） |
| `deep:evaluate` | `params: { characters?; worldbook?; style? }` | `Promise<{ success; report?; rounds; passed; characters?; worldbook?; style?; error? }>` | 深度分析评估，与黄金标准比对，进度通过 `deep:distill-progress` / `deep:evaluate-progress` 事件推送 |

## 6.8 project 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `project:switch` | `projectId: string` | `Promise<{ success; error? }>` | 切换当前项目（更新 ConfigStore 的 `lastOpenedProjectId`） |
| `project:create` | `data: { name; path?; targetWordCount? }` | `Promise<{ success; id?; chapterId?; error? }>` | 创建新项目（INSERT + 同时创建默认卷和第一章） |
| `project:open` | `projectId?: string` | `Promise<{ success; id?; error? }>` | 打开项目（同 switch，可触发文件选择对话框） |
| `project:delete` | `projectId: string` | `Promise<{ success; error? }>` | 删除项目（软删除，可从回收站恢复） |
| `project:stats` | `projectId: string` | `Promise<{ success; stats?; error? }>` | 查询项目统计数据（字数/章节/角色/世界书/风格/剧场/估算大小） |
| `project:export` | `projectId: string, options?: { mode?: 'default' \| 'custom' }` | `Promise<{ success; path?; mode?; error?; code? }>` | 导出项目为 `.sillynovel`（ZIP）文件 |
| `project:import` | `filePath: string` | `Promise<{ success; conflict?; projectId?; projectName?; error? }>` | 读取 `.sillynovel` 文件，校验并返回冲突状态 |
| `project:import-confirm` | `filePath: string, strategy: 'overwrite' \| 'new'` | `Promise<{ success; projectId?; error? }>` | 确认导入，执行事务化导入 |

## 6.9 search 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `search:open` | 无 | `Promise<{ success; error? }>` | 打开全局搜索 overlay（通知前端） |
| `search:query` | `query: string, projectId?: string` | `Promise<{ success; results: Array<{ type; id; title; preview; route }>; error? }>` | 执行搜索，返回聚合结果（可选 projectId 限定） |

## 6.10 shortcut 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `shortcut:register` | `accelerator: string` | `Promise<{ success; error? }>` | 注册全局快捷键，触发时通过 `shortcut:triggered` 事件通知前端 |
| `shortcut:unregister` | `accelerator: string` | `Promise<{ success; error? }>` | 注销快捷键 |

## 6.11 settings 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `settings:get` | `key: string` | `Promise<unknown>` | 读取配置项 |
| `settings:set` | `key: string, value: unknown` | `Promise<{ success; error? }>` | 写入配置项 |

## 6.12 db 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `db:query` | `sql: string, params?: (string \| number \| null)[]` | `Promise<unknown>` | 数据库查询（仅开发环境暴露） |
| `db:character:list` | `projectId?: string` | `Promise<CharacterCard[]>` | 查询角色列表（含字段组和关系，批量 JOIN 消除 N+1） |
| `db:character:save` | `character: CharacterCard` | `Promise<{ success; id?; error? }>` | 保存角色（事务内 UPSERT + 重建字段组/关系 + 联动世界书） |
| `db:character:delete` | `id: string` | `Promise<{ success; error? }>` | 删除角色（软删除 + 关联世界书条目软删除） |
| `db:character:export` | `id: string` | `Promise<unknown>` | 导出角色为 JSON |
| `db:character:import` | `data: CharacterCard` | `Promise<{ success; error? }>` | 导入角色 JSON |
| `db:worldbook:list` | `projectId?: string` | `Promise<WorldbookEntry[]>` | 查询世界书条目列表（按项目过滤） |
| `db:worldbook:save` | `entry: WorldbookEntry` | `Promise<{ success; error? }>` | 保存世界书条目 |
| `db:worldbook:delete` | `id: string` | `Promise<{ success; error? }>` | 删除世界书条目（软删除） |
| `db:chapter:list` | `params?: { volumeId?; projectId? }` | `Promise<ChapterRow[]>` | 查询章节列表 |
| `db:chapter:save` | `chapter: Record<string, unknown>` | `Promise<{ success; error? }>` | 保存章节 |
| `db:chapter:delete` | `id: string` | `Promise<{ success; error? }>` | 删除章节（软删除） |
| `db:chapter:get` | `id: string` | `Promise<ChapterRow \| null>` | 按 ID 查询单个章节 |
| `db:project:list` | 无 | `Promise<ProjectRow[]>` | 查询项目列表（含软删除过滤） |
| `db:project:get` | `id: string` | `Promise<ProjectRow \| null>` | 按 ID 查询项目 |
| `db:project:save` | `project: Record<string, unknown>` | `Promise<{ success; error? }>` | 保存项目 |
| `db:project:current` | 无 | `Promise<ProjectRow \| null>` | 获取当前项目（按 `lastOpenedProjectId`） |
| `db:chat-history:list` | `projectId: string, limit?: number, offset?: number` | `Promise<ChatMessageRow[]>` | 查询聊天历史（支持分页） |
| `db:chat-history:save` | `msg: Record<string, unknown>` | `Promise<{ success; error? }>` | 保存聊天消息 |
| `db:chat-history:clear` | `projectId: string` | `Promise<{ success; error? }>` | 清空项目聊天历史 |

## 6.13 log 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `log:write` | `data: { level; module; message; stack? }` | `Promise<{ success; error? }>` | 前端写入日志（根据 level 调用对应 logger 方法） |

## 6.14 app 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `app:version` | 无 | `Promise<string>` | 获取应用版本 |
| `app:get-user-data-path` | 无 | `Promise<{ success; path?; error? }>` | 获取 `app.getPath('userData')` |
| `dialog:open` | `options: Electron.OpenDialogOptions` | `Promise<Electron.OpenDialogReturnValue>` | 打开文件选择对话框 |
| `dialog:save` | `options: Electron.SaveDialogOptions` | `Promise<Electron.SaveDialogReturnValue>` | 打开保存文件对话框 |
| `window:minimize` | 无 | `Promise<void>` | 最小化窗口 |
| `window:maximize` | 无 | `Promise<void>` | 最大化/还原窗口 |
| `window:close` | 无 | `Promise<void>` | 关闭窗口（触发 `window:check-dirty` 脏数据检查流程） |

## 6.15 trash 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `trash:list` | `type: string, projectId?: string` | `Promise<{ success; items; error? }>` | 按类型查询已软删除的实体（character/worldbook/style/chapter/project，可选 projectId 限定） |
| `trash:restore` | `data: { type; id }` | `Promise<{ success; error? }>` | 按 ID 恢复已软删除的实体（角色恢复时同时恢复关联的 `char-wb-*` 世界书条目） |

## 6.16 export 模块

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `export:error-report` | `options?: { filePath? }` | `Promise<{ success; filePath?; error?; code? }>` | 打包日志 + DB 快照为 ZIP 文件（脱敏后让用户选择保存路径），含 `system-info.json` / `config.json` / `database.json` / `logs/` |

## 6.17 creation 模块（补充）

| 通道名 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `creation:save-draft` | `projectId: string, draft: CreationDraft` | `Promise<{ success; error? }>` | 保存项目的创作草稿（写入 `projects.creation_draft_json`） |
| `creation:load-draft` | `projectId: string` | `Promise<{ success; draft?: CreationDraft \| null; error? }>` | 加载项目的创作草稿 |

## 6.18 事件型通道（主进程 → 渲染进程推送）

事件型通道由主进程通过 `safeSend(sender, channel, ...args)` 推送，渲染进程通过 `ipcRenderer.on` 监听，preload 封装为 `onXxx` 方法返回取消监听函数。

| 通道名 | 推送时机 | payload | preload 监听方法 |
| --- | --- | --- | --- |
| `ai:stream-chunk` | LLM 流式生成每个 chunk | `{ taskId; chunk }` | `ai.onStreamChunk` |
| `ai:stream-done` | LLM 流式生成完成 | `{ taskId; fullText; originalText?; changed? }` | `ai.onStreamDone` |
| `ai:stream-error` | LLM 流式生成出错 | `{ taskId; error }` | `ai.onStreamError` |
| `ai:stream-progress` | LLM 流式生成进度 | `{ taskId; progress; total?; stage? }` | `ai.onStreamProgress` |
| `ai:truncated` | LLM 因 max_tokens 截断 | `{ taskId }` | `ai.onTruncated` |
| `ai:error` | LLM 调用出错（旧事件，向后兼容） | `{ taskId; error }` | `ai.onStreamError`（同时监听） |
| `worldbook:triggered` | AI 调用触发世界书条目 | `entryIds: string[]` | `onWorldbookTriggered`（顶层函数） |
| `shortcut:triggered` | 全局快捷键触发 | `accelerator: string` | `shortcut.onTriggered` |
| `search:open` | 主进程通知打开搜索 overlay | 无 | `search.onOpen` |
| `window:check-dirty` | 窗口关闭前询问脏数据 | 无 | `window.onCheckDirty`（回调返回 `'close' \| 'save' \| 'cancel'`，通过 `window:check-dirty-reply` 回复） |
| `distill:progress` | 蒸馏阶段进度 | `{ stage; percent; message }` | `distill.onProgress` |
| `deep:distill-progress` | 深度分析蒸馏进度 | `{ current; total }` | `deep.onDistillProgress` |
| `deep:evaluate-progress` | 深度分析评估进度 | `{ round; maxRounds; metrics }` | `deep.onEvaluateProgress` |

## 6.19 preload API 命名空间

preload 通过 `contextBridge.exposeInMainWorld('silly', api)` 暴露以下命名空间到渲染进程 `window.silly`：

| 命名空间 | 包含方法 | 对应 IPC 通道前缀 |
| --- | --- | --- |
| `silly.settings` | `get` / `set` | `settings:*` |
| `silly.db` | `query`(dev only) / `character` / `worldbook` / `chapter` / `project` / `chatHistory` 子命名空间 | `db:*` |
| `silly.distill` | `run` / `cancel` / `onProgress` | `distill:*` |
| `silly.deep` | `evaluate` / `onDistillProgress` / `onEvaluateProgress` | `deep:*` |
| `silly.preset` | `list` / `save` / `delete` | `preset:*` |
| `silly.export` | `errorReport` | `export:*` |
| `silly.dialog` | `showOpenDialog` / `showSaveDialog` | `dialog:*` |
| `silly.window` | `minimize` / `maximize` / `close` / `onCheckDirty` | `window:*` |
| `silly.app` | `getVersion` / `getUserDataPath` | `app:*` |
| `silly.ai` | `call` / `callStream` / `cancel` / `analyzeWriting` / `onStreamChunk` / `onStreamDone` / `onStreamError` / `onStreamProgress` / `onTruncated` | `ai:*` |
| `silly.weaver` | `build` | `weaver:*` |
| `silly.style` | `list` / `save` / `delete` / `apply` / `getActive` / `setActiveForProject` / `getActiveForProject` / `updateConfig` / `adoptBranch` / `adoptResult` / `loadHistory` / `import` / `export` / `analyze` / `generateFromText` | `style:*` |
| `silly.creation` | `saveDraft` / `loadDraft` | `creation:*` |
| `silly.theater` | `send` / `saveDialogueExample` / `insertToEditor` / `clearHistory` / `loadMessages` / `insertAll` / `updateScene` / `addCharacter` | `theater:*` |
| `silly.trash` | `list` / `restore` | `trash:*` |
| `silly.character` | `load` / `create` / `updateField` / `saveDialogueExample` / `distill` | `character:*` |
| `silly.chapter` | `load` / `close` | `chapter:*` |
| `silly.search` | `open` / `query` / `onOpen` | `search:*` |
| `silly.shortcut` | `register` / `unregister` / `onTriggered` | `shortcut:*` |
| `silly.project` | `switch` / `create` / `open` / `delete` / `exportProject` / `getStats` / `importProject` / `importProjectConfirm` | `project:*` |
| `silly.worldbook` | `loadEntry` / `createEntry` / `extractFromText` / `export` / `relationList` / `createRelation` / `updateRelation` / `deleteRelation` | `worldbook:*` |
| `silly.log` | `write` | `log:*` |
| `silly.onWorldbookTriggered` | 顶层函数（非命名空间） | `worldbook:triggered` 事件 |


---

# 7. 数据层完整细节

## 7.1 数据层概览

SillyNovel 数据层基于 **better-sqlite3** 同步 SQLite 驱动，所有持久化数据存储于本地 SQLite 数据库文件。数据层由三个核心组件构成：

- `electron-main/services/DatabaseService.ts` — 数据库连接服务（单例）
- `electron-main/db/MigrationService.ts` — 迁移执行服务
- `electron-main/db/migrations/001_init.sql` ~ `016_add_missing_indexes.sql` — 16 个迁移脚本

数据库共包含 **14 张业务表** + 1 张迁移元数据表（`_migrations`）+ 1 个视图（`v_project_overview`）。

### 7.1.1 表清单与软删除策略

| 序号 | 表名 | 字段数 | 软删除 | 主要用途 |
|------|------|--------|--------|----------|
| 1 | projects | 13 | ✅ | 项目主表，存储项目元数据与活跃风格卡 |
| 2 | volumes | 6 | ❌ | 卷表，硬删除（CASCADE 删除章节） |
| 3 | chapters | 11 | ✅ | 章节表，存储章节内容与字数 |
| 4 | characters | 21 | ✅ | 角色卡表，含深度人设/外貌/秘密字段 |
| 5 | character_fields | 11 | ✅ | 角色字段组表（coreSetting/dialogueExample 等 7 类） |
| 6 | character_relations | 8 | ✅ | 角色关系表，记录角色间标签与目标 |
| 7 | worldbook_entries | 19 | ✅ | 世界书条目表，含 P0/P1/P2 优先级 |
| 8 | worldbook_inject_stats | 6 | ❌ | 世界书注入统计表，硬删除 |
| 9 | style_roles | 12 | ✅ | 风格卡表，存储技术性/结构性/作者思想三层指纹 |
| 10 | generation_results | 7 | ❌ | 生成结果表，硬删除（含分支索引） |
| 11 | chat_messages | 12 | ❌ | 对话消息表（剧场模块），硬删除 |
| 12 | ai_tasks | 10 | ❌ | AI 任务表（进度跟踪），硬删除 |
| 13 | worldbook_relations | 15 | ✅ | P2 关系网络表，存储角色间互动模式 |
| 14 | presets | 9 | ✅ | 创作预设方案表（深度分析提取的预设） |

> 注：任务描述中提及 `worldbook_relations` 为硬删除，但实际 schema（迁移 009/015）中含 `is_deleted INTEGER DEFAULT 0` 与 `deleted_at INTEGER` 字段，已支持软删除。

### 7.1.2 软删除策略总结

**软删除表（含 `is_deleted INTEGER DEFAULT 0` + `deleted_at` 字段）：**

- `projects`、`chapters`、`characters`、`worldbook_entries`、`style_roles`（迁移 001 即含）
- `presets`（迁移 013 新增）
- `character_fields`、`character_relations`（迁移 014 补充）
- `worldbook_relations`（迁移 009 即含，迁移 015 修复 `deleted_at` 类型）

**硬删除表（无软删除字段，依赖 `ON DELETE CASCADE`）：**

- `volumes`、`worldbook_inject_stats`、`generation_results`、`chat_messages`、`ai_tasks`

所有 SELECT 查询均包含 `WHERE is_deleted = 0` 过滤，迁移 016 为缺失索引的 `is_deleted` 列补充索引以避免全表扫描。

## 7.2 完整 DDL（14 张表）

### 7.2.1 projects（项目表）

```sql
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,                                     -- 项目 ID（UUID）
  name TEXT NOT NULL,                                      -- 项目名称
  path TEXT NOT NULL,                                      -- 项目路径
  created_at INTEGER NOT NULL,                             -- 创建时间戳（ms）
  updated_at INTEGER NOT NULL,                             -- 更新时间戳（ms）
  word_count INTEGER DEFAULT 0,                            -- 当前字数
  target_word_count INTEGER DEFAULT 200000,                -- 目标字数（默认 20 万）
  current_chapter_id TEXT,                                 -- 当前章节 ID
  current_volume_id TEXT,                                  -- 当前卷 ID
  settings TEXT,                                           -- 项目设置（JSON）
  is_deleted INTEGER DEFAULT 0,                            -- 软删除标记（0=未删除）
  deleted_at INTEGER,                                      -- 删除时间戳
  active_style_id TEXT,                                    -- 当前激活的风格卡 ID（迁移 007）
  creation_draft_json TEXT                                 -- 创作模块草稿（迁移 012）
);
```

### 7.2.2 volumes（卷表）

```sql
CREATE TABLE IF NOT EXISTS volumes (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,                                -- 所属项目 ID
  title TEXT NOT NULL,                                     -- 卷标题
  "order" INTEGER NOT NULL,                                -- 卷排序
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

### 7.2.3 chapters（章节表）

```sql
CREATE TABLE IF NOT EXISTS chapters (
  id TEXT PRIMARY KEY,
  volume_id TEXT NOT NULL,                                 -- 所属卷 ID
  title TEXT NOT NULL,                                     -- 章节标题
  content TEXT DEFAULT '',                                 -- 章节正文
  word_count INTEGER DEFAULT 0,                            -- 章节字数
  "order" INTEGER NOT NULL,                                -- 章节排序
  tags TEXT,                                               -- 章节标签（JSON 数组）
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,                            -- 软删除标记
  deleted_at INTEGER,
  FOREIGN KEY (volume_id) REFERENCES volumes(id) ON DELETE CASCADE
);
```

### 7.2.4 characters（角色卡表）

```sql
CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,                                      -- 角色名
  avatar_text TEXT DEFAULT '',                             -- 头像文本（首字/emoji）
  role TEXT NOT NULL,                                      -- 角色类型（自由文本，迁移 002 移除 CHECK 约束）
  keywords TEXT,                                           -- 关键词（JSON 数组）
  tags TEXT,                                               -- 标签（JSON 数组）
  source_text TEXT,                                        -- 蒸馏源文本
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  secrets_json TEXT,                                       -- 秘密列表 JSON（迁移 005）
  scene_slices_json TEXT,                                  -- 情境切片 JSON（迁移 005）
  ambiguities_json TEXT,                                   -- 不确定性 JSON（迁移 005）
  alias TEXT,                                              -- 别名（迁移 006）
  core_persona TEXT,                                       -- 核心人设（迁移 006）
  hidden_persona TEXT,                                     -- 隐藏人设（迁移 006）
  real_persona TEXT,                                       -- 真实人设（迁移 006）
  thought_fragment TEXT,                                   -- 思想碎片（迁移 006）
  reaction_pattern TEXT,                                   -- 反应模式（迁移 006）
  appearance_json TEXT,                                    -- 结构化外貌 JSON（迁移 006）
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

### 7.2.5 character_fields（角色字段组表）

```sql
CREATE TABLE IF NOT EXISTS character_fields (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL,
  field_key TEXT NOT NULL CHECK(field_key IN (
    'coreSetting', 'dialogueExample', 'narrativeStyle',
    'appearance', 'background', 'secret', 'formOfAddress'
  )),                                                     -- 字段键（7 类，迁移 004 添加 formOfAddress）
  label TEXT NOT NULL,                                     -- 字段显示标签
  preview TEXT,                                            -- 预览文本
  content TEXT DEFAULT '',                                 -- 字段内容
  type TEXT NOT NULL CHECK(type IN ('text', 'dialogue')),  -- 字段类型
  dialogues TEXT,                                          -- 对话数组 JSON（type=dialogue 时）
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,                            -- 迁移 014 添加
  deleted_at INTEGER,                                      -- 迁移 014 添加
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  UNIQUE(character_id, field_key)
);
```

### 7.2.6 character_relations（角色关系表）

```sql
CREATE TABLE IF NOT EXISTS character_relations (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL,                              -- 主体角色 ID
  target_id TEXT NOT NULL,                                 -- 目标角色 ID
  target_name TEXT NOT NULL,                               -- 目标角色名（冗余）
  label TEXT NOT NULL,                                     -- 关系标签（如"师徒"/"恋人"）
  target_role TEXT NOT NULL,                               -- 目标角色类型
  created_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,                            -- 迁移 014 添加
  deleted_at INTEGER,                                      -- 迁移 014 添加
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  FOREIGN KEY (target_id) REFERENCES characters(id) ON DELETE CASCADE
);
```

### 7.2.7 worldbook_entries（世界书条目表）

```sql
CREATE TABLE IF NOT EXISTS worldbook_entries (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL,                                     -- 条目标题
  priority TEXT NOT NULL CHECK(priority IN ('p0', 'p1', 'p2')),  -- 三级优先级
  inject_pos TEXT NOT NULL CHECK(inject_pos IN ('system', 'author_note')),  -- 注入位置
  scope TEXT NOT NULL CHECK(scope IN ('global', 'chapters')),  -- 作用范围
  scope_chapters TEXT,                                     -- 作用章节列表 JSON
  keywords TEXT,                                           -- 触发关键词 JSON 数组
  content TEXT DEFAULT '',                                 -- 条目内容
  triggered INTEGER DEFAULT 0,                             -- 是否触发标记
  group_label TEXT,                                        -- 分组标签
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  atmosphere TEXT,                                         -- 氛围（迁移 005）
  function TEXT,                                           -- 叙事功能（迁移 005）
  metaphor TEXT,                                           -- 隐喻（迁移 005）
  scene_tag TEXT,                                          -- 场景标签（迁移 009，P1 触发用）
  trigger_behaviors TEXT,                                  -- 触发行为列表 JSON（迁移 009）
  typical_behavior TEXT,                                   -- 典型行为（迁移 009）
  civilization_logic TEXT,                                 -- 文明逻辑（迁移 006）
  conflict_tags TEXT,                                      -- 冲突标签 JSON（迁移 010，裁决链用）
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

### 7.2.8 worldbook_inject_stats（世界书注入统计表）

```sql
CREATE TABLE IF NOT EXISTS worldbook_inject_stats (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  chapter_title TEXT NOT NULL,
  count INTEGER DEFAULT 0,                                 -- 注入次数
  last_injected_at INTEGER NOT NULL,                       -- 最后注入时间戳
  FOREIGN KEY (entry_id) REFERENCES worldbook_entries(id) ON DELETE CASCADE,
  UNIQUE(entry_id, chapter_id)
);
```

### 7.2.9 style_roles（风格卡表）

```sql
CREATE TABLE IF NOT EXISTS style_roles (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,                                      -- 风格卡名称
  description TEXT DEFAULT '',                             -- 风格描述（注入 system 第 4 层）
  config TEXT,                                             -- 风格配置 JSON
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  style_fingerprint_json TEXT,                             -- 技术性风格指纹 JSON（迁移 005）
  structural_style_json TEXT,                              -- 结构性子风格 JSON（迁移 008）
  author_fingerprint_json TEXT,                            -- 作者思想指纹 JSON（迁移 008）
  narrative_constraint_json TEXT,                          -- 叙事约束指纹 JSON（迁移 011）
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

### 7.2.10 generation_results（生成结果表）

```sql
CREATE TABLE IF NOT EXISTS generation_results (
  id TEXT PRIMARY KEY,
  style_id TEXT NOT NULL,
  input TEXT NOT NULL,                                     -- 输入文本
  output TEXT,                                             -- 主输出
  branches TEXT,                                           -- 分支输出 JSON 数组
  adopted_branch_index INTEGER DEFAULT -1,                 -- 采纳的分支索引（-1=未采纳）
  created_at INTEGER NOT NULL,
  FOREIGN KEY (style_id) REFERENCES style_roles(id) ON DELETE CASCADE
);
```

### 7.2.11 chat_messages（对话消息表）

```sql
CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  chapter_id TEXT NOT NULL,                                -- 关联章节（剧场场景）
  type TEXT NOT NULL CHECK(type IN ('system', 'author', 'character', 'god')),  -- 消息类型
  speaker TEXT,                                            -- 发言者名称
  speaker_id TEXT,                                         -- 发言者角色 ID
  text TEXT NOT NULL,                                      -- 消息文本
  timestamp INTEGER NOT NULL,
  insertable INTEGER DEFAULT 0,                            -- 是否可插入正文
  inserted INTEGER DEFAULT 0,                              -- 是否已插入正文
  char_class TEXT,                                         -- 角色分类
  tokens INTEGER,                                          -- token 数估算
  FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
);
```

### 7.2.12 ai_tasks（AI 任务表）

```sql
CREATE TABLE IF NOT EXISTS ai_tasks (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK(type IN (
    'continue-write', 'rewrite', 'ask-character', 'chat',
    'generate', 'distill', 'create'                        -- 迁移 003 添加 'create'
  )),
  status TEXT NOT NULL CHECK(status IN (
    'pending', 'running', 'completed', 'failed', 'cancelled'
  )),
  progress INTEGER DEFAULT 0,                              -- 进度 0-100
  progress_text TEXT,
  result TEXT,
  error TEXT,
  started_at INTEGER NOT NULL,
  completed_at INTEGER
);
```

### 7.2.13 worldbook_relations（P2 关系网络表）

```sql
CREATE TABLE IF NOT EXISTS worldbook_relations (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  char_a_id TEXT NOT NULL,                                 -- 角色 A ID
  char_b_id TEXT NOT NULL,                                 -- 角色 B ID
  char_a_name TEXT NOT NULL,
  char_b_name TEXT NOT NULL,
  public_pattern TEXT DEFAULT '',                          -- 公众场合互动模式
  private_pattern TEXT DEFAULT '',                         -- 私下场合互动模式
  inertia_action TEXT DEFAULT '',                          -- 历史惯性动作
  keywords TEXT DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,                                      -- 迁移 015 由 TEXT 修复为 INTEGER
  conflict_tags TEXT,                                      -- 冲突标签（迁移 010 添加）
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

### 7.2.14 presets（创作预设方案表）

```sql
CREATE TABLE IF NOT EXISTS presets (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  control_items_json TEXT NOT NULL,                        -- 控制项 JSON（19 个高阶控制项）
  source TEXT DEFAULT 'distill',                           -- 来源（distill=蒸馏 / manual=手动）
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

### 7.2.15 视图：v_project_overview

```sql
CREATE VIEW IF NOT EXISTS v_project_overview AS
SELECT
  p.id, p.name, p.path, p.word_count, p.target_word_count,
  p.created_at, p.updated_at,
  (SELECT COUNT(*) FROM characters WHERE project_id = p.id AND is_deleted = 0) AS character_count,
  (SELECT COUNT(*) FROM worldbook_entries WHERE project_id = p.id AND is_deleted = 0) AS worldbook_count,
  (SELECT COUNT(*) FROM style_roles WHERE project_id = p.id AND is_deleted = 0) AS style_count
FROM projects p
WHERE p.is_deleted = 0;
```

## 7.3 16 个迁移脚本变更摘要

| 序号 | 迁移文件 | 变更内容摘要 |
|------|----------|--------------|
| 001 | `001_init.sql` | 初始化 12 张表（projects/volumes/chapters/characters/character_fields/character_relations/worldbook_entries/worldbook_inject_stats/style_roles/generation_results/chat_messages/ai_tasks）+ 11 个索引 + v_project_overview 视图 |
| 002 | `002_remove_role_check.sql` | 移除 `characters.role` 的 CHECK 约束（原限制为 protagonist/supporting/antagonist），改为自由文本。文件曾被截断为 "-- B"，实际未执行 |
| 003a | `003_add_create_to_ai_tasks_type.sql` | 扩展 `ai_tasks.type` CHECK 约束，新增 `'create'` 值（creation store 使用） |
| 003b | `003_remove_role_check_retry.sql` | 002 的重试版本，确保旧数据库的 characters.role CHECK 约束被实际移除 |
| 004 | `004_add_formOfAddress_field.sql` | 扩展 `character_fields.field_key` CHECK 约束，添加 `'formOfAddress'`（称呼字段） |
| 005 | `005_add_deep_style_fields.sql` | 深度风格引擎字段：characters 表加 `secrets_json`/`scene_slices_json`/`ambiguities_json`；worldbook_entries 加 `atmosphere`/`function`/`metaphor`；style_roles 加 `style_fingerprint_json` |
| 006 | `006_add_deep_asset_fields.sql` | 深度资产字段：characters 加 `alias`/`core_persona`/`hidden_persona`/`real_persona`/`thought_fragment`/`reaction_pattern`/`appearance_json`；worldbook_entries 加 `civilization_logic` |
| 007 | `007_add_active_style_id.sql` | projects 表加 `active_style_id` 列，实现风格激活按项目持久化 |
| 008 | `008_add_structural_and_author_fingerprints.sql` | style_roles 加 `structural_style_json`（8 字段结构性子风格）与 `author_fingerprint_json`（4 字段作者思想指纹） |
| 009 | `009_worldbook_three_tier.sql` | 世界书三级记忆架构：worldbook_entries 加 `scene_tag`/`trigger_behaviors`/`typical_behavior`；新建 `worldbook_relations` 表（P2 关系网络）+ 3 个索引 |
| 010 | `010_add_conflict_tags.sql` | worldbook_entries 与 worldbook_relations 加 `conflict_tags` 列，供裁决链冲突检测 |
| 011 | `011_add_narrative_constraint_fingerprint.sql` | style_roles 加 `narrative_constraint_json`（叙事约束指纹 5 字段） |
| 012 | `012_add_creation_draft.sql` | projects 加 `creation_draft_json` 列，持久化创作模块草稿状态 |
| 013 | `013_add_presets_table.sql` | 新建 `presets` 表（创作预设方案）+ idx_presets_project_id 索引 |
| 014 | `014_add_is_deleted_to_character_sub_tables.sql` | character_fields 与 character_relations 补充 `is_deleted`/`deleted_at` 列 + 2 个索引 |
| 015 | `015_fix_worldbook_relations_deleted_at_type.sql` | 修复 worldbook_relations.deleted_at 类型由 TEXT 改为 INTEGER，通过"新建表→复制数据→DROP→RENAME"流程重建 |
| 016 | `016_add_missing_indexes.sql` | 为 5 张表的 `is_deleted` 列补充索引（worldbook_entries/characters/style_roles/projects/chapters） |

## 7.4 索引清单

### 7.4.1 主键索引（隐式）

所有 14 张表均以 `id TEXT PRIMARY KEY` 为主键，自动创建主键索引。

### 7.4.2 显式索引

| 索引名 | 表 | 字段 | 来源迁移 |
|--------|----|------|----------|
| idx_volumes_project_id | volumes | project_id | 001 |
| idx_chapters_volume_id | chapters | volume_id | 001 |
| idx_chapters_updated_at | chapters | updated_at | 001 |
| idx_characters_project_id | characters | project_id | 001 |
| idx_character_fields_character_id | character_fields | character_id | 001 |
| idx_worldbook_entries_project_id | worldbook_entries | project_id | 001 |
| idx_worldbook_entries_priority | worldbook_entries | priority | 001 |
| idx_worldbook_inject_stats_entry_id | worldbook_inject_stats | entry_id | 001 |
| idx_style_roles_project_id | style_roles | project_id | 001 |
| idx_chat_messages_chapter_id | chat_messages | chapter_id | 001 |
| idx_ai_tasks_status | ai_tasks | status | 001 |
| idx_characters_is_deleted | characters | is_deleted | 002/016 |
| idx_worldbook_relations_project_id | worldbook_relations | project_id | 009 |
| idx_worldbook_relations_char_a | worldbook_relations | char_a_id | 009 |
| idx_worldbook_relations_char_b | worldbook_relations | char_b_id | 009 |
| idx_presets_project_id | presets | project_id | 013 |
| idx_character_fields_is_deleted | character_fields | is_deleted | 014 |
| idx_character_relations_is_deleted | character_relations | is_deleted | 014 |
| idx_worldbook_entries_is_deleted | worldbook_entries | is_deleted | 016 |
| idx_style_roles_is_deleted | style_roles | is_deleted | 016 |
| idx_projects_is_deleted | projects | is_deleted | 016 |
| idx_chapters_is_deleted | chapters | is_deleted | 016 |

## 7.5 DB 连接策略

### 7.5.1 单例模式

`DatabaseService` 通过模块级变量 `_databaseService` 实现单例：

```typescript
// electron-main/services/DatabaseService.ts
let _databaseService: DatabaseService | null = null

export function initDatabaseService(dbPath: string): DatabaseService {
  _databaseService = new DatabaseService(dbPath)
  return _databaseService
}

export function getDatabaseService(): DatabaseService {
  if (!_databaseService) {
    throw new Error('数据库服务未初始化，请重启应用')
  }
  return _databaseService
}
```

初始化时机：`main.ts` 的 `app.whenReady()` 中调用 `initDatabaseService(dbPath)`，整个应用生命周期共享一个连接。

### 7.5.2 WAL 模式与关键 pragma

```typescript
constructor(dbPath: string) {
  this.db = new Database(dbPath)
  this.db.pragma('journal_mode = WAL')      // Write-Ahead Logging，提升并发读写性能
  this.db.pragma('busy_timeout = 5000')     // 锁等待 5 秒
  this.db.pragma('foreign_keys = ON')       // 启用外键约束（CASCADE 删除）
}
```

### 7.5.3 关闭流程（WAL 检查点）

`close()` 方法在应用退出时执行 `wal_checkpoint(TRUNCATE)` 将 WAL 日志合并回主数据库文件，防止退出后残留 `.wal`/`.shm` 文件：

```typescript
close(): void {
  if (this.closed) return
  this.closed = true
  try {
    this.db.pragma('wal_checkpoint(TRUNCATE)')
    this.db.close()
  } catch (err) { ... }
}
```

### 7.5.4 SQL 参数校验

`validateSqlParams()` 在每次 query/execute 前校验 `?` 占位符数量与 params 数组长度，不匹配时记录警告日志（不抛异常，保持向后兼容）：

```typescript
function validateSqlParams(sql: string, params?: any[]): void {
  const placeholderCount = (sql.match(/\?/g) || []).length
  if (placeholderCount === 0) return
  const paramCount = Array.isArray(params) ? params.length : 0
  if (!params) {
    logger.warn('db', `SQL 包含 ${placeholderCount} 个占位符但未传入 params: ${sql}`)
  } else if (paramCount !== placeholderCount) {
    logger.warn('db', `SQL 占位符数量(${placeholderCount})与 params 数量(${paramCount})不匹配: ${sql}`)
  }
}
```

### 7.5.5 核心方法

| 方法 | 用途 |
|------|------|
| `query<T>(sql, params?)` | SELECT 多行 |
| `queryOne<T>(sql, params?)` | SELECT 单行 |
| `execute(sql, params?)` | INSERT/UPDATE/DELETE，返回 RunResult |
| `exec(sql)` | 多语句执行（迁移脚本） |
| `transaction(fn)` | better-sqlite3 原生事务包裹（自动 BEGIN/COMMIT/ROLLBACK） |
| `prepare(sql)` | 返回预编译 Statement |
| `backup(dest)` | 备份数据库到目标路径（错误报告导出用） |
| `close()` | 关闭连接（含 WAL 检查点） |

## 7.6 迁移执行机制（MigrationService）

### 7.6.1 _migrations 元数据表

```sql
CREATE TABLE IF NOT EXISTS _migrations (
  id TEXT PRIMARY KEY,           -- 迁移文件名（不含 .sql 后缀）
  executed_at INTEGER NOT NULL   -- 执行时间戳
)
```

### 7.6.2 执行流程

1. 创建 `_migrations` 表（IF NOT EXISTS）
2. 查询已执行迁移 ID 集合
3. 扫描 `migrations/` 目录，过滤 `.sql` 文件并按文件名排序
4. 对每个未执行的迁移文件：
   - 读取文件内容
   - 使用 `transaction()` 包裹 `exec(sql)` + `INSERT INTO _migrations`
   - 失败时抛错并回滚事务

### 7.6.3 迁移目录解析（打包/开发环境兼容）

```typescript
private getMigrationsDir(): string {
  const currentDir = path.dirname(fileURLToPath(import.meta.url))
  // 1. 打包后:dist-electron/db/migrations
  const bundledDir1 = path.join(currentDir, 'db', 'migrations')
  if (fs.existsSync(bundledDir1)) return bundledDir1
  // 2. 打包后备选:dist-electron/migrations
  const bundledDir2 = path.join(currentDir, 'migrations')
  if (fs.existsSync(bundledDir2)) return bundledDir2
  // 3. 开发环境:electron-main/db/migrations
  const projectRoot = path.resolve(currentDir, '..')
  return path.join(projectRoot, 'electron-main', 'db', 'migrations')
}
```

---

# 8. UI 层完整细节

## 8.1 UI 层技术栈

- **框架**：Vue 3（Composition API + `<script setup>`）
- **状态管理**：Pinia（8 个 store）
- **路由**：Vue Router 4（hash 模式，兼容 Electron `file://` 协议）
- **UI 组件库**：Naive UI（暗色主题，主题色通过 CSS 变量覆盖为 Carmine Red `#B83B3B`）
- **设计系统**：`src/styles/tokens.css`（CSS 变量驱动，含 2K 分辨率适配）
- **构建工具**：Vite + vite-plugin-electron

## 8.2 完整组件树

```
src/App.vue
├── src/providers/NaiveProvider.vue                    # Naive UI 主题 Provider
├── src/components/AppRail.vue                         # 左侧导航栏（7 个路由 + 窗口控制按钮）
├── src/components/AppStatusBar.vue                    # 底部状态栏（保存状态/AI 状态/字数进度）
└── <RouterView>                                       # 路由出口
    ├── src/views/WriterView.vue                       # /writer 写作编辑器
    │   ├── src/views/writer/ChapterTree.vue           # 章节树（左栏）
    │   ├── src/views/writer/EditorTabs.vue            # 编辑器标签页
    │   ├── src/views/writer/EditorSurface.vue         # 编辑器主表面
    │   │   └── src/views/writer/PolishComparePanel.vue     # 智能排版对比面板
    │   ├── src/views/writer/FloatingToolbar.vue       # 浮动工具栏
    │   │   └── src/views/writer/FontSettingsPopover.vue    # 字体设置弹出层
    │   ├── src/views/writer/ContextPanel.vue          # 上下文面板（右栏）
    │   │   ├── src/views/writer/BranchPanel.vue       # 分支生成面板
    │   │   └── src/views/writer/WritingSuggestionsPanel.vue # 写作建议面板
    │   ├── src/views/writer/DeepAnalysisPanel.vue     # 深度分析面板
    │   ├── src/views/writer/StyleCheckPanel.vue       # 风格检查面板
    │   └── src/views/writer/FontSettingsPopover.vue   # 字体设置（独立引用）
    ├── src/views/CreationView.vue                     # /creation 创作模块
    │   ├── src/views/creation/ControlPanel.vue        # 控制面板（19 个控制项）
    │   ├── src/views/creation/WritingPanel.vue        # 写作模式面板
    │   │   └── src/views/creation/OutputArea.vue      # 输出区
    │   ├── src/views/creation/ContinuePanel.vue       # 续写模式面板
    │   └── src/views/creation/RewritePanel.vue        # 仿写模式面板
    │       └── src/views/creation/OutputArea.vue      # 输出区（复用）
    ├── src/views/CharacterWorkshop.vue                # /characters 角色工坊
    │   ├── src/views/characters/CharacterToolbar.vue  # 角色工具栏
    │   ├── src/views/characters/CharacterGrid.vue     # 角色网格
    │   │   └── src/views/characters/CharacterCard.vue # 角色卡片
    │   └── src/views/characters/DetailPanel.vue       # 角色详情面板
    │       ├── src/views/characters/FieldGroup.vue    # 字段组（7 类字段）
    │       └── src/views/characters/DetailFooter.vue  # 详情底部操作栏
    ├── src/views/WorldbookView.vue                    # /worldbook 世界书房
    │   ├── src/views/worldbook/LeftHeader.vue         # 左栏头部（搜索 + 新建）
    │   ├── src/views/worldbook/TreeDivider.vue        # 分隔线
    │   ├── src/views/worldbook/TreeEntry.vue          # 条目树节点
    │   ├── src/views/worldbook/RightTitleInput.vue    # 右栏标题输入
    │   ├── src/views/worldbook/RightTriggeredBadge.vue # 触发标记徽章
    │   ├── src/views/worldbook/MetaSelect.vue         # 元信息选择（priority/inject_pos/scope）
    │   ├── src/views/worldbook/KeywordChips.vue       # 关键词芯片
    │   ├── src/views/worldbook/ContentTextarea.vue    # 内容文本域
    │   ├── src/views/worldbook/InjectChart.vue        # 注入统计图表
    │   └── src/views/worldbook/RightFooter.vue        # 右栏底部操作栏
    ├── src/views/StyleLabView.vue                     # /style-lab 风格实验室
    │   ├── src/views/style-lab/StyleListWrapper.vue   # 风格卡列表容器
    │   │   ├── src/views/style-lab/PanelSectionHeader.vue  # 面板节标题
    │   │   ├── src/views/style-lab/BtnNewStyle.vue    # 新建风格卡按钮
    │   │   └── src/views/style-lab/StyleCard.vue      # 风格卡片
    │   ├── src/views/style-lab/ControlsWrapper.vue    # 控制项容器
    │   │   ├── src/views/style-lab/PanelSectionHeader.vue  # 面板节标题
    │   │   ├── src/views/style-lab/CtrlDropdown.vue   # 下拉控制项
    │   │   ├── src/views/style-lab/CtrlRowCompact.vue # 紧凑行控制项
    │   │   │   └── src/views/style-lab/CtrlValue.vue  # 控制值显示
    │   │   ├── src/views/style-lab/CtrlSlider.vue     # 滑块控制项
    │   │   ├── src/views/style-lab/CtrlToggle.vue     # 开关控制项
    │   │   ├── src/views/style-lab/BranchCard.vue     # 分支卡片
    │   │   └── src/views/style-lab/HistoryItem.vue    # 历史记录项
    │   ├── src/views/style-lab/StructuralStyleEditor.vue  # 结构性子风格编辑器（8 维度）
    │   └── src/views/style-lab/AuthorFingerprintEditor.vue # 作者思想指纹编辑器（4 维度）
    ├── src/views/TheaterView.vue                      # /theater 交互剧场
    │   ├── src/views/theater/DrawerHeader.vue         # 抽屉头部
    │   ├── src/views/theater/DrawerToggle.vue         # 抽屉切换
    │   ├── src/views/theater/DrawerIcons.vue          # 抽屉图标组
    │   ├── src/views/theater/DrawerIconBtn.vue        # 抽屉图标按钮
    │   ├── src/views/theater/DrawerContent.vue        # 抽屉内容
    │   ├── src/views/theater/DrawerFooter.vue         # 抽屉底部
    │   ├── src/views/theater/FormSection.vue          # 表单分组
    │   ├── src/views/theater/FormLabel.vue            # 表单标签
    │   ├── src/views/theater/FormInput.vue            # 表单输入
    │   ├── src/views/theater/FormSelect.vue           # 表单选择
    │   ├── src/views/theater/ModeToggle.vue           # 模式切换
    │   ├── src/views/theater/ModeOption.vue           # 模式选项
    │   ├── src/views/theater/ChatHeader.vue           # 聊天头部
    │   ├── src/views/theater/ChatMessages.vue         # 消息列表
    │   ├── src/views/theater/MsgSystem.vue            # 系统消息
    │   ├── src/views/theater/MsgRow.vue               # 消息行
    │   ├── src/views/theater/MsgAvatar.vue            # 消息头像
    │   ├── src/views/theater/MsgContent.vue           # 消息内容
    │   ├── src/views/theater/MsgName.vue              # 消息名称
    │   ├── src/views/theater/MsgBubble.vue            # 消息气泡
    │   ├── src/views/theater/MsgAction.vue            # 消息操作
    │   ├── src/views/theater/BtnGhostBrand.vue        # 幽灵按钮
    │   ├── src/views/theater/GodDivider.vue           # 上帝指令分隔线
    │   ├── src/views/theater/GodPill.vue              # 上帝指令胶囊
    │   ├── src/views/theater/MsgGod.vue               # 上帝消息
    │   ├── src/views/theater/GodIconCircle.vue        # 上帝图标圆圈
    │   ├── src/views/theater/ReactionTimeline.vue     # 反应时间线
    │   ├── src/views/theater/TimelineItem.vue         # 时间线项
    │   ├── src/views/theater/TimelineDot.vue          # 时间线点
    │   ├── src/views/theater/TimelineContent.vue      # 时间线内容
    │   ├── src/views/theater/TimelineHeader.vue       # 时间线头部
    │   ├── src/views/theater/TimelineName.vue         # 时间线名称
    │   ├── src/views/theater/InsertAllRow.vue         # 全部插入行
    │   ├── src/views/theater/BtnFilledBrand.vue       # 实心按钮
    │   ├── src/views/theater/ChatInputArea.vue        # 聊天输入区
    │   ├── src/views/theater/ChatInputBox.vue         # 聊天输入框
    │   ├── src/views/theater/ChatTextarea.vue         # 聊天文本域
    │   ├── src/views/theater/ChatToolbar.vue          # 聊天工具栏
    │   ├── src/views/theater/ChatTools.vue            # 聊天工具组
    │   ├── src/views/theater/ToolBtn.vue              # 工具按钮
    │   ├── src/views/theater/SendArea.vue             # 发送区
    │   ├── src/views/theater/SendHint.vue             # 发送提示
    │   ├── src/views/theater/SendBtn.vue              # 发送按钮
    │   ├── src/views/theater/CharList.vue             # 角色列表
    │   ├── src/views/theater/CharCard.vue             # 角色卡片
    │   ├── src/views/theater/CharCardAvatar.vue       # 角色卡片头像
    │   ├── src/views/theater/CharCardInfo.vue         # 角色卡片信息
    │   ├── src/views/theater/CharCardName.vue         # 角色卡片名称
    │   ├── src/views/theater/RoleTag.vue              # 角色标签
    │   ├── src/views/theater/SecretIndicator.vue      # 秘密指示器
    │   ├── src/views/theater/CharCardDesc.vue         # 角色卡片描述
    │   ├── src/views/theater/StatsSection.vue         # 统计区段
    │   ├── src/views/theater/StatsGrid.vue            # 统计网格
    │   ├── src/views/theater/StatCard.vue             # 统计卡片
    │   ├── src/views/theater/StatValue.vue            # 统计值
    │   ├── src/views/theater/StatLabel.vue            # 统计标签
    │   ├── src/views/theater/TensionSection.vue       # 张力区段
    │   └── src/views/theater/TensionChart.vue         # 张力图表
    └── src/views/SettingsView.vue                     # /settings 设置（无子组件，直接使用 Naive UI）
```

> 注：`src/views/style-lab/` 下另有 `AiActions.vue`/`AiCursor.vue`/`AiOutputArea.vue`/`EditorLabel.vue`/`FloatingToolbar.vue`/`FtBtn.vue`/`GenBadge.vue`/`NarrativeConstraintEditor.vue`/`PaneDivider.vue` 等组件文件，未被 StyleLabView 直接 import，作为可选/历史组件保留。

## 8.3 七大视图清单

| 视图名 | 文件路径 | 路由 | 职责 | 主要子组件 |
|--------|----------|------|------|------------|
| WriterView | `src/views/WriterView.vue` | `/writer` | 章节写作编辑器，含章节树、编辑器、上下文面板、深度分析、风格检查 | ChapterTree、EditorTabs、EditorSurface、FloatingToolbar、ContextPanel、DeepAnalysisPanel、StyleCheckPanel、FontSettingsPopover |
| CreationView | `src/views/CreationView.vue` | `/creation` | 创作模块，三模式切换（写作/续写/仿写），19 个高阶控制项 + 6 个滑块 | ControlPanel、WritingPanel、ContinuePanel、RewritePanel |
| CharacterWorkshop | `src/views/CharacterWorkshop.vue` | `/characters` | 角色工坊，角色网格 + 详情编辑（7 类字段组）+ 蒸馏入口 | CharacterToolbar、CharacterGrid、DetailPanel |
| WorldbookView | `src/views/WorldbookView.vue` | `/worldbook` | 世界书房，三级优先级条目管理（P0/P1/P2）+ 注入统计 | LeftHeader、TreeEntry、RightTitleInput、MetaSelect、KeywordChips、ContentTextarea、InjectChart、RightFooter |
| StyleLabView | `src/views/StyleLabView.vue` | `/style-lab` | 风格实验室，三层风格指纹编辑（技术性/结构性/作者思想）+ 控制项 + 分支生成 | StyleListWrapper、ControlsWrapper、StructuralStyleEditor、AuthorFingerprintEditor |
| TheaterView | `src/views/TheaterView.vue` | `/theater` | 交互剧场，多角色对话推演，含上帝指令模式 + 反应时间线 + 张力图表 | Drawer 系列（Header/Toggle/Icons/Content/Footer）、Chat 系列（Header/Messages/InputArea）、Char 系列（List/Card）、Stats 系列、Tension 系列 |
| SettingsView | `src/views/SettingsView.vue` | `/settings` | 全局设置：API 端点/密钥/模型选择/人性化强度/自定义系统前缀/资源库路径 | 无子组件（直接使用 Naive UI 的 n-input/n-select/n-radio-group 等） |

## 8.4 八个 Pinia Stores 清单

> 注：任务描述提及 `ui` store，但实际项目中只有 8 个 store（无独立 ui.ts），UI 状态分散在各业务 store 与组件 ref 中。

| Store 名 | 文件路径 | 主要 state | 主要 actions |
|----------|----------|------------|--------------|
| useProjectContextStore | `src/stores/projectContext.ts` | `currentProjectId`（默认 `'default-project'`）、`currentChapterId` | `setCurrentProject(id)`、`setCurrentChapter(id)` |
| useWritingStore | `src/stores/writing.ts` | `editorContent`、`activeChapter`、`isDirty`、`isGenerating`、`wordCount`、`importBanner`、章节/卷列表 | `loadProject`、`autoSave`、`continueWrite`、`rewrite`、`polish`、`format`、`generateBranches`、`restoreFromSnapshot`、`getCrashRecoverySnapshot`、`clearCrashRecoverySnapshot` |
| useCharacterStore | `src/stores/character.ts` | `characters`（CharacterCard[]）、`currentCharacterId`、`distillState`（isDistilling/progress/previewCharacters） | `loadCharacters(projectId?)`、`saveCharacter`、`deleteCharacter`、`runDistill(text)`、`saveDistillResults(ids)` |
| useWorldbookStore | `src/stores/worldbook.ts` | `entries`、`relations`（P2 关系网络）、`currentEntryId`、`searchQuery`、`triggeredIds`、`lastInjectionStatus` | `loadEntries(projectId?)`、`saveEntry`、`deleteEntry`、`loadRelations`、`saveRelation`、`deleteRelation` |
| useStyleStore | `src/stores/style.ts` | `styleCards`、`currentStyleId`、`worldBook`、`characterCard`、`coherence`、`searchQuery` | `loadStyleCards(projectId?)`、`saveStyleCard`、`deleteStyleCard`、`setActiveForProject`、`analyzeStyle`、`generateBranches` |
| useCreationStore | `src/stores/creation.ts` | `currentMode`（writing/continue/rewrite）、`controlItems`（19 个高阶控制项）、`isGenerating`、`writingInstruction`、`rewriteSourceText`、`configSnapshots`、`generatedWordCount`、`currentTaskId`、`evaluationResult` | `generate`、`refine`、`cancelGeneration`、`saveDraft`、`loadDraft`、`applyPreset`、`undoConfig` |
| useTheaterStore | `src/stores/theater.ts` | `messages`（TheaterMessage[]）、`activeCharacters`、`isGenerating`、`currentScene`、`controls`（TheaterControls） | `loadScene`、`sendMessage`、`cancelGeneration`、`insertMessageToEditor`、`parseTheaterResponse` |
| useSettingsStore | `src/stores/settings.ts` | `apiEndpoint`、`apiKey`、`modelName`、`humanityLevel`（off/light/medium/heavy）、`autoSaveInterval`、`libraryPath`、`logPath`、`provider`、`modelProvider`、`localEndpoint`、`localModelName`、`customPrefixEnabled`、`customSystemPrefix` | `loadFromIPC`、`loadPathSettings`、`saveToIPC`、`savePrefixSettings` |

### 8.4.1 Store 间依赖关系

```
projectContext (无依赖，被其他 store 静态 import)
    ↑
character / worldbook / style (静态 import projectContext 获取 currentProjectId)
    ↑
writing (静态 import projectContext + creation + settings)
    ↑
creation (静态 import writing + character + worldbook + style + settings)
theater (静态 import writing + settings + projectContext)
```

`projectContext` 是依赖链的根，避免循环依赖；`writing` 与 `creation` 间存在循环依赖但通过 ES 模块 live binding 机制在函数体内调用安全。

## 8.5 路由配置表

| 路径 | 名称 | 组件 | meta | 说明 |
|------|------|------|------|------|
| `/` | — | （redirect → `/writer`） | — | 根路径重定向到写作编辑器 |
| `/writer` | `writer` | `() => import('@/views/WriterView.vue')` | 脏检查路由 | 写作编辑器（默认入口） |
| `/creation` | `creation` | `() => import('@/views/CreationView.vue')` | 脏检查路由 | 创作模块 |
| `/characters` | `characters` | `() => import('@/views/CharacterWorkshop.vue')` | — | 角色工坊 |
| `/worldbook` | `worldbook` | `() => import('@/views/WorldbookView.vue')` | — | 世界书房 |
| `/style-lab` | `style-lab` | `() => import('@/views/StyleLabView.vue')` | — | 风格实验室 |
| `/theater` | `theater` | `() => import('@/views/TheaterView.vue')` | — | 交互剧场 |
| `/settings` | `settings` | `() => import('@/views/SettingsView.vue')` | — | 设置 |

### 8.5.1 路由守卫

- **history 模式**：`createWebHashHistory()`（hash 模式，兼容 Electron `file://` 协议）
- **脏检查守卫**：`DIRTY_CHECK_ROUTES = ['/writer', '/creation']`，离开这两条路由时检查 `writingStore.isDirty`，弹 `window.confirm('有未保存的更改，是否离开？')`
- **懒加载**：所有视图组件使用动态 `import()` 实现路由级代码分割

## 8.6 设计系统 tokens.css 概览

设计系统位于 `src/styles/tokens.css`，采用 CSS 变量驱动，全局 `:root` 定义基础 token，2K 分辨率通过 `@media` 覆盖。

### 8.6.1 颜色 Token

**Surface（背景）**

| Token | 值 | 用途 |
|-------|----|----|
| `--bg-base-default` | `#1A1B1D` | 主背景 |
| `--bg-base-secondary` | `#222427` | 次背景 |
| `--bg-base-tertiary` | `#2A2D31` | 三级背景 |
| `--bg-overlay-l1` ~ `l4` | `rgba(224,226,242,0.04~0.12)` | 浮层叠加 |
| `--bg-menu` | `#202123` | 菜单背景 |
| `--bg-tooltip` | `#1A1B1D` | tooltip 背景 |

**Brand Accent（Carmine Red 胭脂红）**

| Token | 值 | 用途 |
|-------|----|----|
| `--bg-brand` | `#B83B3B` | 品牌主色 |
| `--bg-brand-hover` | `#C94A4A` | 悬停态 |
| `--bg-brand-disabled` | `rgba(184,59,59,0.2)` | 禁用态 |
| `--bg-brand-popup` | `rgba(184,59,59,0.12)` | 弹出层背景 |

**Text / Icon / Border**：含 default/secondary/tertiary/disabled/onaccent/onbrand/brand 多级灰阶

**Status（状态色）**：primary(蓝)/success(绿)/alert(黄)/warning(橙)/error(红)，每色含 default/hover/active/surface-l1~l3 共 5 档

**Accent Warm Palette（暖色调色板，用于分类芯片）**：coral/amber/lime/teal/cyan/blue/slate/violet/magenta 共 9 色

### 8.6.2 间距 Token（Spacers）

| Token | 默认值 | 2K 适配值 |
|-------|--------|-----------|
| `--spacer-0` | 0px | 0px |
| `--spacer-2` | 2px | 3px |
| `--spacer-4` | 4px | 6px |
| `--spacer-6` | 6px | 8px |
| `--spacer-8` | 8px | 10px |
| `--spacer-10` | 10px | 12px |
| `--spacer-12` | 12px | 16px |
| `--spacer-16` | 16px | 20px |
| `--spacer-20` | 20px | 24px |
| `--spacer-24` | 24px | 32px |
| `--spacer-32` | 32px | 40px |
| `--spacer-40` | 40px | 48px |
| `--spacer-48` | 48px | 60px |
| `--spacer-80` | 80px | 100px |

### 8.6.3 圆角 Token（Radius）

| Token | 值 |
|-------|----|
| `--radius-2` / `--radius-xs` | 2px |
| `--radius-4` / `--radius-sm` | 4px |
| `--radius-6` / `--radius-md` | 6px |
| `--radius-8` / `--radius-lg` | 8px |
| `--radius-10` / `--radius-xl` | 10px |
| `--radius-full` | 9999px |
| `--radius-pill-lg` | 20px（浮动工具栏胶囊） |
| `--radius-btn-pill` | 16px（工具栏按钮） |

### 8.6.4 字体 Token（Typography）

**字族**

| Token | 值 |
|-------|----|
| `--font-family-default` | `"SF Pro Text", system-ui, -apple-system, sans-serif` |
| `--font-family-heading` | `"SF Pro", system-ui, -apple-system, sans-serif` |
| `--font-family-mono` | `"JetBrains Mono", "Fira Code", system-ui, monospace` |
| `--font-family-serif` | `"Georgia", "Noto Serif SC", serif` |

**Body 字号**（含 xs/sm/sm-strong/md/md-strong/base/base-strong 6 档，2K 下各放大 1px）

**Heading 字号**（含 3xs/2xs/xs/sm/md/lg/xl/2xl/3xl 9 档，2K 下各放大 2-4px）

**Code 字号**：editor(13px) / terminal(12px)

### 8.6.5 2K 分辨率适配

```css
@media (min-width: 1920px) and (min-resolution: 1.5dppx) {
  :root {
    /* Body 字号放大一级 */
    --body-xs-font-size: 11px;       /* 原 10px */
    --body-sm-font-size: 12px;       /* 原 11px */
    /* ... 其余 body 字号同步放大 */

    /* Heading 字号放大一级 */
    --heading-sm-font-size: 18px;    /* 原 16px */
    --heading-md-font-size: 22px;    /* 原 20px */
    /* ... 其余 heading 字号同步放大 */

    /* 间距放大（约 1.25x，取整数/偶数） */
    --spacer-2: 3px;                 /* 原 2px */
    --spacer-4: 6px;                 /* 原 4px */
    /* ... 其余 spacer 同步放大 */

    /* 图标尺寸放大（约 1.25x） */
    --size-icon-xs: 14px;            /* 原 12px */
    --size-icon-sm: 16px;            /* 原 14px */
    --size-icon-md: 20px;            /* 原 16px */
    --size-icon-lg: 28px;            /* 原 24px */
    --size-icon-xl: 32px;            /* 原 28px */

    /* App 布局尺寸放大（约 1.2x） */
    --width-rail: 72px;              /* 原 60px */
    --height-statusbar: 28px;        /* 原 24px */

    /* 控件尺寸放大 */
    --size-avatar-md: 38px;          /* 原 32px */
    --height-input: 38px;            /* 原 32px */
    --width-style-check-panel: 400px;/* 原 360px */
    --width-character-grid-panel: 400px; /* 原 340px */
  }
}
```

适配策略：仅在 `min-width: 1920px` 且 `min-resolution: 1.5dppx`（2K/1440p 高分辨率）时触发，覆盖字号、间距、图标、布局尺寸、控件尺寸、面板宽度六类 token，整体放大约 1.2x-1.25x。

---

# 9. L1/L2/L3 三层提示词系统

## 9.1 系统总览

SillyNovel 的提示词系统由 **ContextWeaver（上下文织造器）** + **LLMService（LLM 调用代理）** + **AiPolisher（后处理器）** 三者协同实现，对应三层去 AI 化策略：

| 层级 | 名称 | 实现位置 | 作用阶段 | 控制参数 |
|------|------|----------|----------|----------|
| L1 | 去 AI 指令 | `context-weaver/utils.ts` 中的 `L1_DIRECTIVES` | system 消息组装 | `aiLevel: off/light/medium/heavy` |
| L2 | 人性化扰动 | `LLMService.ts` 中的 `applyL2Perturbation` | LLM 请求参数 | `humanityLevel: 0-1 数值` |
| L3 | 后处理 | `AiPolisher.ts` 中的 `polish` | LLM 输出后 | `intensity: off/light/medium/heavy` |

L1 与 L3 共用同一个 `aiLevel` 字符串档位（前端传递），L2 由后端将该字符串映射为 `humanityLevel` 数值（0/0.2/0.5/0.8）。

## 9.2 ContextWeaver.build() 的 12 层 system 消息组装顺序

`ContextWeaver.ts` 中的 `buildSystemMessages()` 函数按以下顺序组装 system 消息，最终用 `\n\n` 拼接：

| 层级 | 来源 | 内容 | 触发条件 |
|------|------|------|----------|
| 1 | `GLOBAL_DIRECTIVE` 常量 | 全局指令：`你是一位专业的小说创作助手,请根据用户指令和上下文进行创作。保持叙事连贯性,尊重角色设定,输出高质量的小说内容。` | 始终注入 |
| 2 | `ConfigStore.customSystemPrefix` | 自定义系统前缀（用户在设置页开启的全局系统指令，属于第1级·安全与边界规则） | `customPrefixEnabled && prefixText.trim()` 非空 |
| 3 | `L1_DIRECTIVES[safeAiLevel]` | L1 去 AI 指令（4 档，off 时为空字符串） | `aiLevel !== 'off'` |
| 4 | `input.styleRole.description` | 风格角色描述 | 风格卡描述非空 |
| 5 | `ARBITRATION_FRAMEWORK_PREAMBLE` | 仲裁框架前导（说明裁决规则、第1级·安全与边界规则） | `shouldInjectArbitrationFramework` 为 true |
| 6 | `buildL1Block(styleRole, forbiddenElements)` | L1 指令块：叙事约束指纹五字段（描写精度边界/情感呈现禁区/信息释放节制/对话沉默规则/高潮收束克制）+ 禁止元素临时补充约束 | 同上 |
| 7 | `ARBITRATION_FRAMEWORK_L2_HEADER` | L2 说明（第2级·角色与世界规则） | 同上 |
| 8 | `buildL2Block(activeCharacters, systemEntries, scene, tempInstructions, theaterInstructions)` | L2 指令块：角色卡信息（人设/外貌/思想碎片/反应模式/对话样例/叙事风格/秘密/情境切片/不确定性）+ system 位置世界书条目 + 临时创作指令 + 剧场推演指令 | 同上 |
| 9 | `ARBITRATION_FRAMEWORK_L3_HEADER` | L3 说明（第3级·风格与技法规则） | 同上 |
| 10 | `buildL3Block(styleRole)` | L3 指令块：技术性风格指纹（9 字段）+ 结构性子风格（8 维度）+ 作者思想指纹（4 维度） | 同上 |
| 11 | `ARBITRATION_FRAMEWORK_L4_EPILOGUE` | L4 收尾（第4级·默认生成规则 + 最高原则） | 同上 |
| 12 | `buildGuidanceLayer(styleRole)` + `buildSliderInstruction(tempCreationInstructions)` | 理念传递指导层（功能一）+ 滑块档位化指令（6 个滑块 × 5 档位，剧场模式跳过） | 理念层：作者思想指纹非空；滑块：非剧场模式且 tempCreationInstructions 存在 |

### 9.2.1 仲裁框架触发条件

`shouldInjectArbitrationFramework()` 在以下任一条件满足时返回 true（注入层级 5-11）：

1. 叙事约束指纹存在（至少一字段非"不适用"/空）
2. 技术性/结构性/作者思想指纹存在（至少一字段非空）
3. 存在激活角色卡（`activeCharacters.length > 0`）
4. 命中世界书条目（`triggeredCount > 0`）
5. `customSystemPrefix` 存在且启用

不注入仲裁框架时，仍按 L1→L2→L3 顺序尝试注入各层级指令块（无层级标题包裹），但实际各层级均为空。

## 9.3 L1 系统（去 AI 指令）

### 9.3.1 四档指令内容

L1 通过 `aiLevel` 参数控制，定义于 `context-weaver/utils.ts` 的 `L1_DIRECTIVES` 常量：

```typescript
export const L1_DIRECTIVES: Record<'off' | 'light' | 'medium' | 'heavy', string> = {
  off: '',
  light: '请以自然的人类写作风格输出,避免过度工整的句式和堆砌的形容词。',
  medium: '请以自然的人类写作风格输出。要求:1) 避免使用\'然而\'、\'总之\'、\'不仅如此\'等连接词开头;2) 句式长短交替;3) 不使用万能开头如\'在这个寂静的夜晚\'。',
  heavy: '请以高度个性化的人类写作风格输出。要求:1) 禁止使用任何模板化连接词;2) 句式必须打散重组;3) 删除所有万能开头和结尾;4) 加入口语化表达和不规则停顿。',
}
```

### 9.3.2 档位行为

| 档位 | 行为 |
|------|------|
| `off` | 空字符串，跳过 L1 注入（C19 新增，关闭去 AI） |
| `light` | 自然风格提示，避免工整句式与堆砌形容词 |
| `medium` | 显式禁止连接词开头（然而/总之/不仅如此）、要求句式长短交替、禁止万能开头 |
| `heavy` | 禁止所有模板化连接词、句式打散重组、删除万能开头结尾、加入口语化表达与不规则停顿 |

### 9.3.3 注入位置

L1 指令作为 system 消息的第 3 层注入（在全局指令与自定义前缀之后、风格角色描述之前）。

## 9.4 L2 系统（人性化扰动）

### 9.4.1 控制参数

L2 由 `humanityLevel` 数值（0-1）控制，前端传递 `aiLevel` 字符串，后端 `LLMService.callLLM()` 接收 `humanityLevel` 数值参数（默认 0.5）。

### 9.4.2 applyL2Perturbation 函数

定义于 `LLMService.ts`，对每次请求的采样参数做随机扰动：

```typescript
private applyL2Perturbation(config: ApiConfig, humanityLevel: number = 0.5): L2PerturbedConfig {
  // 非 finite 时回退默认值
  if (!Number.isFinite(humanityLevel)) humanityLevel = 0.5
  // 限制范围在 [0, 1]
  const level = Math.max(0, Math.min(1, humanityLevel))

  // humanityLevel === 0（off 档位）时跳过 L2 扰动
  if (level === 0) {
    return { temperature: baseTemperature, frequency_penalty: 0, presence_penalty: 0, top_p: 1.0 }
  }

  // temperature: 基准 = 用户设置值,抖动 ±0.05（受 level 控制幅度）
  const jitteredTemperature = clamp(baseTemperature + (Math.random() - 0.5) * 0.1 * level, 0, 1)

  // frequency_penalty / presence_penalty: 基准随 humanityLevel 映射
  const penaltyBase = level < 0.4 ? 0.1 : level < 0.7 ? 0.3 : 0.5
  const jitteredFrequency = clamp(penaltyBase + (Math.random() - 0.5) * 0.1, 0, 2)
  const jitteredPresence = clamp(penaltyBase + (Math.random() - 0.5) * 0.1, 0, 2)

  // top_p: 基准 1.0,随机范围 0.9~1.0
  const jitteredTopP = clamp(0.9 + Math.random() * 0.1, 0, 1)

  return { temperature: jitteredTemperature, frequency_penalty: jitteredFrequency,
           presence_penalty: jitteredPresence, top_p: jitteredTopP }
}
```

### 9.4.3 参数表（研发纲要 §9.2 严格实现）

| 参数 | 基准值 | 随机范围 | 随机公式 | Clamp 范围 |
|------|--------|----------|----------|------------|
| temperature | 用户设置值（0-1，默认 0.5） | 基准 ± 0.05 | `base + (Math.random() - 0.5) * 0.1 * level` | [0, 1] |
| frequency_penalty | humanityLevel 映射 | 基准 ± 0.05 | `base + (Math.random() - 0.5) * 0.1` | [0, 2] |
| presence_penalty | humanityLevel 映射 | 基准 ± 0.05 | `base + (Math.random() - 0.5) * 0.1` | [0, 2] |
| top_p | 1.0 | 0.9 ~ 1.0 | `0.9 + Math.random() * 0.1` | [0, 1] |

### 9.4.4 penalty 基准映射

| humanityLevel 区间 | 档位 | penalty 基准值 |
|--------------------|------|----------------|
| `level < 0.4` | light | 0.1 |
| `0.4 <= level < 0.7` | medium | 0.3 |
| `level >= 0.7` | heavy | 0.5 |

### 9.4.5 off 档位特殊处理

当 `humanityLevel === 0`（对应 `aiLevel === 'off'`）时，跳过所有 L2 扰动，直接返回基准值（temperature=用户设置值，frequency_penalty=0，presence_penalty=0，top_p=1.0）。

### 9.4.6 Anthropic 适配

Anthropic Messages API 不支持 `frequency_penalty` / `presence_penalty`，L2 扰动仅应用 `temperature` 与 `top_p`。

## 9.5 L3 系统（AiPolisher 后处理）

### 9.5.1 主入口

定义于 `AiPolisher.ts`，对 LLM 输出文本进行纯本地规则处理：

```typescript
polish(text: string, intensity: 'off' | 'light' | 'medium' | 'heavy'): {
  text: string          // 处理后文本
  originalText: string  // 原始文本（用于 UI undo）
  changed: boolean      // 是否有变化
}
```

### 9.5.2 档位触发条件

| intensity | 行为 |
|-----------|------|
| `off` | 跳过所有 L3 后处理，直接返回 LLM 原始输出（`changed: false`） |
| `light` | 不进行 L3 处理，直接返回原文本（`changed: false`） |
| `medium` | 执行三个策略：稀释连接词 → 拆分长句 → 移除模板开头 |
| `heavy` | 同 medium 三个策略，额外标记对话变更需要用户确认（实际 UI 确认由 Phase 4 处理） |

> 仅在 `aiLevel` 为 `medium` / `heavy` 时触发 L3 处理；`off` / `light` 直接返回原文。

### 9.5.3 三个策略

#### 策略 1：稀释连接词（diluteConnectives）

对每个连接词：50% 概率删除（及尾部空格），50% 概率替换为逗号"，"。

连接词列表（按长度降序排列，避免"与此同时"被"同时"部分匹配）：

```typescript
const CONNECTIVES: string[] = [
  '不仅如此', '与此同时', '然而', '总之', '此外', '另外',
  '同时', '因此', '所以', '不过', '但是', '可是'
]
```

#### 策略 2：拆分长句子（breakLongSentences）

对超过 60 字符的句子，按逗号/分号拆分，重组为独立短句（用句号连接，末尾保留原终止标点）。

```typescript
const LONG_SENTENCE_THRESHOLD = 60
// 按 [。！？] 拆分保留标点,对超长 content 按 [，；] 拆分重组
```

#### 策略 3：移除模板开头（removeTemplateOpenings）

若首句以"万能开头"起始，移除整个首句（直到第一个句号/感叹号/问号）。

模板开头列表：

```typescript
const TEMPLATE_OPENINGS: string[] = [
  '在这个寂静的夜晚', '夜深人静时', '月光洒下时', '夕阳西下',
  '春暖花开', '岁月如梭', '时光飞逝', '转眼间',
  '不知不觉中', '话说'
]
```

### 9.5.4 关键设计

- **不调用 LLM**：L3 为纯本地规则处理，无网络请求
- **保留 originalText**：用于 UI undo，用户可一键恢复 LLM 原始输出
- **changed 标记**：UI 据此决定是否显示"已优化"提示与 undo 按钮
- **异常容错**：任何策略抛错时 catch 并返回 `{ text: originalText, originalText, changed: false }`

## 9.6 用户消息组装顺序

`ContextWeaver.ts` 中的 `weaveContext()` 通过 `buildUserNonHistoryParts()`（定义于 `context-weaver/user-message.ts`）按以下顺序组装 user 消息的非 history 部分：

| 顺序 | 内容 | 来源 | 说明 |
|------|------|------|------|
| 1 | 场景状态 | `buildSceneState(scene)` | 章节/地点/在场角色/模式，god 模式额外注入推演指令 |
| 2 | author_note 世界书条目（多个） | `triggeredEntries.filter(e => e.injectPos === 'author_note')` | 按 priority 降序 + title 字母序排序；P0 加 `【P0 宪法·标题】` 前缀 + 典型行为；P1 加 `【P1 场景·标签】`/`【P1 通用·标题】` 前缀 + 触发行为；P2 加 `【作者提醒：标题】` 前缀 |
| 3 | P2 关系网络（多个） | `matchedRelations` | `【P2 关系·A↔B】` 前缀 + 公众场合/私下场合/历史惯性 |
| 4 | 仲裁 hints（多个） | `generateArbitrationHints(p0Entries, matchedRelations, authorNoteEntries)` | 仅当 conflictTags 存在交集时注入：`【P2 裁决】`/`【P0 裁决】` 提示 |
| 5 | 用户输入 | `userInputProcessed`（经占位符替换 + rewrite 改写） | rewrite 模式前追加 `【仿写任务】` 系统风格转换指令 |

### 9.6.1 历史消息处理

历史消息作为**独立 messages 元素**追加在用户消息之前，不参与 user 消息拼接（保持字节稳定以命中前缀缓存）：

```typescript
function assembleMessages(systemMessage, sampleText, history, userMessage): ChatMessage[] {
  const messages: ChatMessage[] = []
  if (systemMessage) messages.push({ role: 'system', content: systemMessage })
  // D11: sampleText few-shot 示例（system 之后、history 之前）
  if (sampleText) {
    const sampleMessages = sampleTextToMessages(sampleText)
    for (const msg of sampleMessages) messages.push(msg)
  }
  // 历史消息原样追加（不重新拼接）
  for (const msg of history) {
    messages.push({ role: msg.role || 'user', content: msg.content || '' })
  }
  // 当前 user 消息（含场景 + author_note + P2 + 裁决 + 用户输入）
  messages.push({ role: 'user', content: userMessage })
  return messages
}
```

### 9.6.2 三区架构（缓存命中率优化）

| 区 | 内容 | 稳定性 |
|----|------|--------|
| 第一区 | system 消息（12 层组装） | 不可变前缀 |
| 第二区 | sampleText few-shot 示例 | 半稳定区 |
| 第三区 | 历史消息 + 当前 user 消息 | 只追加日志 |

### 9.6.3 Token 截断策略

`truncateHistory()` 在 token 超限时从最早条目移除，保留最新 10 轮（20 条消息）：

- `MAX_TOKENS = 32000`（deepseek-v4-flash 默认）
- history 可用预算 = `MAX_TOKENS - systemTokens - userNonHistoryTokens`
- 超预算时从最早 history 移除，保留 `min(20, history.length)` 条
- Token 估算优先使用 `gpt-tokenizer` 的 `encode()`，失败时回退 `Math.ceil(text.length / 4)`

### 9.6.4 占位符替换（replacePlaceholders）

user 输入文本中的占位符按以下顺序替换：

| 顺序 | 占位符 | 替换为 |
|------|--------|--------|
| 1 | `{{char:xxx}}` | 指定角色（按 ID 或名称查找）的 coreSetting + narrativeStyle 内容 |
| 2 | `{{char}}` | 第一个激活角色的 coreSetting + narrativeStyle 内容 |
| 3 | `{{scene}}` | 场景状态文本（buildSceneState 返回值） |
| 4 | `{{style}}` | 风格角色描述（styleRole.description） |
| 5 | `{{自定义键}}` | input.placeholders 中对应的值 |

## 9.7 整体数据流

```
前端 store (creation/theater/writing)
   ↓ 传递 aiLevel 字符串 + ContextWeaverInput
ContextWeaver.weaveContext(input)
   ├── buildSystemMessages()        → 12 层 system 消息（含 L1 指令）
   ├── buildUserNonHistoryParts()   → 场景 + author_note + P2 + 裁决 + 用户输入
   ├── truncateHistory()            → 历史消息截断
   └── assembleMessages()           → ChatMessage[] 数组
   ↓ messages + config + humanityLevel
LLMService.callLLM(messages, config, streamCallback, abortSignal, humanityLevel)
   ├── applyL2Perturbation(config, humanityLevel)  → L2 扰动参数
   ├── callAPISync / callAPIStream / callAnthropicAPI / callLocalAPI
   └── 返回 LLM 响应文本
   ↓ LLM 输出文本 + aiLevel
AiPolisher.polish(text, aiLevel)
   ├── off/light → 直接返回原文
   └── medium/heavy → diluteConnectives → breakLongSentences → removeTemplateOpenings
   ↓ { text, originalText, changed }
前端 UI 渲染（changed=true 时显示 undo 按钮）
```


---

# 10. 8 条核心链路数据流

本章基于 `linkages.config.json` 与 `architecture-summary.json` 的链路定义，逐一绘制 8 条核心链路的完整数据流。每条链路包含：涉及的符号、完整数据流箭头图、关键代码位置（文件:行号）、关键约束。

## 10.1 creation-continue（创作续写）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 类型 | `TempCreationInstructions` | `electron-main/types/creation.ts:10` |
| 函数 | `buildSliderInstruction` | `electron-main/services/context-weaver/slider-instructions.ts:56` |
| 函数 | `weaveContext` | `electron-main/services/ContextWeaver.ts:273` |
| 函数 | `registerAiIpcHandlers` | `electron-main/ipc/ai.ts:110` |
| IPC | `ai:call-stream` | `electron-main/ipc/ai.ts:332` |
| Store | `useCreationStore` | `src/stores/creation.ts` |
| Store | `useWritingStore` | `src/stores/writing.ts:133` |

### 完整数据流

```
ControlPanel (UI 触发续写按钮)
  ↓
creationStore (TempCreationInstructions / freeCreationInstruction)
  ↓
writingStore.continueWriting(cursorContext?)
  ↓
build ContextWeaverInput (activeCharacters/worldbookEntries/styleRole/history/userInput/aiLevel/humanityLevel/tempCreationInstructions)
  ↓
ipcRenderer.invoke('ai:call-stream', { type, input, maxTokens? })
  ↓
ipcMain.handle('ai:call-stream')  [electron-main/ipc/ai.ts:332]
  ↓
weaveContext(input) → ContextWeaverOutput  [electron-main/services/ContextWeaver.ts:273]
  ├── buildSliderInstruction(tempCreationInstructions)  [slider-instructions.ts:56]
  ├── buildL1Block / buildL2Block / buildL3Block  [system-builders.ts:364/587/652]
  ├── triggerWorldbookEntries → isTriggered  [context-weaver/utils.ts:90]
  └── buildUserNonHistoryParts  [user-message.ts:91]
  ↓
LLMService.callStream(messages, options)  [electron-main/services/LLMService.ts:1208]
  ↓
OpenAI 兼容端点 /v1/chat/completions (SSE 流式)
  ↓
event.sender.send('ai:stream-chunk', { taskId, text })
  ↓
（流式完成后）aiPolisher.polish(text)  当 aiLevel ∈ {'medium','heavy'}
  ↓
event.sender.send('ai:stream-done', { taskId, text, originalText?, changed? })
  ↓
rendering: writingStore.editorContent += text（追加到编辑器）
  ↓
editorContent 自动保存定时器 → db:chapter:save IPC → SQLite 持久化
  ↓
正则 /\{\{char:[^}]+\}\}/g 清理编辑器中的角色占位符
```

### 关键约束

- 所有创作类 LLM 调用必须经 `ContextWeaver` 处理（蒸馏/深度分析走独立 Prompt 旁路）。
- `callStream` 必须等流式完成才 resolve；`editorContent` 在调用成功后才更新。
- `taskId` 由 preload 异步获取后再注册监听，过滤 `data.taskId !== taskId`。
- L3 后处理（`aiPolisher.polish`）仅当 `aiLevel` 为 `medium` 或 `heavy` 时触发；`originalText` 必须保留以支持 UI 撤销。
- L2 参数 `temperature/frequency_penalty/presence_penalty` 必须与 `humanityLevel` 联动（base ± 0.05）。
- 续写后必须用正则 `/\{\{char:[^}]+\}\}//g` 自动清除 `editorContent` 中的角色占位符。

## 10.2 character-injection（角色注入）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 类型 | `CharacterCard` | `electron-main/types/character.ts:69` |
| 函数 | `buildCharacterInfo` | `electron-main/services/context-weaver/system-builders.ts:40` |
| 函数 | `weaveContext` | `electron-main/services/ContextWeaver.ts:273` |
| Store | `useCharacterStore` | `src/stores/character.ts` |

### 完整数据流

```
characterStore.activeCharacters (Pinia state)
  ↓
writingStore / theaterStore 构造 ContextWeaverInput.activeCharacters
  ↓
ipcRenderer.invoke('ai:call-stream' | 'ai:call' | 'theater:send', input)
  ↓
ipcMain handler 调用 weaveContext(input)
  ↓
sortCharacters(activeCharacters)  [context-weaver/utils.ts:57]
  ↓
buildL2Block(activeCharacters, ...) 内部循环调用：
  └── buildCharacterInfo(character, scene)  [system-builders.ts:40]
      ├── findField(character, 'coreSetting' | 'dialogueExample' | ...)
      ├── getCharacterPlaceholderText(character)
      └── 拼装核心设定 / 对白样例 / 外貌 / 背景 / 秘密 / 场景切片
  ↓
拼接到 SystemMessage 的 L2 角色层
  ↓
最终 messages: ChatMessage[] 返回给 LLMService
  ↓
LLM 输出中可使用 {{char:XX}} 占位符，事后由渲染端替换
```

### 关键约束

- `CharacterCard.fieldGroups` 必须用 `findField` 按 `fieldKey` 查找，避免直接索引。
- Vue reactive proxy 对象在 IPC 序列化前必须 `JSON.parse(JSON.stringify())` 深拷贝。
- `{{char:XX}}` 占位符必须用正则 `/\{\{char:(.+?)\}\}/g` 替换为扩展指令。
- 角色删除必须软删除（`UPDATE ... SET is_deleted = 1`），查询必须 `WHERE is_deleted = 0`。

## 10.3 worldbook-injection（世界书注入）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 类型 | `WorldbookEntry` | `electron-main/types/worldbook.ts:14` |
| 函数 | `isTriggered` | `electron-main/services/context-weaver/utils.ts:90` |
| 函数 | `weaveContext` | `electron-main/services/ContextWeaver.ts:273` |
| 函数 | `buildUserNonHistoryParts` | `electron-main/services/context-weaver/user-message.ts:91` |
| 函数 | `shouldInjectArbitrationFramework` | `electron-main/services/context-weaver/arbitration.ts:51` |
| Store | `useWorldbookStore` | `src/stores/worldbook.ts` |

### 完整数据流

```
worldbookStore.loadEntries(projectId) → entries[]
  ↓
ContextWeaverInput.worldbookEntries 携带全部条目
  ↓
weaveContext(input)
  ↓
triggerWorldbookEntries(input, entries, triggerContext)
  ↓
for each entry: isTriggered(entry, { userInput, history, sceneLocation })  [utils.ts:90]
  ├── 关键词匹配（entry.keywords 与文本命中）
  ├── scope 校验（global / chapters 包含当前章节）
  └── 标记 entry.triggered = true
  ↓
sortWorldbook(triggeredEntries) 按 priority 排序（p0 → p1 → p2）
  ↓
分流：
  ├── injectPos === 'system'       → 进入 SystemMessage (L2 世界书层)
  └── injectPos === 'author_note'  → 进入 UserMessage (AuthorNote 段)
  ↓
P0 条目 → p0Entries
P1 条目 → matchedRelations（关联关系）
P2 条目 → authorNoteEntries
  ↓
shouldInjectArbitrationFramework(input, triggeredCount, customPrefixEnabled, customPrefixText)  [arbitration.ts:51]
  ↓
若需要：注入 ARBITRATION_FRAMEWORK_PREAMBLE → L1 → L2_HEADER → L2 block → L3_HEADER → L3 block → L4_EPILOGUE
  ↓
generateArbitrationHints(p0Entries, matchedRelations, authorNoteEntries) → hints[]
  ↓
buildUserNonHistoryParts(sceneState, authorNoteEntries, matchedRelations, p0Entries, userInputProcessed)
  ↓
worldbook:triggered 事件推送前端（携带 triggeredEntries 元信息）
  ↓
ContextWeaverOutput.triggeredEntries 返回前端用于 UI 高亮
```

### 关键约束

- `worldbookStore.loadEntries()` 必须接收 `projectId` 参数（默认当前项目 ID），缺失时记 error 并返回空数组，防止跨项目数据污染。
- `createEntry / saveEntry / deleteEntry / extractFromText` 必须 `loadEntries(projectId)` 显式传参。
- 软删除：`UPDATE ... SET is_deleted = 1, deleted_at = datetime('now')`。
- 关联角色的世界书条目删除必须按精确 ID（`char-wb-${character.id}`）匹配，禁止 `LIKE '%${row.name}%'`。
- 当 `totalTokens > 32000` 时按最早优先裁剪历史，保留最近 10 轮。

## 10.4 style-injection（风格注入）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 类型 | `StyleCard` / `StyleRole` | `electron-main/types/style.ts:144` / `:116` |
| 函数 | `buildL3Block` | `electron-main/services/context-weaver/system-builders.ts:652` |
| 函数 | `buildL1Block` | `electron-main/services/context-weaver/system-builders.ts:364` |
| 函数 | `buildAuthorFingerprintSection` | `electron-main/services/context-weaver/system-builders.ts:222` |
| 函数 | `buildStructuralStyleSection` | `electron-main/services/context-weaver/system-builders.ts:280` |
| 函数 | `buildGuidanceLayer` | `electron-main/services/context-weaver/system-builders.ts:705` |
| 函数 | `weaveContext` | `electron-main/services/ContextWeaver.ts:273` |
| 函数 | `toStyleRole` | `src/utils/styleAdapter.ts:10` |
| Store | `useStyleStore` | `src/stores/style.ts` |

### 完整数据流

```
styleStore.activeStyle / styleStore.styleCards
  ↓
toStyleRole(card, projectId) → StyleRole | undefined  [src/utils/styleAdapter.ts:10]
  ↓
ContextWeaverInput.styleRole
  ↓
weaveContext(input)
  ↓
SystemMessage 12 层组装：
  ├── L1 层（去 AI 指令）：buildL1Block(styleRole, forbiddenElements)  [system-builders.ts:364]
  ├── 风格角色描述层：
  │   ├── buildAuthorFingerprintSection(styleRole)  [:222]
  │   │   └── 核心母题 / 叙事站立位置 / 留白位置与类型 / 对真相的态度
  │   ├── buildStructuralStyleSection(styleRole)  [:280]
  │   │   └── 段落模式 / 视角切换频率 / 信息释放密度 / 悬念钩子位置 / 对话叙述比例 / 修辞手法偏好 / 时间处理方式 / 环境描写功能
  │   └── narrativeConstraint（描写精度边界 / 情感呈现禁区 / 信息释放节制 / 对话沉默规则 / 高潮收束克制）
  ├── L3 层（风格指纹）：buildL3Block(styleRole)  [:652]
  │   ├── sentenceRhythm / endingRule / dialogueStyle / blankRule
  │   ├── philosophyExposure / narrativeTemperature / technicalMode
  │   ├── additionalConstraints（同时处理 string[] 与 string 换行分割）
  │   └── emotionalResonance（trim() 非空才注入"- 情感共鸣：..."行）
  └── Guidance Layer：buildGuidanceLayer(styleRole)  [:705]
  ↓
ContextWeaverOutput.messages → LLMService
```

### 关键约束

- `StyleFingerprint` 必须包含 `emotionalResonance`（第 8 字段），从 DB → `styleRowToCard` → IPC → Store → `buildL3Block` 完整传递。
- `buildL3Block` 对 `additionalConstraints` 必须同时处理 `string[]` 与 `string`（按换行符分割）两种类型，可用 `as any` 绕过类型窄化。
- `parseStyleJson` 必须保留 `narrativeConstraint`，对四层新格式 / `{ style: {...} }` 包裹 / 直接对象三种分支统一 `normalizeStyleFingerprint` 兜底。
- `importStyle` 必须使用 `StyleCard` 格式（`parameters` 字段）而非 `StyleRole`（`config` 字段）。
- `style:*` IPC 必须实现，数据迁移至 `style_roles` 表。

## 10.5 theater（交互剧场）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 函数 | `registerTheaterIpcHandlers` | `electron-main/ipc/theater.ts:23` |
| IPC | `theater:send` | `electron-main/ipc/theater.ts:28` |
| IPC | `theater:save-dialogue-example` / `theater:insert-to-editor` / `theater:clear-history` / `theater:load-messages` / `theater:insert-all` / `theater:update-scene` / `theater:add-character` | `electron-main/ipc/theater.ts` |
| 类型 | `TheaterMessage` | `src/stores/theater.ts:36` |
| 类型 | `TheaterControls` | `electron-main/types/creation.ts:33` |
| 函数 | `buildTheaterInstructions` | `electron-main/services/context-weaver/system-builders.ts:516` |
| Store | `useTheaterStore` | `src/stores/theater.ts` |

### 完整数据流

```
theaterStore.send(userInput, mode)  (mode: 'ask' | 'god')
  ↓
构造 payload: { mode, messages: ChatMessage[], activeCharacters, worldbookEntries, styleRole, theaterControls }
  ↓
ipcRenderer.invoke('theater:send', payload)
  ↓
ipcMain.handle('theater:send')  [theater.ts:28]
  ↓
weaveContext(ContextWeaverInput)  [ContextWeaver.ts:273]
  ├── buildTheaterInstructions(theaterControls, activeCharacters)  [system-builders.ts:516]
  │   ├── responseLength / emotionalIntensity / dialogueDensity / narrationRatio
  │   ├── narrativeStyle / contextHint
  │   └── characterHints: Record<string, string>
  └── 组装 SystemMessage + UserMessage
  ↓
LLMService.call(messages, options)
  ↓
AiPolisher.polish(text)  按 aiLevel 触发 L3 后处理
  ↓
parseTheaterResponse(text) → 解析角色对话（speaker / content / charClass）
  ↓
theaterStore.messages.push(...parsedMessages)  (TheaterMessage[])
  ↓
theater:save-dialogue-example IPC → 持久化对白样例到 characters 表
  ↓
theater:insert-to-editor / theater:insert-all IPC → 写入 writingStore.editorContent
  ↓
db:chat-history:save IPC → chat_history 表持久化
```

### 关键约束

- `theater:*` IPC 必须完整实现（send / save-dialogue-example / insert-to-editor / clear-history / load-messages / insert-all / update-scene / add-character）。
- `theater.insertToEditor` 必须修复 `'y is not a function'` 压缩后函数引用错误。
- `theater.send` 的 payload 必须使用具体类型（`ChatMessage[]` / `WorldbookEntry[]` / `CharacterCard[]` / `StyleRole`），不可 `any[]`。
- 剧场模式必须统一为 `ask` / `god`（旧 inquiry/simulation 已废弃）。
- `TheaterMessage.role` 必须与 DB schema 对齐（`system` / `author` / `character` / `god`）。

## 10.6 distill（蒸馏）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 类型 | `DistillResult` / `DistillMode` | `electron-main/types/distill.ts:24` / `:9` |
| 函数 | `executeDistill` | `electron-main/ipc/distill-deep.ts:32` |
| 函数 | `registerDistillDeepIpcHandlers` | `electron-main/ipc/distill-deep.ts:219` |
| IPC | `distill:run` / `distill:cancel` / `deep:evaluate` | `electron-main/ipc/distill-deep.ts:226` |
| 函数 | `segmentText` | `electron-main/workers/distill-worker-entry.ts:171` |
| 函数 | `parseCharacterJson` | `electron-main/workers/distill-worker-entry.ts:371` |
| 函数 | `parseWorldbookJson` | `electron-main/workers/distill-worker-entry.ts:422` |
| 函数 | `parseStyleJson` | `electron-main/workers/distill-worker-entry.ts:494` |
| 函数 | `parsePresetJson` | `electron-main/workers/distill-worker-entry.ts:1353` |
| 函数 | `deduplicateCharacters` / `deduplicateWorldbookEntries` | `electron-main/workers/distill-worker-entry.ts:402` / `:544` |
| 函数 | `isCharacterResult` / `isWorldbookResult` / `isStyleResult` / `isPresetResult` | `electron-main/types/guards.ts:11` / `:21` / `:32` / `:39` |
| Worker | `DistillWorker` | `electron-main/workers/DistillWorker.ts` |
| 常量 | `DISTILL_TOTAL_TIMEOUT_MS` / `DISTILL_SEGMENT_CHAR_LIMIT` / `DISTILL_MAX_TOKENS_MAP` | `electron-main/config/constants.ts` |

### 完整数据流

```
前端触发蒸馏按钮（设定/角色工坊/风格实验室）
  ↓
ipcRenderer.invoke('distill:run', text, { mode, selectedModel?, humanityLevel?, projectId? })
  ↓
ipcMain.handle('distill:run')  [distill-deep.ts:226]
  ↓
executeDistill(text, options, sender)  [distill-deep.ts:32]
  ↓
new DistillWorker()  (Worker Thread，禁止 import Electron/DB/Logger)
  ↓
DistillWorker 内部：
  ├── segmentText(text, DISTILL_SEGMENT_CHAR_LIMIT) → string[]  [distill-worker-entry.ts:171]
  ├── for each segment:
  │   ├── 选择 Prompt: DEEP_CHARACTER_EXTRACT / DEEP_WORLDBUILDING_EXTRACT / DEEP_STYLE_EXTRACT / DEEP_PRESET_EXTRACT
  │   ├── LLMService.call(segment, { maxTokens: 8192, model: selectedModel })
  │   ├── computeDynamicTimeout(textLength, isLocal, maxTokens)  [utils/dynamicTimeout.ts:42]
  │   └── extractJson(text) → extractCompleteJsonObjects（处理截断）+ 3 次重试
  ├── parseCharacterJson / parseWorldbookJson / parseStyleJson / parsePresetJson
  ├── deduplicateCharacters / deduplicateWorldbookEntries（与已有数据去重）
  ├── checkCharacterFieldCompleteness / checkWorldbookFieldCompleteness / checkStyleFieldCompleteness
  └── postMessage({ success, mode, result }) → 主进程
  ↓
主进程 executeDistill 接收 worker 消息
  ↓
类型守卫分流：
  ├── isCharacterResult(r) → characterTransform.characterCardToRow → INSERT characters / character_fields
  ├── isWorldbookResult(r) → worldbookTransform.worldbookEntryToRow → INSERT worldbook_entries
  ├── isStyleResult(r)     → styleTransform.styleCardToRow → INSERT style_cards
  └── isPresetResult(r)    → presetRowToCard → INSERT presets
  ↓
sender.send('distill:progress', { phase, round, currentSegment, totalSegments })
  ↓
sender.send('distill:done', { success, mode, result? })
  ↓
前端 store 更新（character/worldbook/style store 重新 loadXxx()）
  ↓
可选：deep:evaluate IPC → EvaluateService.evaluateDistillResult → 生成评估报告
```

### 关键约束

- Worker 文件不得 import Electron / DB / Logger，只能 `worker_threads` + 自包含逻辑。
- 蒸馏 LLM 调用 `maxTokens = 8192`；OpenAI 兼容 API body 必须含 `max_tokens`，Anthropic 用 `config.maxTokens || 4096`。
- 整体超时 3600s（60 分钟），单段超时 600s（10 分钟），整体必须 > 单段；超时由 `computeDynamicTimeout` 动态计算（30s + 每 500 字 10s + 每 4096 tokens 30s，本地模型 ×3，上限 600s）。
- 最大并发 `MAX_CONCURRENT_DISTILL = 3`。
- `distill-worker-entry.ts` 必须定义三种返回类型 TS 接口 + 类型守卫；主进程消费位置必须用类型守卫区分 `DistillResult` 联合类型后再写 DB。
- `isCharacterResult/isWorldbookResult` 必须对 `r[0]` 做 `null/typeof` 检查防止 `TypeError`；`isStyleResult` 必须检查判别字段 `'styleFingerprint' in r || 'sentenceRhythm' in r`。
- `parseCharacterJson/parseWorldbookJson` 必须有 `extractCompleteJsonObjects` 处理截断 + 3 次重试 + 调试日志。
- 旧 `character:distill` IPC 标记废弃并转发到 `distill:run`，过渡期保留兼容。
- 深度分析替代现有蒸馏功能，不再保留两套 Prompt。

## 10.7 import-export（导入导出）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 函数 | `registerProjectIpcHandlers` | `electron-main/ipc/project.ts:39` |
| IPC | `project:export` | `electron-main/ipc/project.ts:315` |
| IPC | `project:import` | `electron-main/ipc/project.ts:496` |
| IPC | `project:import-confirm` | `electron-main/ipc/project.ts` |
| IPC | `project:switch` / `project:create` / `project:open` / `project:delete` / `project:stats` | `electron-main/ipc/project.ts` |
| 类型 | `ProjectImportMeta` | `electron-main/types/common.ts:66` |
| 函数 | `isPathSafe` | `electron-main/ipc/helpers.ts:94` |
| 函数 | `normalizeProjectId` | `electron-main/ipc/helpers.ts:75` |

### 完整数据流

```
========== 导出 ==========
settingsStore / writingStore 触发"导出项目"
  ↓
ipcRenderer.invoke('project:export', projectId, { mode: 'default' | 'custom' })
  ↓
ipcMain.handle('project:export')  [project.ts:315]
  ↓
查询项目所有表数据：
  ├── projects (单条，排除 is_deleted=1)
  ├── volumes
  ├── chapters (WHERE is_deleted = 0)
  ├── characters + character_fields + character_relations (WHERE is_deleted = 0)
  ├── worldbook_entries + worldbook_relations (WHERE is_deleted = 0)
  ├── style_cards (WHERE is_deleted = 0)
  ├── presets
  ├── chat_history
  └── creation_drafts
  ↓
mode === 'custom' 时执行脱敏（移除 API key / 用户路径 / 日志）
  ↓
JSZip 打包为 .sillynovel 文件
  ↓
dialog:save IPC → 用户选择保存路径
  ↓
isPathSafe(filePath) 校验路径白名单  [helpers.ts:94]
  ↓
fs.writeFileSync(targetPath, zipBuffer)
  ↓
返回 { success: true, path: targetPath }

========== 导入 ==========
ipcRenderer.invoke('project:import', filePath)
  ↓
ipcMain.handle('project:import')  [project.ts:496]
  ↓
isPathSafe(filePath) 校验路径
  ↓
fs.statSync 校验文件大小（防止过大文件）
  ↓
JSZip.loadAsync(fileBuffer)
  ↓
解析 meta.json → ProjectImportMeta
  ├── 检查 projectId 是否已存在（conflict = true/false）
  └── 缓存 importMeta 到 importMetaCache（带 TTL 定时器）
  ↓
返回 { projectId, conflict, meta } 给前端
  ↓
（用户确认覆盖后）
ipcRenderer.invoke('project:import-confirm', filePath)
  ↓
解压并按表顺序事务写入：
  ├── BEGIN TRANSACTION
  ├── INSERT projects ... ON CONFLICT(id) DO UPDATE (含 is_deleted = 0, deleted_at = NULL 恢复软删)
  ├── INSERT volumes ...
  ├── INSERT chapters ... ON CONFLICT(id) DO UPDATE
  ├── INSERT characters ... ON CONFLICT(id) DO UPDATE
  ├── INSERT character_fields ...
  ├── INSERT worldbook_entries ... ON CONFLICT(id) DO UPDATE
  ├── INSERT style_cards ... ON CONFLICT(id) DO UPDATE
  ├── INSERT presets ...
  ├── INSERT chat_history ...
  └── COMMIT
  ↓
清理 importMetaCache 对应条目
  ↓
project:switch IPC 切换到新项目
  ↓
writingStore / characterStore / worldbookStore / styleStore 重新 loadXxx()
```

### 关键约束

- 导入导出 IPC 必须实现：`project:switch` / `create` / `open` / `delete` / `stats` / `export` / `import` / `import-confirm`。
- 导入文件路径必须经 `isPathSafe` 白名单校验，禁止越权访问。
- 软删除条目导入时必须通过 `ON CONFLICT(id) DO UPDATE` 恢复（`is_deleted = 0, deleted_at = NULL`）。
- 数据库快照必须支持脱敏导出（`mode: 'custom'`）。
- `importMetaCache` 必须设置 TTL 自动清理。

## 10.8 crash-recovery（崩溃恢复）

### 涉及符号

| 类型 | 符号 | 位置 |
|------|------|------|
| 函数 | `startCrashRecoverySnapshot` | `src/stores/writing.ts:80` |
| 函数 | `stopCrashRecoverySnapshot` | `src/stores/writing.ts:106` |
| 函数 | `clearCrashRecoverySnapshot` | `src/stores/writing.ts:114` |
| 函数 | `getCrashRecoverySnapshot` | `src/stores/writing.ts:123` |
| Store | `useWritingStore` | `src/stores/writing.ts:133` |

### 完整数据流

```
========== 启动快照 ==========
App.vue onMounted 或 WriterView onMounted
  ↓
startCrashRecoverySnapshot(
  getEditorContent: () => writingStore.editorContent,
  getChapterId: () => projectCtx.currentChapterId,
  getCurrentProjectId: () => projectCtx.currentProjectId,
)  [writing.ts:80]
  ↓
setInterval(callback, 5000)  // 每 5 秒触发
  ↓
callback:
  ├── content = getEditorContent()
  ├── chapterId = getChapterId()
  ├── currentProjectId = getCurrentProjectId()
  └── if (content && chapterId):
      localStorage.setItem('crashRecovery:snapshot', JSON.stringify({
        content, chapterId, currentProjectId, timestamp: Date.now()
      }))

========== 崩溃检测与恢复 ==========
App 启动（下次开启）
  ↓
getCrashRecoverySnapshot()  [writing.ts:123]
  ↓
读取 localStorage['crashRecovery:snapshot']
  ├── 无快照 → 跳过恢复
  └── 有快照 → JSON.parse
      ↓
      校验 currentProjectId 是否匹配当前项目
      ↓
      弹出恢复确认弹窗（Naive UI n-dialog）
      ├── 用户点击"恢复"：
      │   ├── writingStore.editorContent = snapshot.content
      │   ├── projectCtx.setCurrentChapter(snapshot.chapterId)
      │   ├── 触发 db:chapter:save IPC 持久化
      │   └── clearCrashRecoverySnapshot()  [writing.ts:114]
      └── 用户点击"放弃"：
          └── clearCrashRecoverySnapshot()

========== 正常退出清理 ==========
window.onbeforeunload 或 App.vue onUnmounted
  ↓
stopCrashRecoverySnapshot()  [writing.ts:106]
  ↓
clearInterval(crashRecoveryTimer)
  ↓
clearCrashRecoverySnapshot()
  ↓
localStorage.removeItem('crashRecovery:snapshot')
```

### 关键约束

- 快照间隔固定 5 秒，写入 `localStorage`（key: `crashRecovery:snapshot`）。
- 快照必须包含 `currentProjectId` 字段，恢复时校验项目归属，防止跨项目误恢复。
- `localStorage` 满或禁用时静默处理（try-catch 空捕获），不得抛错。
- 正常退出（保存成功 / 用户主动放弃）必须 `clearCrashRecoverySnapshot` 清理。
- 启动时若发现快照存在，必须弹出恢复确认弹窗，不得静默覆盖现有内容。

---

# 11. 硬约束与开发规范

本章整理自 `project_memory.md`，共 103 条硬约束，按 7 类组织。所有约束为项目必须遵守的红线规则，新代码必须满足，旧代码不满足的需在审计中修复。

## 11.1 架构约束（进程模型 / Worker / IPC / 模块划分）

- [ ] UI 必须实现与设计稿像素级还原，无颜色/尺寸/字体不一致
- [ ] 所有 LLM 请求必须由主进程代理，渲染进程禁止直接网络访问
- [ ] 所有用户数据必须本地存储
- [ ] Worker 文件不得 import Electron / DB / Logger，只能用 `worker_threads` + 自包含逻辑
- [ ] `style:*` IPC 必须实现，数据迁移到 `style_roles` 表
- [ ] `theater:*` IPC 必须实现（send / save-dialogue-example / insert-to-editor / clear-history / load-messages / insert-all / update-scene / add-character）
- [ ] `worldbook:triggered` 事件必须推送到前端
- [ ] `ai:stream-chunk` / `ai:stream-done` / `ai:stream-progress` / `ai:stream-error` 事件流必须完整
- [ ] `character:load` / `create` / `update-field` / `distill` / `save-dialogue-example` IPC 必须实现
- [ ] `chapter:load` / `close` IPC 必须实现
- [ ] `search:open` / `query` IPC 必须实现
- [ ] `shortcut:register` / `unregister` IPC 必须实现
- [ ] 蒸馏 LLM 调用职责必须纠正：Worker 不直接调 LLM，由主进程 LLMService 调用
- [ ] `project:switch` / `create` / `open` / `delete` IPC 必须实现
- [ ] `worldbook:load-entry` / `create-entry` / `extract-from-text` / `export` IPC 必须实现
- [ ] `log:write`、`app:get-user-data-path` IPC 必须实现
- [ ] `trash:list` 与 `trash:restore` IPC 必须实现，支持查看和恢复软删除项
- [ ] `worldbookStore.loadEntries()` 必须始终接收 `projectId` 参数（默认当前项目 ID），防止跨项目数据污染
- [ ] `worldbookStore` 的 `createEntry / saveEntry / deleteEntry / extractFromText` 必须显式传 `projectId` 调用 `loadEntries()`
- [ ] `character:distill` IPC 标记废弃并转发到 `distill:run`，过渡期保留兼容旧前端

## 11.2 LLM 约束（ContextWeaver / L1/L2/L3 / 超时 / 并发 / 端点）

- [ ] 所有创作类 LLM 调用（`ai:call` / `ai:call-stream`）必须经 `ContextWeaver` 处理；蒸馏/深度分析使用专用提取 Prompt（`DEEP_*_EXTRACT_PROMPT`）旁路
- [ ] `ContextWeaver` 必须按特定顺序处理消息：system（全局指令 → customSystemPrefix → L1 去 AI → 风格角色描述 → 仲裁框架 PREAMBLE → L1 → L2_HEADER → L2 block → L3_HEADER → L3 block → L4_EPILOGUE → 引导层）；user（场景 → author_note → P2 关系 → 仲裁提示 → 用户输入）；history 作为独立消息位于 user 之前
- [ ] 占位符 `{{char:XX}}` 必须用正则 `/\{\{char:(.+?)\}\}/g` 替换为扩展指令
- [ ] 当 `totalTokens > 32000` 时裁剪历史，移除最早条目，保留最近 10 轮
- [ ] LLM 调用必须使用 OpenAI 兼容端点 `/v1/chat/completions`，SSE 流式；默认端点 `https://api.deepseek.com/v1`，模型 `deepseek-v4-flash`
- [ ] Semaphore 并发设置：`maxConcurrency` 默认 3，Semaphore max=3/2
- [ ] `ContextWeaverOutput` 必须返回 `{ messages: ChatMessage[]; triggeredEntries; estimatedTokens; metadata: { totalTokens; systemTokens; userTokens; weaverDurationMs } }`
- [ ] `callStream` 的 `taskId` 过滤必须先异步 preload 获取 taskId，再在监听器内按 `data.taskId !== taskId` 过滤
- [ ] L3 后处理（AiPolisher）必须集成到 `ai:call` 工作流用于去 AI 化
- [ ] L2 参数必须与 `humanityLevel` 联动，base ± 0.05，而非固定 `rand(0.7, 1.1)`
- [ ] L3 必须保留 `originalText` 用于 UI 撤销
- [ ] L2 日志必须记录 `frequency_penalty` / `presence_penalty`
- [ ] Anthropic 原生 API 必须实现
- [ ] `callStream` API 必须等流式完成才 resolve；渲染端 `editorContent` 必须在 LLM 调用成功后更新
- [ ] 续写后必须用正则 `/\{\{char:[^}]+\}\}//g` 自动清除 `editorContent` 中的角色占位符
- [ ] L3 后处理（`aiPolisher.polish`）必须在 `ai:call-stream` 流式完成后、返回渲染进程前调用，仅当 `aiLevel` 为 `medium` 或 `heavy`（注意：`aiLevel` 是字符串枚举 `'off'|'light'|'medium'|'heavy'` 控制 L1 指令与 L3 触发；`humanityLevel` 是独立数值 0-1 控制 L2 扰动）
- [ ] 蒸馏场景 LLM 调用必须设置 `maxTokens = 8192`
- [ ] OpenAI 兼容 API 请求 body 必须包含 `max_tokens` 参数；Anthropic API 使用 `config.maxTokens || 4096`
- [ ] 蒸馏 JSON 解析必须新增 `extractCompleteJsonObjects` 处理截断，`parseCharacterJson` / `parseWorldbookJson` 新增 3 次重试及调试日志
- [ ] 自动修改 Prompt 仅做简单规则追加，不调整 few-shot 示例；评估需增加不同风格作品泛化测试
- [ ] `aiLevel`（字符串枚举）与 `humanityLevel`（数值 0-1）是两个独立参数：`aiLevel` 控制 L1 去 AI 指令选择与 L3 后处理触发；`humanityLevel` 控制 L2 扰动幅度（`temperature` ±0.05、`frequency_penalty` / `presence_penalty` 基准映射 light<0.4→0.1 / medium 0.4~0.7→0.3 / heavy≥0.7→0.5）
- [ ] 蒸馏整体超时上限 3600 秒（60 分钟），单段超时上限 600 秒（10 分钟），整体必须大于单段
- [ ] 所有 LLM 相关超时必须使用 `dynamicTimeout.ts` 的 `computeDynamicTimeout` 动态计算：30s + 每 500 字 10s + 每 4096 tokens 30s，本地模型 ×3，上限 600s
- [ ] 蒸馏任务最大并发数 `MAX_CONCURRENT_DISTILL = 3`

## 11.3 数据库约束（软删除 / is_deleted 过滤 / 迁移 / 表结构）

- [ ] `characters.role` 列 CHECK 约束已被 `002_remove_role_check.sql` 移除；应用层（character store / `character:create` IPC）负责限制 role 值为 `('protagonist','supporting','antagonist','group')`，DB 层不再强制
- [ ] 角色 / 世界书 / 项目 / 章节 / 风格卡所有 DELETE 必须使用软删除（`UPDATE ... SET is_deleted = 1, deleted_at = datetime('now')`），禁止硬删除
- [ ] 角色 / 世界书 / 项目 / 章节 / 风格卡所有 SELECT 必须包含 `WHERE is_deleted = 0` 过滤
- [ ] 删除角色关联的世界书条目必须按精确 ID（`char-wb-${character.id}`）匹配，禁止 `LIKE '%${row.name}%'`
- [ ] `volumes` 表无 `is_deleted` 列；INSERT 语句不得包含 `is_deleted`
- [ ] 旧外貌数据不自动迁移，UI 显示旧字符串，编辑后保存新格式
- [ ] 旧数据 `appearance_json` 为 NULL 时不包装进 `face` 字段，直接显示旧字符串

## 11.4 UI 约束（设计 token / 2K 适配 / Naive UI / 组件规范）

- [ ] UI 必须实现与设计稿像素级还原，无颜色/尺寸/字体不一致
- [ ] 所有 CSS 值必须使用 `tokens.css` 中的设计 token，禁止硬编码颜色值
- [ ] 写作编辑器工作区边界必须使用 CSS 变量（`--sidebar-width` / `--context-width`）调整大小，不得新增 grid 列；grid 保持 3 列布局
- [ ] `SettingsView` 必须包含"回收站"入口访问软删除项
- [ ] 需要 message/dialog 上下文的 Naive UI 组件必须在根级别包裹 `<n-message-provider>` 和 `<n-dialog-provider>`
- [ ] UI 必须包含 2K 分辨率（`min-width: 1920px` 且 `min-resolution: 1.5dppx`）媒体查询调整字号
- [ ] 世界书抽取对话框必须通过 CSS 类使用设计 token，禁止内联样式
- [ ] Titlebar 背景必须使用 `--bg-base-default`，所有页面保持一致样式
- [ ] 2K 分辨率字号调整：正文（10→11、11→12、12→13、13→14）、标题（16→18、20→22、22→24），保留行高和字重
- [ ] 世界书抽取对话框 UI 必须使用设计 token（`--text-default` / `--text-secondary` / `--text-tertiary` / `--border-neutral-l1` / `--bg-overlay-l2` / `--spacer-*` / `--radius-*`）匹配主设计风格
- [ ] Titlebar `variant-style-lab` 必须使用 `--bg-base-default` 背景消除浅色顶部不一致
- [ ] 深度分析面板固定在写作编辑器工具栏，进度分文本分段和评估迭代轮次两维度显示
- [ ] `DeepAnalysisPanel.vue` 的风格指纹预览区必须显示全部 9 个字段（含 `emotionalResonance`），注释标注"9 个字段"
- [ ] Electron 窗口必须隐藏原生菜单栏：`autoHideMenuBar: true`、`titleBarStyle: 'hidden'`、`main.ts` 中 `setMenuBarVisibility(false)`
- [ ] 左侧导航栏（`AppRail.vue`）必须作为窗口拖拽区域 `-webkit-app-region: drag`，按钮排除 `-webkit-app-region: no-drag`

## 11.5 错误处理约束（try-catch / 中文提示 / 日志）

- [ ] 所有 IPC handler、API 调用、数据库操作必须包含 try-catch 和日志
- [ ] 所有错误必须向用户显示中文提示，禁止暴露技术堆栈
- [ ] `theater.insertToEditor` 必须修复 `'y is not a function'` 压缩后函数引用错误
- [ ] `export:errorReport` 必须解决超时问题并生成包含日志的 ZIP 文件
- [ ] `onMounted` 中注册的所有事件监听器必须在 `onUnmounted` 中对应 `removeEventListener`
- [ ] 事件监听器应使用 `AbortController` 统一管理，便于一次性移除
- [ ] `worldbookStore` 在 `loadEntries()` 缺失 `projectId` 时必须记 error 并返回空数组

## 11.6 类型安全约束（IPC 类型 / Store 类型 / 深拷贝）

- [ ] `AiTaskType` 必须统一（`continue` / `polish` / `branch` vs `continue-write` / `rewrite` / `ask-character` / ...）
- [ ] 剧场模式必须统一（`inquiry` / `simulation` vs `ask` / `god`）
- [ ] `ChatMessage.role` 必须与 DB schema 对齐（`system` / `author` / `character` / `god` vs `system` / `user` / `assistant`）
- [ ] `continueWriting(cursorContext?: string)` 函数有可选 `cursorContext` 参数，默认回退到 `editorContent.value`
- [ ] Vue reactive proxy 对象在 IPC 序列化前必须通过 `JSON.parse(JSON.stringify())` 深拷贝为普通对象
- [ ] `distill-worker-entry.ts` 必须明确定义三种返回类型的 TypeScript 接口并做类型守卫（`isCharacterResult` / `isWorldbookResult` / `isStyleResult`），主进程 `executeDistill` 消费位置必须用类型守卫区分 `DistillResult` 联合类型后再写 DB
- [ ] `StyleFingerprint` 必须包含 `emotionalResonance` 字段（情感共鸣，第 8 字段），从 DB（`style_fingerprint_json`）→ `styleRowToCard` → IPC → Store → `ContextWeaver.buildL3Block` 完整传递；空字符串表示未提取，`buildL3Block` 仅当 `trim()` 非空时注入"- 情感共鸣：..."行
- [ ] `parseStyleJson` 必须保留 `narrativeConstraint` 字段（四层风格指纹升级修复）：LLM 返回四层新格式 `{ styleFingerprint, structuralStyle, authorFingerprint, narrativeConstraint }` 时必须携带，不可静默丢弃；旧格式（直接对象 / 包裹对象）保持兼容
- [ ] IPC 类型安全：`preload.ts` 暴露的 API 必须使用具体类型替代 `any`（如 `aiLevel: 'off'|'light'|'medium'|'heavy'`、`style:analyze` 返回 `Promise<{ success; fingerprint?; structuralStyle?; authorFingerprint?; narrativeConstraint?; error? }>`），关键 API 参数与返回值需与 `main.ts` handler 双向匹配
- [ ] Pinia Store 类型安全：`character` / `worldbook` / `writing` store 的 state/actions 必须使用具体类型替代 `any`，Vue reactive proxy 对象在 IPC 序列化前必须通过 `JSON.parse(JSON.stringify())` 深拷贝
- [ ] `EvaluateService` 的 `STYLE_FIELDS` 常量必须包含全部 9 个 `StyleFingerprint` 字段（含 `emotionalResonance`），`totalFields` 计算为 26（9+8+4+5），评估分母不可遗漏
- [ ] `parseStyleJson` 必须对所有分支（四层新格式、`{ style: {...} }` 包裹、直接对象）统一使用 `normalizeStyleFingerprint` 进行字段兜底（`narrativeTemperature=5` / `technicalMode=false` / `additionalConstraints=[]` / `emotionalResonance=''`），并使用 `sanitizeNarrativeConstraint` 对 `narrativeConstraint` 做"不适用"清洗（空字符串 / "无" / "没有" → "不适用"），与 `StyleAnalyzer` 路径保持一致
- [ ] `parseStyleJson` 旧格式 `{ style: {...} }` 分支必须检查是否同时携带 `structuralStyle` / `authorFingerprint` / `narrativeConstraint`，若存在则返回四层 `StyleDistillResult` 避免数据丢失
- [ ] 类型守卫 `isCharacterResult` / `isWorldbookResult` 必须对 `r[0]` 做 `null` / `typeof` 检查防止 `TypeError`；`isStyleResult` 必须检查判别字段（`'styleFingerprint' in r || 'sentenceRhythm' in r`）而非接受任意非空对象
- [ ] `ContextWeaver.buildL3Block` 对 `additionalConstraints` 必须同时处理数组（`string[]`）和字符串（按换行符分割）两种类型，使用 `as any` 绕过 TypeScript 类型窄化
- [ ] `importStyle` 必须使用 `StyleCard` 格式（`parameters` 字段）而非 `StyleRole` 格式（`config` 字段）；`parameters` 包含 `length` / `creativity` / `temperature`(0.5) / `injectWorldbook` / `injectCharacterCard` / `coherence`(0.5 数值非布尔)
- [ ] `ai:call` 和 `ai:call-stream` 的入参校验失败路径必须返回 `taskId: ''`（空字符串），与 `preload.ts` / `electron.d.ts` 声明的 `taskId: string` 类型匹配
- [ ] `electron.d.ts` 中 `ai.call` 的 input 必须为 `ContextWeaverInput`（非 `any`）；`theater.send` 的 payload 必须使用 `ChatMessage[]` / `WorldbookEntry[]` / `CharacterCard[]` / `StyleRole`（非 `any[]`）；`distill.run` 的 result 必须为 `DistillResult`（非 `any`）；`style.generateFromText` 的 `styleCard` 必须为 `StyleCard`（非 `any`）
- [ ] `onStreamDone` 回调类型必须包含 `originalText?: string` 和 `changed?: boolean` 字段；`weaver.build` 返回类型必须包含 `metadata?` 和 `success?` 字段
- [ ] `style.list` 返回类型保持 `any[]`（因 `src/stores/style.ts` 的 `StyleCard` 与 `electron-main/types` 的 `StyleCard` 的 `parameters` 类型形状不兼容，前者为具体对象后者为 `Record<string,any>`）

## 11.7 其他约束（打包 / CI / 记忆 / 命名）

- [ ] Vue 项目必须通过 `vue-tsc` 和 `vite build` 零错误
- [ ] `better-sqlite3` 必须使用 `prebuild-install` 下载 Electron 31（ABI 125）预编译二进制，避免版本不匹配崩溃
- [ ] Repack 流程必须强制同步生产依赖，防止残留旧 `.node` 文件
- [ ] 数据库快照必须支持脱敏导出
- [ ] 次要角色（罗罗、许雪萍、沉兵）因原文提及次数少（1-2 次），LLM 可能无法作为独立角色提取，非代码缺陷
- [ ] 黄金标准需包含 8 个角色（5 核心 + 3 次要），世界观条目替换为"1207 号宇宙"、"单程递归"等关键设定
- [ ] 语义相似度评估使用 2-gram Jaccard 而非词重叠率
- [ ] 黄金标准角色数统一为 8 个，评估需覆盖全部角色
- [ ] `StyleAnalyzer` 与 `deep-style-extract` Prompt 统一命名，明确调用关系
- [ ] 深度分析替代现有蒸馏功能，不再保留两套 Prompt
- [ ] 评估脚本迭代优化后需验证核心角色字段完整率≥85%、深度达标率≥80%，次要角色≥60%

---

# 12. 构建打包与运行

## 12.1 npm scripts 完整表格

| 命令 | 用途 | 备注 |
|------|------|------|
| `npm run dev` | 启动 Vite 开发服务器（含 Electron 主进程热重载） | `vite`，使用 `vite-plugin-electron` 自动启动 Electron |
| `npm test` | 运行单元测试 | `vitest run`，单次执行不监听 |
| `npm run test:e2e` | 运行端到端导入导出测试 | `node scripts/test-import-export.mjs` |
| `npm run build` | 类型检查 + 生产构建 | `node scripts/check-preload-sync.mjs && vue-tsc -b && vite build`，先校验 preload 同步再类型检查再构建 |
| `npm run build:icons` | 生成应用图标（PNG/ICO） | `node build-icons.mjs`，依赖 `sharp` 与 `to-ico` |
| `npm run pack` | 完整打包 Windows 安装包 | `npm run build:icons && npm run build && electron-builder --win`，输出到 `release2/` |
| `npm run pack:dir` | 仅打包解压目录（不生成安装器） | `npm run build:icons && npm run build && electron-builder --win --dir`，用于本地快速验证 |
| `npm run repack` | 重打包原生模块（better-sqlite3） | `node repack.mjs`，同步生产依赖并重新编译 `.node` 二进制 |
| `npm run preview` | 预览构建产物 | `vite preview`，启动本地静态服务器 |
| `npm run postinstall` | 安装后自动执行 | `electron-builder install-app-deps`，自动为 Electron 重装原生依赖 |
| `npm run update-index` | 生成代码索引 | `npx ts-node scripts/generate-arch-summary.ts`，输出 `architecture-summary.json` |
| `npm run postupdate-index` | 索引更新后提示 | `echo 'Index updated: architecture-summary.json'` |

## 12.2 vite 构建配置要点

`vite.config.ts` 关键配置：

| 配置项 | 值 | 说明 |
|--------|-----|------|
| `plugins.vue()` | 启用 | Vue 3 SFC 支持 |
| `plugins.electron()` | 双入口 | 主进程 `electron-main/main.ts` + Worker `electron-main/workers/distill-worker-entry.ts` |
| `plugins.renderer()` | 启用 | 渲染进程 Node 集成 |
| `plugins.copyMigrationsPlugin()` | 自定义 | `closeBundle` 阶段复制 `electron-main/db/migrations/*.sql` 到 `dist-electron/db/migrations/` |
| `plugins.copyPreloadPlugin()` | 自定义 | 复制 `electron-main/preload.cjs` 到 `dist-electron/preload/preload.cjs`（绕过 ESM 限制） |
| `electron[0].vite.build.outDir` | `dist-electron` | 主进程输出目录 |
| `electron[0].vite.build.rollupOptions.external` | `['better-sqlite3', 'electron-store']` | 原生模块与 Electron 专属依赖外部化，不打包进 bundle |
| `electron[1].entry` | `{ 'workers/distill-worker-entry': 'electron-main/workers/distill-worker-entry.ts' }` | Worker 入口，对象 key 形式保留 `workers/` 子目录路径 |
| `resolve.alias['@']` | `fileURLToPath(new URL('./src', import.meta.url))` | `@/` 路径别名指向 `src/` |
| `base` | 默认 `'/'` | 未显式指定 |
| `target` | 默认 | 未显式指定（使用 Vite 默认 ES 模块目标） |

注意事项：

- `preload.cjs` 必须以 CommonJS 格式独立维护（因 `package.json` 中 `"type": "module"`），不经 Vite 编译。
- 主进程与 Worker 都必须 `external: ['better-sqlite3', 'electron-store']`，避免把原生 `.node` 二进制打包进 JS bundle 导致加载失败。
- SQL 迁移文件需手动通过 `copyMigrationsPlugin` 复制到 `dist-electron`，MigrationService 在生产环境从该路径加载。

## 12.3 electron-builder 配置

`package.json` 的 `build` 字段配置：

| 配置项 | 值 | 说明 |
|--------|-----|------|
| `appId` | `com.sillynovel.app` | 应用唯一标识 |
| `productName` | `SillyNovel` | 安装包显示名称 |
| `directories.output` | `release2` | 打包输出目录 |
| `directories.buildResources` | `build-resources` | 构建资源目录（图标等） |
| `files` | `dist/**/*`、`dist-electron/**/*`、`package.json` | 打包进 asar 的文件白名单 |
| `asar` | `false` | **不启用 asar 打包**（因 better-sqlite3 原生模块需直接文件访问） |
| `asarUnpack` | `**/*.node`、`node_modules/better-sqlite3/**/*` | 即使 asar 启用也需解包的原生模块（此处为冗余保险） |
| `win.icon` | `build-resources/icon.ico` | Windows 应用图标 |
| `win.target` | `portable` (arch: `x64`) | 仅打包便携版可执行文件 |
| `portable.artifactName` | `SillyNovel-Portable-${version}.exe` | 便携版输出文件名 |

## 12.4 repack 流程（原生模块重打包）

`repack.mjs` 核心流程：

```
1. prebuild-install 下载 better-sqlite3 预编译二进制
   ├── 目标 ABI: 125 (Electron 31)
   ├── 目标平台: win32-x64
   └── 失败时回退到 node-gyp 编译
2. 强制同步生产依赖到 dist-electron/node_modules
   ├── 防止残留旧 .node 文件
   └── 复制 better-sqlite3 编译产物到打包目录
3. electron-builder install-app-deps
   └── 重新链接 Electron 兼容的原生模块
4. 校验 .node 二进制 ABI 版本与 Electron 31 匹配
```

关键约束：

- `better-sqlite3` 必须使用 `prebuild-install` 下载 Electron 31（ABI 125）预编译二进制，避免版本不匹配崩溃。
- Repack 流程必须强制同步生产依赖，防止残留旧 `.node` 文件。
- `postinstall` 钩子自动执行 `electron-builder install-app-deps`，安装依赖后自动为 Electron 重装原生模块。

## 12.5 better-sqlite3 预编译二进制

| 项 | 值 |
|----|----|
| 依赖版本 | `better-sqlite3@^12.11.1` |
| 目标 Electron | `^31.7.7` |
| 目标 ABI | 125 |
| 目标平台 | `win32-x64` |
| 下载工具 | `prebuild-install`（由 `better-sqlite3` 安装脚本自动调用） |
| 类型声明 | `@types/better-sqlite3@^7.6.13` |
| Vite 外部化 | `rollupOptions.external: ['better-sqlite3', ...]` |
| asar 处理 | `asar: false`（避免 .node 加载失败） |

## 12.6 CI workflow（update-indexes.yml）

`.github/workflows/update-indexes.yml` 配置：

| 项 | 值 |
|----|----|
| Workflow 名称 | `Update Code Index` |
| 触发条件 | `push` 到 `main` 分支，且 paths 包含 `src/**` 或 `electron-main/**` |
| 运行环境 | `ubuntu-latest` |
| 权限 | `contents: write`（用于提交索引更新） |
| Node 版本 | `20`（通过 `actions/setup-node@v4`） |

执行步骤：

1. `actions/checkout@v4` 检出代码
2. `actions/setup-node@v4` 配置 Node 20
3. `npm ci` 安装依赖（严格按 lockfile）
4. `npm run update-index` 执行 `npx ts-node scripts/generate-arch-summary.ts` 生成 `architecture-summary.json`
5. 提交并推送索引更新（若 `git diff --staged --quiet` 检测到变化）：
   - 配置 `github-actions[bot]` 用户
   - `git add architecture-summary.json`
   - `git commit -m "chore: update code index"`
   - `git push`

## 12.7 tsconfig references 模式

项目采用 TypeScript Project References 模式，根 `tsconfig.json` 仅作聚合：

```json
{
  "files": [],
  "references": [
    { "path": "./tsconfig.app.json" },
    { "path": "./tsconfig.node.json" },
    { "path": "./tsconfig.electron.json" }
  ]
}
```

### tsconfig.app.json（渲染进程）

| 项 | 值 |
|----|----|
| `target` | `ES2020` |
| `module` | `ESNext` |
| `moduleResolution` | `bundler` |
| `lib` | `["ES2020", "DOM", "DOM.Iterable"]` |
| `strict` | `true` |
| `noUnusedLocals` | `true` |
| `noUnusedParameters` | `true` |
| `noFallthroughCasesInSwitch` | `true` |
| `noEmit` | `true`（由 Vite 负责产物） |
| `jsx` | `preserve` |
| `isolatedModules` | `true` |
| `moduleDetection` | `force` |
| `allowImportingTsExtensions` | `true` |
| `paths` | `@/* → src/*` |
| `include` | `src/**/*.ts`、`src/**/*.tsx`、`src/**/*.vue` |

### tsconfig.node.json（构建脚本）

| 项 | 值 |
|----|----|
| `target` | `ES2022` |
| `module` | `ESNext` |
| `lib` | `["ES2023"]` |
| `types` | `["node"]` |
| `strict` | `true` |
| `noEmit` | `true` |
| `include` | `vite.config.ts` |

### tsconfig.electron.json（主进程 / Worker）

| 项 | 值 |
|----|----|
| `target` | `ES2022` |
| `module` | `ESNext` |
| `moduleResolution` | `bundler` |
| `lib` | `["ES2023"]` |
| `types` | `["node"]` |
| `strict` | `true` |
| `noEmit` | `true` |
| `composite` | `true`（启用复合项目支持） |
| `esModuleInterop` | `true` |
| `resolveJsonModule` | `true` |
| `paths` | `@/* → src/*`（与 app 对齐，供 `src/utils/sliderTiers.ts` 等共享文件使用） |
| `include` | `electron-main/**/*.ts`、`src/shared/**/*.ts`、`src/data/sliderTiers.ts`、`src/utils/sliderTiers.ts` |

## 12.8 开发环境要求

| 项 | 要求 | 说明 |
|----|------|------|
| Node.js | `^20` | CI 使用 Node 20，本地建议对齐 |
| npm | `^10` | 随 Node 20 自带 |
| 操作系统 | Windows 10/11 x64 | 主打包平台，repack 流程依赖 win32-x64 预编译二进制 |
| Electron | `^31.7.7` | ABI 125 |
| Vite | `^6.0.5` | 构建工具 |
| Vue | `^3.5.13` | 渲染框架 |
| TypeScript | `~5.7.2` | 类型系统 |
| vue-tsc | `^2.2.0` | Vue 类型检查 |
| Python | 3.x（仅 rebuild 时需要） | `node-gyp` 编译原生模块备用 |
| Visual Studio Build Tools | 2019+（仅 rebuild 时需要） | Windows 下 `node-gyp` 编译 C++ |

## 12.9 构建产物结构

```
release2/
├── win-unpacked/                    # 解压版（pack:dir 产物）
│   ├── SillyNovel.exe
│   ├── resources/
│   │   └── app/
│   │       ├── dist/                # 渲染进程产物（index.html + assets/）
│   │       ├── dist-electron/       # 主进程产物
│   │       │   ├── main.js
│   │       │   ├── preload/
│   │       │   │   └── preload.cjs
│   │       │   ├── workers/
│   │       │   │   └── distill-worker-entry.js
│   │       │   └── db/
│   │       │       └── migrations/
│   │       │           └── 001_init.sql
│   │       └── package.json
│   ├── *.dll                        # Electron 运行时依赖
│   └── locales/                     # 国际化资源
└── SillyNovel-Portable-0.1.0.exe    # 便携版可执行文件（pack 产物）
```

## 12.10 关键构建脚本说明

### check-preload-sync.mjs

`npm run build` 前置步骤，校验 `electron-main/preload.cjs`（CommonJS）与 `electron-main/preload.ts`（TypeScript 类型声明）的 API 表面一致，防止类型与运行时漂移。

### generate-arch-summary.ts

由 `npm run update-index` 调用，使用 `ts-morph` 静态分析 `src/` 与 `electron-main/` 下所有 TypeScript 文件，提取：

- 每个 module 的导出符号、函数签名、import 依赖
- IPC handler 注册列表（从 `ipcMain.handle` 调用静态推断）
- 类型定义与字段结构

输出 `architecture-summary.json`，供代码索引系统、文档生成、IDE 智能提示消费。

### repack.mjs

详见 12.4 节，负责 better-sqlite3 原生模块的下载、同步与 ABI 校验。

### build-icons.mjs

使用 `sharp` 与 `to-ico` 从 `UI/app-icon-1024.jpg` 生成：

- `build-resources/icon.png`（1024×1024 PNG）
- `build-resources/icon.ico`（多尺寸 ICO，含 256/128/64/48/32/16）
- `public/assets/app-icon-*.jpg/png`（不同尺寸的应用图标资源）


---

