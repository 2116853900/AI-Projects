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
