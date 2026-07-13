<!-- 第 1/5 部分 -->

# SillyNovel — AI 驱动的小说创作桌面应用

一句话描述：基于 Electron + Vue 3 的离线优先 AI 小说创作工具，支持角色卡管理、世界书三级记忆、四层风格指纹、上下文编织引擎、交互剧场和深度创作资产提取。

---

## 1. 项目概述

### 软件定位
SillyNovel 是一款面向中文小说创作者的桌面端 AI 辅助创作工具。核心理念是"角色卡即灵魂、世界书即记忆、上下文编织引擎即笔法、交互剧场即灵感"。所有用户数据存储在本地 SQLite 数据库，AI 调用通过主进程代理，渲染进程禁止直接网络访问。

### 目标用户
- 中文长篇/中篇/短篇小说创作者
- 需要 AI 辅助续写、仿写、风格模仿的作者
- 重视数据隐私（离线优先、不上传创作内容）的用户

### 核心使用场景
1. **写作编辑器**：Milkdown Markdown 编辑器 + 章节树目录 + 浮动工具栏（续写/仿写/询问角色/世界书/排版/字体）+ 右侧上下文面板（世界书/角色/风格/分支/写作建议）
2. **创作模块**：19 项高阶创作控制项 + 预设方案 + 冲突检测 + 三模式（写作/续写/仿写）+ 输出区 + 评估微调
3. **角色工坊**：角色卡网格 + 详情面板（深度字段：多层人格/思想碎片/反应模式/结构化外貌/秘密/场景切片/歧义性）+ 深度分析提取
4. **世界书房**：P0/P1/P2 三级记忆架构 + P2 关系网络 + 关键词触发 + 注入统计柱状图
5. **风格实验室**：四层风格指纹（技术性 9 字段 + 结构性 8 字段 + 作者思想 4 字段 + 叙事约束 5 字段）+ 风格卡管理 + 分支生成 + 历史记录
6. **交互剧场**：角色多轮对话（询问模式/推演模式）+ 消息可插入正文 + 张力曲线图 + 反应时间线
7. **深度分析**：从小说文本提取角色卡/世界书条目/风格指纹/创作预设，支持分段并发 + 字段完整率检查 + 批量导入

### 技术选型总览与选型理由

| 技术 | 版本 | 选型理由 |
|------|------|----------|
| Electron | ^31.7.7 | 跨平台桌面应用，Node.js 生态完整，支持 Worker Threads |
| Vue 3 | ^3.5.13 | Composition API + `<script setup>` 语法简洁，响应式系统成熟 |
| Pinia | ^3.0.4 | Vue 3 官方推荐状态管理，TypeScript 友好 |
| Vue Router | ^4.5.0 | hash 模式适配 Electron `file://` 协议 |
| Naive UI | ^2.40.1 | 仅用 NConfigProvider + 离散 API（message/dialog），UI 全部自建 |
| better-sqlite3 | ^12.11.1 | 同步 SQLite 访问，性能优于异步驱动，WAL 模式支持并发读 |
| electron-store | ^10.1.0 | 配置持久化，支持 safeStorage 加密 API Key |
| Milkdown | ^7.21.2 | 可扩展的 Markdown 编辑器，支持 ProseMirror 插件 |
| Vite | ^6.0.5 | 快速 HMR 开发体验，vite-plugin-electron 集成 Electron 构建 |
| TypeScript | ~5.7.2 | 全栈类型安全，vue-tsc 编译时类型检查 |
| gpt-tokenizer | ^2.9.0 | Token 预估，用于 ContextWeaver 上下文截断 |
| JSZip | ^3.10.1 | 错误报告打包（日志 + 截图） |
| sharp / to-ico | ^0.35.3 / ^1.1.5 | 应用图标转换（JPG → ICO/PNG） |

### 关键时间点与阶段决策

| 阶段 | 决策 | 原因 |
|------|------|------|
| 项目初期 | 选择 Electron 而非 Tauri | 需要 Worker Threads + better-sqlite3 同步访问 + 生态成熟 |
| UI 构建 | 从 5 个 HTML 原型文件重建 Vue 组件 | 原型验证布局后，用 Vue 3 组件化实现 |
| 数据库 | 选择 better-sqlite3 而非 sql.js | 同步 API 简化代码，WAL 模式性能更好，无需手动加载 WASM |
| UI 库 | 仅用 Naive UI 的 ConfigProvider + 离散 API | 设计规范要求像素级还原，自建 UI 避免 Naive UI 默认样式干扰 |
| 打包 | 禁用 asar + dir 模式 | NSIS portable 包装器无法启动 electron.exe 子进程，改用目录模式 + C# 启动器 |
| 风格指纹 | 从一层升级到四层 | 一层技术性指纹不够，增加结构性/作者思想/叙事约束三层提升风格还原度 |
| 蒸馏 | 深度分析替代蒸馏 | 统一为一套 Prompt，不再保留两套蒸馏/深度分析 Prompt |
| 软删除 | 所有 DELETE 改为软删除 | 用户数据安全，支持回收站恢复 |

---

## 2. 完整文件清单与说明

### 根目录文件

| 文件路径 | 职责说明 | 为何需要 | 缺失影响 |
|----------|----------|----------|----------|
| `package.json` | 项目配置、依赖声明、npm scripts、electron-builder 配置 | 项目入口和构建定义 | 无法构建运行 |
| `index.html` | Vite 入口 HTML | Vue 应用挂载点 | 白屏 |
| `vite.config.ts` | Vite 构建配置 + Electron 插件 + 迁移/preload 复制 | 前端+主进程构建 | 构建失败 |
| `tsconfig.json` | TypeScript solution 风格根配置 | 引用三个子 tsconfig | 类型检查不工作 |
| `tsconfig.app.json` | 渲染进程 TypeScript 配置 | 渲染进程类型检查 | 渲染进程类型错误 |
| `tsconfig.node.json` | Node 端 TypeScript 配置 | vite.config 类型检查 | vite 配置类型错误 |
| `tsconfig.electron.json` | Electron 主进程 TypeScript 配置 | 主进程类型检查 | 主进程类型错误 |
| `.gitignore` | Git 忽略规则 | 避免提交构建产物 | 仓库膨胀 |
| `repack.mjs` | 一键重新打包脚本（6 步） | 简化打包流程 | 需手动执行多步 |
| `rebuild-native.mjs` | better-sqlite3 源码重编译 | Electron ABI 匹配 | 数据库崩溃 |
| `build-icons.mjs` | 图标转换脚本 | 生成 ICO/PNG 图标 | 无应用图标 |
| `launcher.cs` | C# 启动器源码 | 编译为无窗口 SillyNovel.exe | 无法隐藏命令行窗口 |
| `SillyNovel核心研发纲要（最终版）.md` | 核心研发权威文档 | 后续开发唯一依据 | 开发方向偏离 |
| `SillyNovel-UI设计规范文档.md` | UI 不可变规范 | UI 开发参考 | UI 不一致 |
| `SillyNovel-UI开发参考.md` | 前端开发快速参考 | 日常开发速查 | 效率降低 |
| `audit-*.mjs` / `diagnose-*.mjs` / `cdp-*.mjs` | 审计/诊断/CDP 自动化脚本 | 质量验证 | 手动测试负担大 |
| `check-db.cjs` / `check-db.py` | 数据库检查脚本 | 数据验证 | 无法快速验证 DB |
| `debug.log` | 调试日志 | 问题排查 | 无运行时日志 |

### `electron-main/` 目录

| 文件路径 | 职责说明 | 为何需要 | 缺失影响 |
|----------|----------|----------|----------|
| `electron-main/main.ts` | 主进程入口（~5200 行），窗口管理 + 96 个 IPC handler | 应用核心 | 应用无法启动 |
| `electron-main/preload.ts` | TypeScript 类型版 preload | 渲染进程类型定义 | 类型不安全 |
| `electron-main/preload.cjs` | 实际运行的 CommonJS preload | contextBridge API 暴露 | 渲染进程无法调用主进程 |
| `electron-main/ipc-utils.ts` | IPC 错误包裹工具 | 统一错误处理 | 错误裸露 |
| `electron-main/types/index.ts` | 全局类型定义（540 行） | 类型安全 | 类型混乱 |
| `electron-main/services/Logger.ts` | 日志服务（延迟单例 + 磁盘保护） | 问题排查 | 无日志 |
| `electron-main/services/Semaphore.ts` | 并发控制信号量（FIFO） | AI 调用限流 | API 过载 |
| `electron-main/services/apiService.ts` | 全局 LLM 信号量 | 统一并发控制 | 并发失控 |
| `electron-main/services/ConfigStore.ts` | 配置持久化（safeStorage 加密） | API Key 安全 | 配置丢失 |
| `electron-main/services/DatabaseService.ts` | SQLite 数据库服务 | 数据持久化 | 无法存储数据 |
| `electron-main/services/LLMService.ts` | LLM API 代理（OpenAI/Anthropic/Ollama） | AI 调用 | 无 AI 功能 |
| `electron-main/services/ContextWeaver.ts` | 上下文编织器（纯函数） | 上下文组装 | AI 输出质量差 |
| `electron-main/services/AiPolisher.ts` | L3 后处理（去 AI 化） | AI 文本拟人化 | AI 味重 |
| `electron-main/services/StyleAnalyzer.ts` | 风格分析服务 | 风格指纹提取 | 无风格分析 |
| `electron-main/services/EvaluateService.ts` | 深度分析评估服务 | 蒸馏质量评估 | 无法评估 |
| `electron-main/services/characterTransform.ts` | 角色卡转换纯函数 | DB 行 ↔ 业务对象 | 数据转换缺失 |
| `electron-main/services/jsonUtils.ts` | JSON 解析容错 | LLM 输出解析 | JSON 解析失败 |
| `electron-main/utils/dynamicTimeout.ts` | 动态超时计算 | 超时自适应 | 超时不合理 |
| `electron-main/db/MigrationService.ts` | 数据库迁移服务 | Schema 版本管理 | Schema 不一致 |
| `electron-main/db/migrations/001~013.sql` | 13 个迁移脚本 | 数据库建表/升级 | 表结构缺失 |
| `electron-main/workers/DistillWorker.ts` | Worker Thread 管理类 | 蒸馏异步执行 | 主进程阻塞 |
| `electron-main/workers/distill-worker-entry.ts` | Worker 入口（纯计算） | 蒸馏计算 | 蒸馏不工作 |
| `electron-main/prompts/deep-character-extract.ts` | 角色提取 Prompt | 角色蒸馏 | 无角色提取 |
| `electron-main/prompts/deep-style-extract.ts` | 风格提取 Prompt | 风格蒸馏 | 无风格提取 |
| `electron-main/prompts/deep-worldbuilding-extract.ts` | 世界观提取 Prompt | 世界书蒸馏 | 无世界书提取 |
| `electron-main/prompts/deep-preset-extract.ts` | 预设提取 Prompt | 创作预设提取 | 无预设提取 |

### `src/` 目录（渲染进程）

| 文件路径 | 职责说明 | 为何需要 | 缺失影响 |
|----------|----------|----------|----------|
| `src/main.ts` | Vue 应用入口 | 应用初始化 | 白屏 |
| `src/App.vue` | 根组件（布局 + 全局快捷键 + 全局搜索 + 脏数据检查） | 应用骨架 | 无布局 |
| `src/router/index.ts` | 路由配置（8 条懒加载路由） | 页面导航 | 无法导航 |
| `src/stores/writing.ts` | 写作 store（最大，30+ actions） | 写作状态管理 | 写作功能失效 |
| `src/stores/character.ts` | 角色 store | 角色管理 | 角色功能失效 |
| `src/stores/creation.ts` | 创作 store（19 项控制项） | 创作模块状态 | 创作功能失效 |
| `src/stores/settings.ts` | 设置 store | 全局配置 | 配置丢失 |
| `src/stores/style.ts` | 风格 store | 风格管理 | 风格功能失效 |
| `src/stores/theater.ts` | 剧场 store | 剧场状态 | 剧场功能失效 |
| `src/stores/worldbook.ts` | 世界书 store | 世界书管理 | 世界书功能失效 |
| `src/views/WriterView.vue` | 写作工作台视图 | 写作页面 | 无写作页 |
| `src/views/CreationView.vue` | 创作模块视图 | 创作页面 | 无创作页 |
| `src/views/CharacterWorkshop.vue` | 角色工坊视图 | 角色页面 | 无角色页 |
| `src/views/WorldbookView.vue` | 世界书房视图 | 世界书页面 | 无世界书页 |
| `src/views/StyleLabView.vue` | 风格实验室视图 | 风格页面 | 无风格页 |
| `src/views/TheaterView.vue` | 交互剧场视图 | 剧场页面 | 无剧场页 |
| `src/views/SettingsView.vue` | 设置视图 | 设置页面 | 无设置页 |
| `src/views/writer/*.vue` | 12 个写作子组件 | 编辑器功能拆分 | 功能缺失 |
| `src/views/characters/*.vue` | 8 个角色子组件 | 角色功能拆分 | 功能缺失 |
| `src/views/creation/*.vue` | 5 个创作子组件 | 创作功能拆分 | 功能缺失 |
| `src/views/worldbook/*.vue` | 11 个世界书子组件 | 世界书功能拆分 | 功能缺失 |
| `src/views/style-lab/*.vue` | 25 个风格子组件 | 风格功能拆分 | 功能缺失 |
| `src/views/theater/*.vue` | 59 个剧场子组件 | 剧场功能拆分 | 功能缺失 |
| `src/components/AppRail.vue` | 左侧 60px 导航栏 | 页面导航 | 无导航 |
| `src/components/AppStatusBar.vue` | 底部 24px 状态栏 | 状态显示 | 无状态 |
| `src/providers/NaiveProvider.vue` | Naive UI 主题包装 | 主题注入 | 主题不一致 |
| `src/directives/autoResize.ts` | textarea 自动高度指令 | 编辑体验 | 手动调整高度 |
| `src/styles/tokens.css` | 设计令牌系统 | 统一设计语言 | 样式混乱 |
| `src/styles/ui-components.css` | 共享 UI 组件样式 | 复用样式 | 样式重复 |
| `src/__tests__/*.test.ts` | 8 个单元测试文件 | 质量保证 | 无自动化测试 |

### `UI/` 目录（设计资源）

| 文件路径 | 职责说明 |
|----------|----------|
| `UI/design-tokens.css` | 原始设计令牌定义（9 大类） |
| `UI/写作编辑器.html` ~ `交互剧场.html` | 5 个 HTML 原型文件 |
| `UI/*.png` | 5 个页面设计参考截图 |
| `UI/镜子.txt` / `UI/迷雾山庄.txt` | 蒸馏测试源文本 |
| `UI/mirror_golden_standard.json` / `misty_mountain_golden_standard.json` | 黄金标准评估数据 |
| `UI/黄金标准.md` | 评估标准文档 |
| `UI/项目专业指导.txt` | 本知识转移文档的需求说明 |

### `build-resources/` 目录

| 文件路径 | 职责说明 |
|----------|----------|
| `build-resources/icon.ico` | Windows 应用图标 |
| `build-resources/icon.png` | PNG 图标 |

---

（继续输出下一部分）

<!-- 第 2/5 部分 -->

## 3. 全部源代码（逐文件交付）

> **说明**：项目源码总量超过 5 万行，以下对核心文件输出完整源码，对超长文件（如 `main.ts` 5200 行）摘录最核心部分并注明省略内容。

### 3.1 `index.html`

```html
<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>SillyNovel</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

**设计说明**：Vite 入口 HTML，`lang="zh-CN"` 匹配中文创作场景。仅一个 `<div id="app">` 挂载点。

### 3.2 `src/main.ts`

```typescript
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import './styles/tokens.css'
import './styles/ui-components.css'
import App from './App.vue'
import router from './router'

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')
```

**设计说明**：Vue 应用入口。注册 Pinia 和 Router，加载全局样式（tokens.css 设计令牌 + ui-components.css 共享组件样式），挂载到 `#app`。

### 3.3 `src/router/index.ts`

```typescript
import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  { path: '/', redirect: '/writer' },
  { path: '/writer', name: 'writer', component: () => import('@/views/WriterView.vue') },
  { path: '/creation', name: 'creation', component: () => import('@/views/CreationView.vue') },
  { path: '/characters', name: 'characters', component: () => import('@/views/CharacterWorkshop.vue') },
  { path: '/worldbook', name: 'worldbook', component: () => import('@/views/WorldbookView.vue') },
  { path: '/style-lab', name: 'style-lab', component: () => import('@/views/StyleLabView.vue') },
  { path: '/theater', name: 'theater', component: () => import('@/views/TheaterView.vue') },
  { path: '/settings', name: 'settings', component: () => import('@/views/SettingsView.vue') },
]

const router = createRouter({
  history: createWebHashHistory(), // hash 模式适配 Electron file:// 协议
  routes,
})

// 路由守卫：离开写作页时检查未保存内容
router.beforeEach(async (to, from) => {
  if (from.path === '/writer' && to.path !== '/writer') {
    const { useWritingStore } = await import('@/stores/writing')
    const writingStore = useWritingStore()
    if (writingStore.isDirty) {
      return window.confirm('有未保存的更改，是否离开？')
    }
  }
  return true
})

export default router
```

**设计说明**：
- **hash 路由模式**：`createWebHashHistory()` 确保 `file://` 协议下正常工作
- **懒加载**：所有路由组件使用 `() => import()` 动态导入，减小初始包体积
- **路由守卫**：离开 `/writer` 时检查 `isDirty`，防止数据丢失。懒加载 `writingStore` 避免 Pinia 未初始化问题

### 3.4 `src/App.vue`

```vue
<template>
  <NaiveProvider>
    <div class="app-layout">
      <AppRail :active="currentRoute" @toggle-sidebar="sidebarVisible = !sidebarVisible" @toggle-context="contextVisible = !contextVisible" />
      <main class="app-content">
        <RouterView :sidebar-visible="sidebarVisible" :context-visible="contextVisible" />
      </main>
      <AppStatusBar :variant="statusVariant" :items="statusItems" :progress="progress" :progress-text="progressText" />
    </div>
  </NaiveProvider>
</template>
```

[此处省略了 App.vue 的 script setup 部分（约 580 行），包含：全局快捷键处理（Ctrl+S/K/Enter/D）、手动保存、续写触发、蒸馏触发、全局搜索 overlay（DOM 动态创建 + IPC 搜索 + 本地回退）、脏数据检查（window:check-dirty 回调 + 智能风险感知 + 三选项对话框 + 60 秒超时兜底）]

**script setup 关键功能**：
- `sidebarVisible` / `contextVisible`：控制写作编辑器左右面板显隐
- `DEFAULT_TARGET_WORDS = 200000`：默认目标字数
- `statusItems` computed：根据路由名返回状态栏项数组（写作页显示保存/AI/模型/提供商/编码/格式）
- `handleKeyDown(e)`：Ctrl+S 手动保存（输入框聚焦时不拦截）、Ctrl+Enter 续写（仅 /writer）、Ctrl+D 蒸馏（仅 /characters）
- `openGlobalSearch()`：动态创建 DOM overlay，IPC 优先搜索 + 本地 store 回退，150ms 防抖 + requestId 竞态守卫
- `offCheckDirty` 回调：智能风险感知（≤50 字符自动保存）、三选项对话框（保存并关闭/放弃修改/继续写作）、60 秒超时兜底
- `onMounted`：预加载 settingsStore、注册 search.onOpen / shortcut.onTriggered / window.onCheckDirty 监听器
- `onUnmounted`：清理所有监听器 + 注销快捷键

**CSS**：
```css
.app-layout {
  display: grid;
  grid-template-rows: 1fr 24px;
  grid-template-columns: 60px 1fr;
  width: 100vw;
  height: 100vh;
}
.app-content {
  grid-column: 2;
  grid-row: 1;
  overflow: hidden;
  background: var(--bg-base-default);
}
```

**设计说明**：顶层 CSS Grid 布局——左列 60px AppRail + 右列 1fr 内容区 + 底行 24px 状态栏。`NaiveProvider` 包装 Naive UI 主题（从 :root CSS 变量读取构建 themeOverrides）。

### 3.5 `electron-main/types/index.ts`

[此处省略了完整代码（540 行），以下是核心类型定义摘要]

```typescript
// API 配置
export interface ApiConfig {
  endpoint: string        // 默认 https://api.deepseek.com/v1
  model: string           // 默认 deepseek-v4-flash
  apiKey: string          // safeStorage 加密存储
  maxConcurrency: number  // 默认 3
  timeout: number         // 默认 30000ms
  provider: 'openai' | 'anthropic' | 'ollama'
  modelProvider: 'cloud' | 'local'
  localEndpoint?: string
  localModelName?: string
}

// 角色卡（含 14 深度字段）
export interface CharacterCard {
  id: string
  projectId: string
  name: string
  role: 'protagonist' | 'supporting' | 'antagonist' | 'group'
  avatarText: string  // 单字头像
  keywords: string[]
  tags: TagKind[]
  fieldGroups: CharacterFieldGroup[]
  sourceText: string
  relations: CharacterRelation[]
  // 深度字段
  alias?: string
  corePersona?: string       // ≥30 字符
  hiddenPersona?: string     // ≥20 字符
  realPersona?: string       // ≥50 字符
  thoughtFragment?: string   // ≥30 字符
  reactionPattern?: string   // ≥20 字符
  appearanceJson?: string    // JSON: {age,face,hair,clothing,shoes,accessories,posture}
  secrets?: any[]
  sceneSlices?: any[]
  ambiguities?: string[]
}

// 世界书条目（三级架构）
export interface WorldbookEntry {
  id: string
  projectId: string
  title: string
  content: string
  keywords: string[]
  priority: 'p0' | 'p1' | 'p2'
  injectPos: 'system' | 'author_note'
  scope: 'global' | 'chapters'
  scopeChapters?: string[]
  triggered: boolean
  groupLabel?: string
  atmosphere?: string
  function?: string
  metaphor?: string
  civilizationLogic?: string
  sceneTag?: string
  triggerBehaviors?: string[]
  typicalBehavior?: string
  conflictTags?: string[]
}

// P2 关系网络
export interface WorldbookRelation {
  id: string
  projectId: string
  charAId: string
  charBId: string
  charAName: string
  charBName: string
  publicPattern: string
  privatePattern: string
  inertiaAction: string
  keywords?: string[]
  conflictTags?: string[]
}

// 四层风格指纹
export interface StyleFingerprint {
  narrativeTemperature: number  // 0-10
  sentenceRhythm: string
  endingRule: string
  dialogueStyle: string
  blankRule: string
  philosophyExposure: string
  technicalMode: boolean
  additionalConstraints: string[]
  emotionalResonance: string    // 第 9 字段，情感共鸣
}

export interface StructuralStyle {
  '段落模式': string
  '视角切换频率': string
  '信息释放密度': string
  '悬念钩子位置': string
  '对话叙述比例': string
  '修辞手法偏好': string
  '时间处理方式': string
  '环境描写功能': string
}

export interface AuthorFingerprint {
  '核心母题': string
  '叙事站立位置': string
  '留白位置与类型': string
  '对真相的态度': string
}

export interface NarrativeConstraint {
  '描写精度边界': string
  '情感呈现禁区': string
  '信息释放节制': string
  '对话沉默规则': string
  '高潮收束克制': string
}

// 风格卡（扁平化）
export interface StyleCard {
  id: string
  projectId: string
  name: string
  description: string
  styleFingerprint?: StyleFingerprint
  structuralStyle?: StructuralStyle
  authorFingerprint?: AuthorFingerprint
  narrativeConstraint?: NarrativeConstraint
  sampleText?: string
  parameters: {
    length: number
    creativity: number
    temperature: number  // 0.5
    injectWorldbook: boolean
    injectCharacterCard: boolean
    coherence: number    // 0.5 数值非布尔
  }
  createdAt: number
  updatedAt: number
}

// 上下文编织器输入
export interface ContextWeaverInput {
  projectId: string
  chapterId: string
  scene: Scene
  activeCharacters: CharacterCard[]
  worldbookEntries: WorldbookEntry[]
  styleRole?: StyleRole
  history: ChatMessage[]
  userInput: string
  aiLevel: 'off' | 'light' | 'medium' | 'heavy'
  creationMode?: 'writing' | 'continue' | 'rewrite'
  tempCreationInstructions?: TempCreationInstructions
  freeCreationInstruction?: string
  forbiddenElements?: string[]
  forcedWorldbookEntryIds?: string[]
}

// 16 项临时创作控制项
export interface TempCreationInstructions {
  wordCount?: string
  narrativePace?: number        // 0-10
  characterPerspective?: string
  emotionalTone?: string
  infoDensity?: number          // 0-10
  dialogueRatio?: number        // 0-10
  plotDirection?: string
  plotTwistIntensity?: number   // 0-10
  characterIntentions?: Record<string, { enabled: boolean; intention: string }>
  characterRelationPairs?: Array<{ charA: string; charB: string; dynamic: string }>
  suspensePosition?: string
  foreshadowing?: string
  paragraphLengthPreference?: string
  cohesionDensity?: number      // 0-10, 仅续写
  timelineControl?: string      // 仅续写
  sceneSwitch?: string          // 仅续写
}

export type AiTaskType = 'continue-write' | 'rewrite' | 'ask-character' | 'chat' | 'generate' | 'distill' | 'create'
export type DistillMode = 'character' | 'worldbuilding' | 'style' | 'preset'
```

**设计说明**：
- `aiLevel`（字符串枚举）与 `humanityLevel`（数值 0-1）是两个独立参数：aiLevel 控制 L1 去AI指令 + L3 后处理触发；humanityLevel 控制 L2 扰动幅度
- `StyleFingerprint` 必须包含 `emotionalResonance`（第 9 字段），从 DB → IPC → Store → ContextWeaver 完整传递
- `StyleCard.parameters` 使用具体对象（非 `Record<string,any>`），`coherence` 为数值 0.5 非布尔
- `WorldbookEntry` 三级架构：P0 宪法层 / P1 场景层 / P2 关系层

### 3.6 `electron-main/main.ts`

[此处省略了完整代码（约 5200 行），以下是核心架构摘要]

**应用初始化流程**（`app.whenReady`）：
1. 初始化 `aiSemaphore`（延迟到 whenReady 后）
2. `initConfigStore()`
3. 根据 `apiConfig.maxConcurrency` 调整 `globalSemaphore`
4. `migrateApiKeyEncryption()` — 一次性迁移旧版明文 apiKey
5. 导入明文配置 `import-config.json`（导入后删除）
6. `initDatabaseService(dbPath)` — userData/database.db
7. `MigrationService.runMigrations()`
8. `ensureDefaultProject()` — 确保 'default-project' 存在
9. styleCards 数据迁移（electron-store → style_roles 表）
10. `ensureDefaultStyleTemplates()` — 3 张预设风格卡（古风雅韵/现代都市/科幻冷峻）
11. `registerIpcHandlers()` — 96 个 IPC 通道
12. CSP 配置 `default-src 'self'; connect-src 'self' ipc:`
13. `createWindow()` — 1440x900 BrowserWindow

**关键常量**：
- `DEFAULT_PROJECT_ID = 'default-project'`
- 窗口尺寸：1440 x 900
- `dirtyReplyTimeout = 10000ms`
- 目标字数：200000

**96 个 IPC 通道**（按命名空间分组）：
- `settings:get/set`、`db:*`（角色/世界书/章节/项目/聊天历史 CRUD）
- `worldbook:relation-*`、`worldbook:load-entry/create-entry/extract-from-text/export`
- `style:list/save/delete/apply/get-active/set-active-for-project/update-config/adopt-branch/adopt-result/load-history/import/export/analyze/generate-from-text`
- `preset:list/save/delete`、`creation:save-draft/load-draft`
- `ai:call/call-stream/cancel/analyze-writing`
- `distill:run/cancel`、`deep:evaluate`
- `theater:send/save-dialogue-example/insert-to-editor/clear-history/load-messages/insert-all/update-scene/add-character`
- `character:load/create/update-field/distill/save-dialogue-example`
- `chapter:load/close`、`search:open/query`、`shortcut:register/unregister`
- `project:switch/create/open/delete/stats/export/import/import-confirm`
- `trash:list/restore`、`dialog:open/save`、`window:minimize/maximize/close`
- `app:version/get-user-data-path`、`weaver:build`、`export:error-report`、`log:write`

**设计模式**：
- 单例模式（ConfigStore / DatabaseService / LLMService）
- `withErrorHandler` 统一错误包裹
- `@param` 命名参数防 SQL 注入
- `db.transaction()` 事务一致性
- `normalizeAiTaskType` / `normalizeProjectId` 防御性兜底

### 3.7 `electron-main/preload.cjs`

[此处省略了完整代码（457 行），以下是 API 结构摘要]

通过 `contextBridge.exposeInMainWorld('silly', api)` 暴露到渲染进程 `window.silly`：

```javascript
// API 命名空间
window.silly = {
  settings: { get, set },
  db: { character, worldbook, chapter, project, chatHistory, query }, // query 仅开发环境
  distill: { run, cancel, onProgress },
  deep: { evaluate, onDistillProgress, onEvaluateProgress },
  preset: { list, save, delete },
  export: { errorReport },
  dialog: { open, save },
  window: { minimize, maximize, close, onCheckDirty },
  app: { version, getUserDataPath },
  ai: { call, callStream, cancel, analyzeWriting,
        onStreamChunk, onStreamDone, onStreamProgress, onStreamError, onError },
  weaver: { build },
  style: { list, save, delete, apply, getActive, setActiveForProject,
           getActiveForProject, updateConfig, adoptBranch, adoptResult,
           loadHistory, import, export, analyze, generateFromText },
  creation: { saveDraft, loadDraft },
  theater: { send, saveDialogueExample, insertToEditor, clearHistory,
             loadMessages, insertAll, updateScene, addCharacter },
  character: { load, create, updateField, distill, saveDialogueExample },
  chapter: { load, close },
  search: { open, query, onOpen },
  shortcut: { register, unregister, onTriggered },
  project: { switch, create, open, delete, stats, export, import, importConfirm },
  worldbook: { loadEntry, createEntry, extractFromText, export, triggered },
  log: { write },
  trash: { list, restore },
}
```

**关键设计**：
- `callStream` 先 `await invoke` 拿到 `taskId`，再注册监听器，监听器内部按 `taskId` 过滤（防串扰）
- 所有事件监听器返回取消监听函数（供 `onUnmounted` 清理）
- preload.ts 与 preload.cjs 需手动保持同步（已知 callStream 超时不一致：ts 15 分钟 / cjs 5 分钟）

### 3.8 `electron-main/services/ContextWeaver.ts`

[此处省略了完整代码，以下是核心逻辑摘要]

**关键常量**：
- `MAX_TOKENS = 32000`（deepseek-v4-flash 默认上下文）
- `GLOBAL_DIRECTIVE`：固定系统指令
- `L1_DIRECTIVES`：4 档去 AI 化指令（off/light/medium/heavy）

**消息组装顺序**：
- System 消息：全局指令 → L1 去 AI 指令 → 风格描述 → customSystemPrefix → 裁决框架（PREAMBLE → L1 block → L2_HEADER → L2 block → L3_HEADER → L3 block → L4_EPILOGUE）→ guidance 层
- User 消息：场景 → author_note 世界书 → P2 关系 → 裁决提示 → 用户输入
- History：作为独立消息在 user 消息之前

**核心函数**：
- `weaveContext(input)` → `{ messages, triggeredEntries, estimatedTokens, metadata }`
- `isTriggered(entry, context)`：P1 sceneTag 场景标签自动触发（出现 2 次以上）+ keywords 关键词匹配（英文 `\b` 词边界，中文 includes）
- `sortWorldbook(entries)`：按 P0→P1→P2 优先级 + title 字母序（缓存稳定性）
- `estimateTokens(text)`：优先 gpt-tokenizer，失败按字符数/4 粗估
- `totalTokens > 32000` 时截断历史，保留最近 10 轮

### 3.9 `electron-main/services/LLMService.ts`

[此处省略了完整代码（1214 行），以下是核心逻辑摘要]

**关键常量**：
- `DEFAULT_TIMEOUT = 180000ms`（3 分钟）
- `MAX_RETRIES = 3`
- `L2_DEFAULT_TEMPERATURE = 0.5`

**三种 Provider 分发**：
1. `callLocalAPI`：Ollama 本地模型，兼容 OpenAI 格式但无需鉴权
2. `callAnthropicAPI`：Anthropic 原生 Messages API，system 字段单独传入
3. `callAPISync / callAPIStream`：OpenAI 兼容路径（默认）

**L2 动态扰动**（`applyL2Perturbation`）：

| 参数 | 基准值 | 随机公式 | Clamp |
|------|--------|----------|-------|
| temperature | 用户设置值 | base + (random-0.5)*0.1*level | [0,1] |
| frequency_penalty | humanityLevel 映射(light=0.1/medium=0.3/heavy=0.5) | base + (random-0.5)*0.1 | [0,2] |
| presence_penalty | 同上 | base + (random-0.5)*0.1 | [0,2] |
| top_p | 1.0 | 0.9 + random*0.1 | [0,1] |

**重试策略**：429 按 Retry-After 等待 / 5xx 固定 5 秒 / 网络错误 2 秒；流式已推送 chunk 则不重试

**截断检测**：OpenAI `finish_reason === 'length'` / Anthropic `stop_reason === 'max_tokens'`

**错误映射**：401→"API Key 无效" / 403→"访问被拒绝" / 404→"模型或端点错误" / 429→"请求过于频繁" / 5xx→"服务器异常" / TypeError→"网络连接失败"

### 3.10 `electron-main/services/AiPolisher.ts`

[此处省略了完整代码，以下是核心逻辑摘要]

**三大策略**：
1. 稀释连接词（12 个：不仅如此/与此同时/然而/总之/此外/另外/同时/因此/所以/不过/但是/可是）—— 50% 删除，50% 替换为逗号
2. 拆分长句子（超 60 字符按逗号/分号拆分）
3. 移除模板开头（10 个万能开头，首句以之起始则移除整个首句）

**强度分级**：off 跳过 / light 不处理 / medium 执行三大策略 / heavy 同 medium 但标记 `changed=true` 触发用户确认

### 3.11 `electron-main/utils/dynamicTimeout.ts`

```typescript
export function computeDynamicTimeout(
  textLength: number,
  maxTokens: number = 4096,
  isLocal: boolean = false
): number {
  const safeTextLength = Math.max(0, textLength)
  const baseTimeoutMs = 30000 + Math.floor(safeTextLength / 500) * 10000 + Math.floor(maxTokens / 4096) * 120000
  const timeoutMs = isLocal ? baseTimeoutMs * 3 : baseTimeoutMs
  return Math.min(timeoutMs, 720000) // 上限 720 秒（12 分钟）
}
```

**设计说明**：基础超时 30 秒 + 每 500 字增加 10 秒 + 每 4096 tokens 增加 120 秒；本地模型 3 倍；上限 720 秒。纯函数设计，主进程与 Worker 均可安全导入。

### 3.12 `electron-main/services/Semaphore.ts`

[此处省略了完整代码，以下是核心设计摘要]

- FIFO 队列保证公平性
- `DEFAULT_MAX = 3`（普通 AI 调用默认并发数）
- 幂等释放函数（可多次调用仅第一次生效）
- 名额转移：释放时若有等待者，current 先减后增，名额直接转移

### 3.13 `electron-main/services/Logger.ts`

[此处省略了完整代码，以下是核心设计摘要]

- `MAX_FILE_SIZE = 10MB`（超限滚动到 `.1.log` / `.2.log`）
- `RETENTION_MS = 7 天`
- `MAX_TOTAL_SIZE = 50MB`
- `DISK_PROBE_INTERVAL = 5 分钟`（磁盘满后探测间隔）
- 延迟初始化单例（Proxy 实现，首次访问才构造）
- 敏感信息过滤（`sk-*` API Key + `Bearer` token → `***`，超 500 字符截断）
- 磁盘满保护（ENOSPC 置位 `diskFull`，跳过文件写入仅输出控制台）

### 3.14 `electron-main/services/ConfigStore.ts`

[此处省略了完整代码，以下是默认配置]

```typescript
{
  apiConfig: {
    endpoint: 'https://api.deepseek.com/v1',
    model: 'deepseek-v4-flash',
    apiKey: '',               // safeStorage 加密
    maxConcurrency: 3,
    timeout: 30000,
    provider: 'openai',
  },
  humanizationDefaults: { aiLevel: 'light', l2Intensity: 0.3 },
  autoSaveInterval: 30000,
  lastOpenedProjectId: null,
  libraryPath: '',
  logPath: '',
  customSystemPrefix: '',
  customPrefixEnabled: false,
}
```

**设计说明**：API Key 使用 Electron `safeStorage` 加密，base64 存储；不可用时降级明文。同时存储 `endpoint`/`apiEndpoint`、`model`/`modelName` 解决字段名兼容。

### 3.15 `electron-main/services/DatabaseService.ts`

[此处省略了完整代码，以下是核心设计摘要]

**PRAGMA**：`journal_mode = WAL` / `busy_timeout = 5000` / `foreign_keys = ON`

**方法**：`query<T>` / `queryOne<T>` / `execute` / `exec` / `transaction` / `prepare` / `backup` / `close`

**角色转换层**（C4）：`convertRoleToDb`（OpenAI `system/user/assistant` → DB `system/author/character`）/ `convertRoleFromDb`（DB → OpenAI）

**close()**：执行 `wal_checkpoint(TRUNCATE)` 防止残留 .wal/.shm 文件

### 3.16 `electron-main/workers/distill-worker-entry.ts`

[此处省略了完整代码（1352 行），以下是核心设计摘要]

**R-08 红线约束**：Worker 仅纯计算，严禁导入 DatabaseService / ConfigStore / Electron API / Logger / LLMService

**核心功能**：
1. **文本切分**（`segmentText`，maxLen 默认 12000）：段落→行→句子三级切分，云端 24000 / 本地 6000
2. **JSON 解析容错**（3 次重试）：直接解析 → 移除 markdown → 正则提取 → 逐对象提取完整 JSON
3. **字段完整率检查**：角色 14 字段(85%) / 世界书 11 字段(90%) / 风格 26 字段(80%)，低于阈值触发 Prompt 强化重试
4. **分段并发**：`SimpleSemaphore`（内联简化版），云端 3 / 本地 6
5. **P0-02 对话补全**：对话不足 2 组时通过 parentPort 请求主进程代理 LLM 生成至少 3 组
6. **类型守卫**：`isCharacterResult` / `isWorldbookResult` / `isStyleResult` / `isPresetResult`

### 3.17 `src/stores/writing.ts`

[此处省略了完整代码（最大 store），以下是核心结构摘要]

**State**：`editorContent` / `currentProjectId` / `currentChapterId` / `openProjectIds` / `isGenerating` / `generatedWordCount` / `branches` / `polishOriginal` / `polishResult` / `polishRange` / `continueCharacterIds` / `continueWorldbookMode` / `continueWorldbookIds` / `pendingJumpHeading` / `truncatedWarning` / `isDirty`

**关键 Actions**：
- `continueWriting(cursorContext?: string)`：可选 cursorContext 参数（fallback 到 editorContent），续写后用 `/\{\{char:[^}]+\}\}/g` 清除占位符
- `polishText(text)` / `replacePolishOriginal()` / `appendPolishResult()`：仿写流程
- `generateBranches()` / `insertBranch(index)`：分支生成与采纳
- `appendToEditor(text)`：追加内容
- `cancelGeneration()`：取消流式
- `loadProject(id)` / `switchProject(id)` / `loadChapter(id)` / `closeChapter(id)`

**竞态保护**：递增 token（`loadRequestId` / `continueWritingToken`）+ await 后检查丢弃过期回调

**Store 间依赖**：`useSettingsStore` / `useStyleStore` / `useCharacterStore` / `useWorldbookStore`

### 3.18 `src/stores/creation.ts`

[此处省略了完整代码，以下是核心结构摘要]

**19 项控制项**（`DEFAULT_CONTROL_ITEMS`）：`wordCount` / `narrativePace`(5) / `characterPerspective`('自动') / `emotionalTone`('自动') / `infoDensity`(5) / `dialogueRatio`(5) / `plotDirection`('自动') / `plotTwistIntensity`(5) / `characterIntentions`({}) / `characterRelationPairs`([]) / `suspensePosition`('自动') / `foreshadowing`('') / `paragraphLengthPreference`('自动') / `cohesionDensity`(8, 仅续写) / `timelineControl`('自动', 仅续写) / `sceneSwitch`('自动', 仅续写) / `freeCreationInstruction`('') / `forbiddenElements`([]) / `forcedWorldbookEntryIds`([])

**5 个内置预设**：快节奏情节推进 / 细腻心理描写 / 悬疑氛围渲染 / 对话密集场景 / 环境氛围渲染

**关键 Actions**：`generateWriting` / `generateContinue` / `generateRewrite` / `cancelGeneration` / `evaluateResult(level)` / `refineResult(instruction)` / `appendToEditor` / `resetControlItems` / `checkConflicts` / `isControlModified(key)`

**`buildWeaverInput(userInput)`**：从各 store 收集创作资产（角色/世界书/风格），组装 ContextWeaverInput，Vue reactive proxy 通过 `JSON.parse(JSON.stringify())` 深拷贝

**`streamToEditor(input)`**：调用 `ai.callStream`，`onChunk` 实时追加到 `outputContent`，`onDone` 清理 `{{char:XX}}` 占位符，竞态保护 token

### 3.19 其他 store 摘要

- **`src/stores/character.ts`**：`characters` / `currentCharacterId` / `distillState`；Actions: `loadCharacters` / `createCharacter` / `updateCharacterField` / `saveCharacter` / `deleteCharacter`(软删除) / `distillFromText` / `loadDialogueExample` / `saveDialogueExample`
- **`src/stores/settings.ts`**：`apiEndpoint` / `apiKey` / `modelName` / `modelProvider` / `humanityLevel` / `aiLevel`；Actions: `loadFromIPC` / `saveToIPC`
- **`src/stores/style.ts`**：`styleCards` / `currentStyleId`；四层风格指纹接口；Actions: `loadStyleCards` / `saveStyleCard` / `deleteStyleCard`(软删除) / `importStyle` / `exportStyle`
- **`src/stores/theater.ts`**：`messages` / `mode`('inquiry'|'simulation') / `activeCharacters` / `sceneContext`；Actions: `sendMessage` / `switchMode` / `addActiveCharacter` / `removeActiveCharacter` / `clearMessages` / `insertToEditor`
- **`src/stores/worldbook.ts`**：`entries` / `relations`；Actions: `loadEntries(projectId)`（必须传 projectId 防跨项目污染）/ `createEntry` / `saveEntry` / `deleteEntry`(软删除，按精确 ID 匹配 `char-wb-${character.id}`) / `extractFromText`

### 3.20 `src/styles/tokens.css`

[此处省略了完整代码（约 400 行），以下是设计令牌分类]

| 类别 | 关键 Token |
|------|-----------|
| Surface | `--bg-base-default`(#1A1B1D) / `--bg-base-secondary`(#222427) / `--bg-base-tertiary`(#2A2D31) / `--bg-overlay-l1~l4` |
| Brand | `--bg-brand`(#B83B3B 胭脂红) / `--bg-brand-hover` / `--bg-brand-popup` |
| Text | `--text-default`(#D1D3DB) / `--text-secondary` / `--text-tertiary` / `--text-onbrand` / `--text-brand` |
| Icon | `--icon-default` / `--icon-secondary` / `--icon-tertiary` / `--icon-brand` |
| Border | `--border-neutral-l1` / `l2` / `l3` / `--border-brand` |
| Status | primary(#387BFF) / success(#33C192) / alert(#D29D00) / warning(#D27E24) / error(#F65A5A) |
| Accent | coral / amber / lime / teal / cyan / blue / slate / violet / magenta |
| Typography | `--font-family-default`(SF Pro Text) / `--font-family-heading`(SF Pro) / `--font-family-mono`(JetBrains Mono) / `--font-family-serif`(Georgia) |
| 字号 | body-xs(10/14) ~ body-base(13/20) / heading-3xs(11) ~ heading-3xl(32) |
| Radius | `--radius-2`(2px) / `--radius-4` / `--radius-6` / `--radius-8` / `--radius-full` |
| Spacer | `--spacer-0` / `--spacer-4` / `--spacer-6` / `--spacer-8` / `--spacer-12` / `--spacer-16` / `--spacer-24` / `--spacer-32` / `--spacer-40` |
| 2K 适配 | `@media (min-width: 1920px) and (min-resolution: 1.5dppx)` 调整字号（body 10→11/11→12/12→13/13→14，heading 16→18/20→22/22→24） |

### 3.21 视图组件摘要

由于视图组件数量庞大（7 个顶层视图 + 120+ 子组件），以下仅列出关键组件的设计说明，完整源码请参考项目文件。

**`src/views/WriterView.vue`**：写作工作台，3 列 grid（ChapterTree + EditorSurface + ContextPanel），通过 CSS 变量 `--sidebar-width` / `--context-width` 控制列宽

**`src/views/writer/ChapterTree.vue`**：WPS 风格统一目录，章节为顶级节点，当前章节自动展开显示 #/##/### 标题大纲。`headings` computed 用栈维护父子层级。右键菜单动态创建 DOM。排版协同：不同标题层级用颜色/缩进/字重/圆点标记区分

**`src/views/writer/EditorSurface.vue`**：Milkdown 编辑器封装，`listenerPlugin = $prose` 替代未安装的 listener 插件。`isUpdatingFromStore` 防反馈循环。watch `isGenerating` 锁定编辑器（R-05 红线）。角色卡拖入插入 `{{char:ID}}`。`defineExpose({ insertText, getCursorContext, getSelectedText, scrollToHeading, scrollToPosition, selectRange })`

**`src/views/writer/DeepAnalysisPanel.vue`**（~2084 行）：深度分析浮动覆盖层，Teleport to body。支持 5 种模式（character/worldbuilding/style/preset/all）。`maxSegmentTokens` 按 provider 区分（local 6000 / cloud 24000）。AbortController 取消。`'all'` 模式 `Promise.allSettled` 并行。批量导入同名冲突检测

**`src/views/creation/ContinuePanel.vue`**：续写面板，上下分框可调节（`splitRatio` 拖拽 15%-85%），上框显示编辑器内容，下框显示 AI 输出，底部两个按钮（重新续写/插入正文）

**`src/views/creation/ControlPanel.vue`**（~815 行）：19 项控制项完整绑定，冲突检测提示条，预设方案选择器，基础配置 + 续写专属 + 高级折叠

**`src/views/characters/DetailPanel.vue`**（~1207 行）：角色详情面板，查看+编辑模式，深度字段（7 个）含字符计数警告，旧数据无 appearanceJson 显示升级按钮

**`src/views/StyleLabView.vue`**：风格实验室，StyleListWrapper + ControlsWrapper + 三层指纹编辑器（StructuralStyleEditor 8 字段 / AuthorFingerprintEditor 4 字段 / NarrativeConstraintEditor 5 字段）

**`src/views/TheaterView.vue`**：交互剧场，CharList + ChatHeader + ChatMessages + ChatInputArea + DrawerContent（统计面板含张力曲线图 + 反应时间线）

---

（继续输出下一部分）

<!-- 第 3/5 部分 -->

## 4. 架构与核心设计决策

### 4.1 进程/线程模型

```
┌─────────────────────────────────────────────────────┐
│              渲染进程（Vue 3 + Pinia）                │
│                                                      │
│  window.silly.* （preload contextBridge 暴露的 API）  │
│  ┌──────────────────────────────────────────────┐   │
│  │  App.vue (Grid 布局)                          │   │
│  │  ├── AppRail (60px 导航)                      │   │
│  │  ├── RouterView (7 个路由页面)                │   │
│  │  └── AppStatusBar (24px 状态栏)               │   │
│  └──────────────────────────────────────────────┘   │
└──────────────────────┬──────────────────────────────┘
                       │ IPC（96 个通道，contextBridge）
┌──────────────────────▼──────────────────────────────┐
│              主进程（main.ts）                        │
│                                                      │
│  ┌──────────────┐  ┌───────────────────┐            │
│  │ ConfigStore   │  │ DatabaseService    │            │
│  │ (electron-    │  │ (better-sqlite3)   │            │
│  │  store)       │  │ WAL + foreign_keys │            │
│  └──────────────┘  └───────────────────┘            │
│                                                      │
│  ┌──────────────┐  ┌───────────────────┐            │
│  │ LLMService    │  │ ContextWeaver     │            │
│  │ (OpenAI/      │  │ (纯函数，组装      │            │
│  │  Anthropic/   │  │  system/user      │            │
│  │  Ollama)      │  │  消息)            │            │
│  └──────┬───────┘  └───────────────────┘            │
│         │ L2 扰动    ┌───────────────────┐            │
│  ┌──────▼───────┐    │ AiPolisher        │            │
│  │ Semaphore     │    │ (L3 后处理)       │            │
│  │ (并发控制)    │    └───────────────────┘            │
│  └──────────────┘    ┌───────────────────┐            │
│                       │ Logger            │            │
│  ┌───────────────────┐│ (磁盘保护+脱敏)   │            │
│  │  DistillWorker    │└───────────────────┘            │
│  │  (管理类)         │                                 │
│  │  ┌─────────────┐  │  ┌───────────────────┐        │
│  │  │ Worker       │  │  │ MigrationService  │        │
│  │  │ Thread       │  │  │ (13 个 SQL 迁移)  │        │
│  │  │ (纯计算)     │  │  └───────────────────┘        │
│  │  └──────┬──────┘  │                                │
│  └─────────┼─────────┘                                │
│            │ parentPort                                │
│            │ (llm-request → llm-response 代理)        │
└──────────────────────────────────────────────────────┘
```

### 4.2 模块分层与依赖图

```
渲染进程
  ├── views/* → stores/* → window.silly.* (IPC)
  │     ↑                          ↓
  │     │               preload.cjs (contextBridge)
  │     │                          ↓
  │     └── components/*    主进程 main.ts
  │                              ├── services/ConfigStore
  │                              ├── services/DatabaseService
  │                              │     └── db/MigrationService
  │                              ├── services/ContextWeaver (纯函数)
  │                              ├── services/LLMService
  │                              │     ├── services/Semaphore
  │                              │     └── services/apiService (globalSemaphore)
  │                              ├── services/AiPolisher
  │                              ├── services/StyleAnalyzer
  │                              ├── services/EvaluateService
  │                              ├── services/Logger
  │                              ├── services/characterTransform (纯函数)
  │                              ├── services/jsonUtils (纯函数)
  │                              ├── utils/dynamicTimeout (纯函数)
  │                              ├── workers/DistillWorker
  │                              │     └── Worker Thread
  │                              │           ├── prompts/deep-* (纯文本)
  │                              │           └── utils/dynamicTimeout
  │                              └── ipc-utils (错误包裹)
  └── styles/tokens.css (设计令牌)
```

### 4.3 关键业务流程数据流

**续写流程**：
```
用户按 Ctrl+Enter
  → App.vue handleKeyDown
  → writingStore.continueWriting(editorContent)
  → buildWeaverInput(cursorContext)  // 收集角色/世界书/风格
  → window.silly.ai.callStream({ type, input, maxTokens })
  → preload.cjs invoke('ai:call-stream', ...)
  → main.ts ipcMain.handle('ai:call-stream')
  → ContextWeaver.weaveContext(input)  // 组装 system/user 消息
  → LLMService.callAPIStream(messages, config, onChunk, onDone)
  → L2 applyL2Perturbation  // 扰动 temperature/penalty
  → globalSemaphore.acquire → fetch SSE stream
  → onChunk → webContents.send('ai:stream-chunk', { taskId, chunk })
  → preload listener → onStreamChunk(chunk) → store.outputContent += chunk
  → onDone → AiPolisher.polish (L3 后处理, aiLevel medium/heavy)
  → webContents.send('ai:stream-done', { taskId, text })
  → store.outputContent = cleaned text (移除 {{char:XX}})
  → 用户点击"插入正文" → store.appendToEditor()
  → writingStore.editorContent += outputContent
```

**深度分析提取流程**：
```
用户在 DeepAnalysisPanel 选择模式/范围
  → window.silly.distill.run({ mode, text, ... })
  → main.ts DistillWorker.run()
  → Worker Thread 启动
  → segmentText(text, maxLen)  // 分段
  → SimpleSemaphore 并发处理每段
  → 每段: parentPort.postMessage('llm-request')
  → main.ts handleLlmRequest → LLMService.callAPISync
  → 返回 text → Worker parseCharacterJson/parseWorldbookJson/parseStyleJson
  → 字段完整率检查 < 阈值 → Prompt 强化重试
  → 合并去重 → 最终结果
  → parentPort.postMessage({ success, mode, result })
  → main.ts executeDistill → 类型守卫区分 → 写入 DB
```

**世界书触发流程**：
```
AI 生成请求
  → ContextWeaver.weaveContext
  → 遍历 worldbookEntries
  → isTriggered(entry, context)
    → P1: sceneTag 在 context 中出现 ≥2 次
    → keywords: 英文 \b 词边界匹配 / 中文 includes
  → 触发的条目按优先级排序注入 system/author_note
  → main.ts 发送 'worldbook:triggered' 事件
  → 前端 worldbookStore.highlightTriggered(entryIds)
  → TreeEntry 显示 triggerBorderPulse 脉冲动画
```

### 4.4 关键设计决策日志

#### 决策 1：上下文编织引擎为纯函数

**问题描述**：LLM 请求需要组装 system/user 消息，涉及角色卡、世界书、风格、历史等多源数据，如何保证一致性和可测试性？

**可选方案**：
- A. 在 LLMService 内部组装（紧耦合）
- B. 在渲染进程组装（违反安全隔离）
- C. 提取为独立纯函数模块（ContextWeaver）

**最终选择**：C

**理由**：纯函数无副作用，输入相同则输出相同，便于单元测试。与 LLMService 解耦，LLMService 只负责网络调用。渲染进程无法直接访问，满足安全隔离要求。

**扩展点**：ContextWeaver 通过 `ContextWeaverInput` 接口扩展（已扩展 `creationMode` / `tempCreationInstructions` / `freeCreationInstruction` / `forbiddenElements` / `forcedWorldbookEntryIds`）

#### 决策 2：Worker Thread 仅纯计算，LLM 调用通过 parentPort 代理

**问题描述**：蒸馏需要大量 LLM 调用 + JSON 解析，如何避免阻塞主进程？

**可选方案**：
- A. 主进程异步调用（阻塞 IPC 响应）
- B. Worker 直接调用 LLMService（Worker 访问网络 + Electron API）
- C. Worker 纯计算，LLM 调用通过 parentPort 请求主进程代理

**最终选择**：C

**理由**：Worker Thread 无法安全使用 Electron API（`safeStorage` 等），直接访问网络违反安全模型。通过 parentPort 代理，主进程统一管理 LLM 调用（并发控制、加密配置、错误中文化）。Worker 仅负责文本切分、JSON 解析、字段检查等 CPU 密集任务。

**扩展点**：parentPort 通信协议可扩展（已扩展 `dialogue-completion-request` 用于 P0-02 对话补全）

#### 决策 3：四层风格指纹架构

**问题描述**：一层技术性风格指纹无法充分还原作者风格，如何提升风格还原度？

**可选方案**：
- A. 增加更多技术性字段（维度爆炸，难以维护）
- B. 分为技术性 + 结构性两层（仍不够全面）
- C. 四层：技术性（9 字段）+ 结构性（8 字段）+ 作者思想（4 字段）+ 叙事约束（5 字段）

**最终选择**：C

**理由**：四层分别对应"怎么写"（技术）、"怎么组织"（结构）、"为什么写"（思想）、"不写什么"（约束），覆盖风格的全维度。指令优先级裁决框架 L1 安全边界 > L2 角色世界 > L3 风格技法 > L4 默认生成。

**扩展点**：每层字段独立扩展，DB 使用 JSON 列存储，无需迁移

#### 决策 4：所有 DELETE 操作使用软删除

**问题描述**：用户误删角色/世界书条目/项目/章节/风格卡后如何恢复？

**可选方案**：
- A. 硬删除 + 定期备份（恢复困难）
- B. 硬删除 + 撤销栈（仅限当前会话）
- C. 软删除（`is_deleted = 1, deleted_at = datetime('now')`）+ 回收站

**最终选择**：C

**理由**：软删除数据不丢失，回收站 UI 支持查看和恢复。所有 SELECT 查询添加 `WHERE is_deleted = 0` 过滤。注意 `volumes` 表无 `is_deleted` 列。

**扩展点**：回收站已实现 `trash:list/restore` IPC

#### 决策 5：打包禁用 asar + dir 模式 + C# 启动器

**问题描述**：electron-builder 默认 asar 打包后，better-sqlite3 的 `.node` 原生模块加载失败，NSIS portable 包装器无法启动 electron.exe 子进程

**可选方案**：
- A. 使用 asar + asarUnpack（仍然有路径问题）
- B. 使用 NSIS portable（包装器启动失败）
- C. 禁用 asar + dir 模式 + C# 启动器隐藏命令行窗口

**最终选择**：C

**理由**：禁用 asar 后 `win-unpacked/resources/app/` 为目录结构，better-sqlite3 `.node` 文件直接可见。dir 模式不生成 NSIS 包装器。C# 编译的 `SillyNovel.exe` 作为无窗口启动器，调用 `electron.exe` 并隐藏控制台窗口。repack.mjs 脚本自动化 6 步打包流程。

**扩展点**：package.json 的 `build.portable` 配置保留，可随时切回 NSIS

#### 决策 6：动态超时计算

**问题描述**：不同文本长度和 token 数量需要不同超时时间，固定超时要么太短（大文本失败）要么太长（小文本等待久）

**可选方案**：
- A. 固定 3 分钟超时（大文本失败）
- B. 按文本长度线性计算（忽略 token 影响）
- C. `30s + 每500字10s + 每4096 tokens 30s`，本地模型 3x，上限 720s

**最终选择**：C

**理由**：同时考虑输入文本长度和输出 token 数量，本地模型推理较慢给予 3 倍超时，720 秒上限防止无限等待。纯函数设计，主进程和 Worker 共享一致的超时计算。

**扩展点**：公式参数可调整，已用于 Worker requestLlm / 主进程 handleLlmRequest / LLMService AbortController 三层

---

（继续输出下一部分）

<!-- 第 4/5 部分 -->

## 5. 数据层完整细节

### 存储方案

| 存储类型 | 技术 | 选择原因 |
|----------|------|----------|
| 业务数据 | SQLite (better-sqlite3) | 同步 API 简化代码，WAL 模式并发读，外键约束保证完整性 |
| 配置数据 | electron-store | 支持 safeStorage 加密 API Key，JSON 格式可读 |
| 日志数据 | 文件系统 | 7 天保留 + 50MB 总量限制 + 磁盘满保护 |

数据库路径：`app.getPath('userData') + '/database.db'`

### 数据库表结构（13 个迁移文件汇总）

#### `projects` 表

```sql
CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT DEFAULT '',
  word_count INTEGER DEFAULT 0,
  target_word_count INTEGER DEFAULT 200000,
  current_chapter_id TEXT,
  current_volume_id TEXT,
  settings TEXT DEFAULT '{}',  -- JSON: ProjectSettings
  active_style_id TEXT,         -- 007 迁移新增
  creation_draft_json TEXT,     -- 012 迁移新增
  is_deleted INTEGER DEFAULT 0,
  deleted_at TEXT,
  created_at INTEGER,
  updated_at INTEGER
);
```

| 字段 | 业务含义 | 约束理由 |
|------|----------|----------|
| `id` | UUID | 主键 |
| `name` | 项目名 | NOT NULL |
| `target_word_count` | 目标字数 | 默认 20 万 |
| `settings` | 项目设置 JSON | 序列化存储 |
| `active_style_id` | 激活风格卡 ID | 按项目持久化 |
| `creation_draft_json` | 创作草稿 | 持久化控制项状态 |
| `is_deleted` / `deleted_at` | 软删除 | 数据安全 |

#### `volumes` 表

```sql
CREATE TABLE volumes (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL,
  word_count INTEGER DEFAULT 0,
  "order" INTEGER DEFAULT 0,
  created_at INTEGER,
  updated_at INTEGER,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

**注意**：`volumes` 表无 `is_deleted` 列，INSERT 语句不可包含 `is_deleted`

#### `chapters` 表

```sql
CREATE TABLE chapters (
  id TEXT PRIMARY KEY,
  volume_id TEXT,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT DEFAULT '',
  word_count INTEGER DEFAULT 0,
  "order" INTEGER DEFAULT 0,
  tags TEXT DEFAULT '[]',  -- JSON: string[]
  is_deleted INTEGER DEFAULT 0,
  deleted_at TEXT,
  created_at INTEGER,
  updated_at INTEGER,
  FOREIGN KEY (volume_id) REFERENCES volumes(id) ON DELETE SET NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

#### `characters` 表

```sql
CREATE TABLE characters (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  avatar_text TEXT DEFAULT '',
  role TEXT DEFAULT 'supporting',  -- 002 迁移移除 CHECK 约束
  keywords TEXT DEFAULT '[]',
  tags TEXT DEFAULT '[]',
  source_text TEXT DEFAULT '',
  -- 005 深度风格字段
  secrets_json TEXT,
  scene_slices_json TEXT,
  ambiguities_json TEXT,
  -- 006 深度资产字段
  alias TEXT,
  core_persona TEXT,
  hidden_persona TEXT,
  real_persona TEXT,
  thought_fragment TEXT,
  reaction_pattern TEXT,
  appearance_json TEXT,
  created_at INTEGER,
  updated_at INTEGER,
  is_deleted INTEGER DEFAULT 0,
  deleted_at TEXT,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

**注意**：`role` 列 CHECK 约束已被 002 迁移移除，应用层负责限制值

#### `character_fields` 表

```sql
CREATE TABLE character_fields (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL,
  field_key TEXT NOT NULL CHECK(field_key IN (
    'coreSetting', 'dialogueExample', 'narrativeStyle',
    'appearance', 'background', 'secret', 'formOfAddress'
  )),
  type TEXT DEFAULT 'text',  -- text / dialogue
  content TEXT DEFAULT '',
  dialogues TEXT DEFAULT '[]',  -- JSON: {speaker, text}[]
  created_at INTEGER,
  updated_at INTEGER,
  UNIQUE(character_id, field_key),
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
);
```

#### `worldbook_entries` 表

```sql
CREATE TABLE worldbook_entries (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT DEFAULT '',
  keywords TEXT DEFAULT '[]',
  priority TEXT DEFAULT 'p2' CHECK(priority IN ('p0','p1','p2')),
  inject_pos TEXT DEFAULT 'system' CHECK(inject_pos IN ('system','author_note')),
  scope TEXT DEFAULT 'global' CHECK(scope IN ('global','chapters')),
  scope_chapters TEXT DEFAULT '[]',
  triggered INTEGER DEFAULT 0,
  group_label TEXT,
  -- 005 深度风格字段
  atmosphere TEXT,
  "function" TEXT,
  metaphor TEXT,
  -- 006 文明逻辑
  civilization_logic TEXT,
  -- 009 三级架构
  scene_tag TEXT,
  trigger_behaviors TEXT DEFAULT '[]',
  typical_behavior TEXT,
  -- 010 冲突标记
  conflict_tags TEXT DEFAULT '[]',
  created_at INTEGER,
  updated_at INTEGER,
  is_deleted INTEGER DEFAULT 0,
  deleted_at TEXT,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

#### `worldbook_relations` 表（P2 关系网络，009 迁移）

```sql
CREATE TABLE worldbook_relations (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  char_a_id TEXT,
  char_b_id TEXT,
  char_a_name TEXT,
  char_b_name TEXT,
  public_pattern TEXT,    -- 公众互动模式
  private_pattern TEXT,   -- 私人互动模式
  inertia_action TEXT,    -- 历史惯性动作
  keywords TEXT DEFAULT '[]',
  conflict_tags TEXT DEFAULT '[]',  -- 010 迁移新增
  created_at INTEGER,
  updated_at INTEGER,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

#### `worldbook_inject_stats` 表

```sql
CREATE TABLE worldbook_inject_stats (
  entry_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  count INTEGER DEFAULT 0,
  last_injected_at INTEGER,
  PRIMARY KEY(entry_id, chapter_id)
);
```

#### `style_roles` 表

```sql
CREATE TABLE style_roles (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  config TEXT DEFAULT '{}',  -- JSON: StyleConfig
  -- 005 风格指纹
  style_fingerprint_json TEXT,
  -- 008 结构性 + 作者指纹
  structural_style_json TEXT,
  author_fingerprint_json TEXT,
  -- 011 叙事约束指纹
  narrative_constraint_json TEXT,
  sample_text TEXT,
  created_at INTEGER,
  updated_at INTEGER,
  is_deleted INTEGER DEFAULT 0,
  deleted_at TEXT,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

#### `presets` 表（013 迁移）

```sql
CREATE TABLE presets (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  control_items_json TEXT NOT NULL,
  source TEXT DEFAULT 'distill',
  is_deleted INTEGER DEFAULT 0,
  deleted_at TEXT,
  created_at INTEGER,
  updated_at INTEGER,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

#### `chat_messages` 表

```sql
CREATE TABLE chat_messages (
  id TEXT PRIMARY KEY,
  chapter_id TEXT,
  type TEXT CHECK(type IN ('system','author','character','god')),
  speaker TEXT,
  speaker_id TEXT,
  text TEXT DEFAULT '',
  insertable INTEGER DEFAULT 0,
  inserted INTEGER DEFAULT 0,
  char_class TEXT,
  tokens INTEGER DEFAULT 0,
  created_at INTEGER,
  FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
);
```

**注意**：`type` 字段值为 `system/author/character/god`（DB 格式），非 OpenAI 的 `system/user/assistant`。`convertRoleToDb` / `convertRoleFromDb` 负责转换

#### `ai_tasks` 表

```sql
CREATE TABLE ai_tasks (
  id TEXT PRIMARY KEY,
  type TEXT CHECK(type IN ('continue-write','rewrite','ask-character','chat','generate','distill','create')),
  status TEXT CHECK(status IN ('pending','running','completed','failed','cancelled')),
  progress INTEGER DEFAULT 0,
  progress_text TEXT,
  result TEXT,
  error TEXT,
  created_at INTEGER,
  updated_at INTEGER
);
```

#### `generation_results` 表

```sql
CREATE TABLE generation_results (
  id TEXT PRIMARY KEY,
  style_id TEXT,
  input TEXT,
  output TEXT,
  branches TEXT DEFAULT '[]',  -- JSON: GenerationBranch[]
  adopted_branch_index INTEGER DEFAULT -1,  -- -1 表示未采用
  created_at INTEGER,
  FOREIGN KEY (style_id) REFERENCES style_roles(id) ON DELETE SET NULL
);
```

#### `_migrations` 表

```sql
CREATE TABLE _migrations (
  id TEXT PRIMARY KEY,
  executed_at INTEGER
);
```

### 数据迁移记录

| 编号 | 文件 | 操作 |
|------|------|------|
| 001 | `001_init.sql` | 初始化所有表 + 索引 + 视图 `v_project_overview` |
| 002 | `002_remove_role_check.sql` | 移除 `characters.role` CHECK 约束（重建表） |
| 003 | `003_remove_role_check_retry.sql` | 002 重试（文件曾被截断） |
| 004 | `004_add_formOfAddress_field.sql` | `character_fields` 添加 `formOfAddress` 到 CHECK |
| 005 | `005_add_deep_style_fields.sql` | characters +3 深度字段 / worldbook +3 / style +1 |
| 006 | `006_add_deep_asset_fields.sql` | characters +7 深度资产 / worldbook +1 |
| 007 | `007_add_active_style_id.sql` | projects +active_style_id |
| 008 | `008_add_structural_and_author_fingerprints.sql` | style +structural_style_json +author_fingerprint_json |
| 009 | `009_worldbook_three_tier.sql` | worldbook +3 三级字段 + 新建 worldbook_relations 表 |
| 010 | `010_add_conflict_tags.sql` | worldbook +conflict_tags / worldbook_relations +conflict_tags |
| 011 | `011_add_narrative_constraint_fingerprint.sql` | style +narrative_constraint_json |
| 012 | `012_add_creation_draft.sql` | projects +creation_draft_json |
| 013 | `013_add_presets_table.sql` | 新建 presets 表 |

### 配置文件完整示例（electron-store 默认配置）

```json
{
  "apiConfig": {
    "endpoint": "https://api.deepseek.com/v1",
    "apiEndpoint": "https://api.deepseek.com/v1",
    "model": "deepseek-v4-flash",
    "modelName": "deepseek-v4-flash",
    "apiKey": "<safeStorage encrypted base64>",
    "maxConcurrency": 3,
    "timeout": 30000,
    "provider": "openai",
    "modelProvider": "cloud"
  },
  "humanizationDefaults": {
    "aiLevel": "light",
    "l2Intensity": 0.3
  },
  "autoSaveInterval": 30000,
  "lastOpenedProjectId": null,
  "libraryPath": "",
  "logPath": "",
  "customSystemPrefix": "",
  "customPrefixEnabled": false
}
```

### 全局状态对象（Pinia stores）

| Store | 关键 state | 读写时机 |
|-------|-----------|----------|
| writing | `editorContent` / `isDirty` / `isGenerating` / `branches` | 编辑器输入 / AI 生成 / 自动保存 |
| character | `characters` / `currentCharacterId` / `distillState` | 项目加载 / 角色选择 / 蒸馏 |
| creation | `controlItems`(19项) / `outputContent` / `isGenerating` | 用户配置 / AI 生成 / 草稿保存 |
| settings | `apiEndpoint` / `apiKey` / `modelName` / `humanityLevel` / `aiLevel` | App 挂载预加载 / 设置页修改 |
| style | `styleCards` / `currentStyleId` | 项目加载 / 风格选择 |
| theater | `messages` / `mode` / `activeCharacters` | 剧场交互 |
| worldbook | `entries` / `relations` | 项目加载 / 条目编辑 |

---

## 6. UI 层完整细节

### 组件树

```
App.vue (app-layout grid: 60px + 1fr / 1fr + 24px)
├── NaiveProvider.vue (NConfigProvider 主题包装)
├── AppRail.vue (左侧 60px 导航栏, -webkit-app-region: drag)
│   └── 7 个导航按钮 (写作/创作/角色/世界书/风格/剧场/设置) + 窗口控制(最小化/最大化/关闭)
├── RouterView
│   ├── WriterView.vue (写作工作台, 3 列 grid)
│   │   ├── EditorTabs.vue (项目标签页, flex: 0 1 220px; min-width: 120px)
│   │   ├── ChapterTree.vue (目录: 章节树 + 当前章节大纲)
│   │   ├── EditorSurface.vue (Milkdown 编辑器)
│   │   │   ├── FloatingToolbar.vue (浮动工具栏: 续写/仿写/询问/世界书/排版/字体)
│   │   │   │   ├── ContinueContextPopover.vue (续写上下文配置)
│   │   │   │   └── FontSettingsPopover.vue (字体设置, 3 预设)
│   │   │   ├── DeepAnalysisPanel.vue (Teleport to body, 深度分析)
│   │   │   ├── StyleCheckPanel.vue (Teleport to body, 风格检测)
│   │   │   └── PolishComparePanel.vue (createApp 独立挂载, 仿写对比)
│   │   └── ContextPanel.vue (右侧上下文面板)
│   │       ├── BranchPanel.vue (分支结果)
│   │       └── WritingSuggestionsPanel.vue (AI 写作建议)
│   │
│   ├── CreationView.vue (创作模块)
│   │   ├── ControlPanel.vue (19 项控制项)
│   │   └── WritingPanel / ContinuePanel / RewritePanel (三模式切换)
│   │       └── OutputArea.vue (输出区)
│   │
│   ├── CharacterWorkshop.vue (角色工坊, 340px 左侧 + 1fr 右侧)
│   │   ├── CharacterToolbar.vue (两排: 标题+按钮)
│   │   ├── CharacterGrid.vue (单列网格)
│   │   │   └── CharacterCard.vue × N (可拖拽, 4 色头像)
│   │   └── DetailPanel.vue (~1207 行, 查看+编辑模式)
│   │       ├── FieldGroup.vue × N (可折叠字段组)
│   │       └── DetailFooter.vue (保存/导出/生成世界书)
│   │
│   ├── WorldbookView.vue (世界书房, 左树+右编辑)
│   │   ├── LeftHeader.vue (标题+搜索+过滤)
│   │   ├── TreeDivider.vue × 3 (P0/P1/P2 分隔条, 拖拽目标)
│   │   ├── TreeEntry.vue × N (可拖拽, 优先级色条)
│   │   ├── RightTitleInput.vue / RightTriggeredBadge.vue (脉冲动画)
│   │   ├── MetaSelect.vue / KeywordChips.vue / ContentTextarea.vue (防抖 2s autosave)
│   │   ├── InjectChart.vue (注入频率柱状图)
│   │   └── RightFooter.vue (保存/导出/删除)
│   │
│   ├── StyleLabView.vue (风格实验室)
│   │   ├── StyleListWrapper.vue (风格卡列表 + 导入/导出)
│   │   ├── ControlsWrapper.vue (生成控制 + 分支 + 历史)
│   │   ├── PanelRightEditor.vue (源文本+输出双栏)
│   │   ├── StructuralStyleEditor.vue (8 字段, details 折叠)
│   │   ├── AuthorFingerprintEditor.vue (4 字段)
│   │   └── NarrativeConstraintEditor.vue (5 字段)
│   │
│   ├── TheaterView.vue (交互剧场)
│   │   ├── CharList.vue → CharCard.vue → CharCardAvatar/Info/Name/Desc
│   │   ├── ChatHeader.vue (title + badge + clear)
│   │   ├── ChatMessages.vue → MsgRow.vue → MsgAvatar/Content/Name/Bubble/Action
│   │   ├── ChatInputArea.vue → ChatToolbar + ChatInputBox + SendArea
│   │   └── DrawerContent.vue (统计: StatsGrid + TensionChart + ReactionTimeline)
│   │
│   └── SettingsView.vue (设置页, 含回收站入口)
│
├── AppStatusBar.vue (底部 24px 状态栏)
│
└── (Teleport to body)
    ├── DeepAnalysisPanel.vue
    ├── StyleCheckPanel.vue
    └── PolishComparePanel.vue
```

### 路由/页面切换逻辑

- **hash 路由**：`createWebHashHistory()` 适配 `file://`
- **懒加载**：所有路由 `() => import()` 动态导入
- **路由守卫**：离开 `/writer` 时检查 `isDirty`，`window.confirm` 确认
- **AppRail 导航**：`router.push('/${key}')` 切换页面

### 动画与过渡效果

| 动画 | 实现方式 | 用途 |
|------|----------|------|
| `blink` | `@keyframes blink { 50% { opacity: 0; } }` | 流式生成光标闪烁 |
| `fade-in-up` | CSS class + `nth-child` 延迟 | 角色卡/风格卡入场动画 |
| `triggerBorderPulse` | `@keyframes` 脉冲 | 世界书条目触发高亮 |
| `gen-badge-pulse` | `@keyframes` 脉冲 | 生成徽章 |
| `breathing` | CSS animation | 浮动工具栏生成中呼吸效果 |
| `format-spinner` | `@keyframes spin` | 排版按钮旋转 |
| `sc-panel` | Vue `<Transition>` | 风格检测面板进出 |
| `dotPulse` | `@keyframes` | 触发徽章圆点脉冲 |
| hover 过渡 | `transition: background/color/transform var(--duration-fast)` | 全局 hover 效果 |
| `button-hover-lift` | CSS 变量 `--button-hover-lift` | 按钮 hover 上浮 |

### 口头讨论过的界面微调

- 角色工坊左侧宽度从 240px → 280px → 340px（用户反馈"太窄""四个字被挤成竖着排"）
- 工具栏改为两排布局（标题一排，按钮一排）
- 世界书房标题字号从 13px → 16px，添加 `letter-spacing: 0.02em`
- 世界书房删除"从文本提取"按钮和函数（已集成到深度分析）
- 目录删除"折叠/展开大纲"按钮（简化为 2 个按钮）
- 续写面板改为上下分框可调节（删除提示文本）
- 项目标签页改为浏览器风格（未满 220px，满了压缩至 120px 后滚动）
- AppRail 图标从 40x40 → 36x36，SVG 从 20x20 → 18x18

---

（继续输出下一部分）

<!-- 第 5/5 部分 -->

## 7. 错误处理与边界情况

### 可能出错的环节

| 环节 | 错误类型 | 处理方式 |
|------|----------|----------|
| LLM 网络调用 | 401/403/404/429/5xx/TypeError | `mapError` 统一映射为中文提示 |
| LLM 流式输出 | 截断（finish_reason='length'） | `onTruncated(true)` 回调，前端黄色警告 |
| LLM JSON 解析 | 格式错误/截断 | `extractJson` 5 级容错（直接解析→剥离 markdown→括号配对→数组边界） |
| 数据库操作 | SQL 错误/锁竞争 | `withErrorHandler` 包裹 + WAL 模式 + busy_timeout 5000ms |
| 文件 I/O | 磁盘满 | Logger 置位 `diskFull`，跳过文件写入仅输出控制台，5 分钟探测恢复 |
| 用户输入 | 空值/超长 | 前端校验 + 后端兜底（空值默认值、超长截断） |
| 并发冲突 | 多个 AI 请求竞争 | 递增 token 竞态保护 + Semaphore 并发控制 |
| IPC 序列化 | Vue reactive proxy | `JSON.parse(JSON.stringify())` 深拷贝为普通对象 |
| Worker 通信 | LLM 调用失败 | 错误中文化映射（401/429/ECONNREFUSED/timeout/404/5xx） |
| Electron 窗口 | 关闭时未保存 | `window:check-dirty` 回调 + 三选项对话框 + 60 秒超时兜底 |

### 错误捕获与日志策略

- **全局异常**：`process.on('uncaughtException')` / `process.on('unhandledRejection')` — 记录日志 + 弹框提示，不退出应用
- **IPC handler**：`withErrorHandler` 统一包裹，返回 `{ success: false, error: message, code }`
- **日志脱敏**：`sk-*` API Key + `Bearer` token → `***`，超 500 字符截断
- **日志滚动**：10MB 单文件上限，7 天保留，50MB 总量上限
- **用户提示**：所有面向用户的错误均为中文，不暴露技术栈

### 边界条件处理

| 边界条件 | 处理方式 |
|----------|----------|
| 编辑器空内容续写 | `message.warning('编辑器中没有内容，无法续写')` |
| 角色名为空 | 默认 '未命名角色' |
| 世界书 projectId 缺失 | `loadEntries` 记录错误并返回空数组 |
| Vue reactive proxy 跨 IPC | `JSON.parse(JSON.stringify())` 深拷贝 |
| totalTokens > 32000 | 截断历史，保留最近 10 轮 |
| 流式输出已推送 chunk 后网络错误 | 不重试（避免重复输出） |
| 蒸馏次要角色提取不到 | 非代码缺陷（原文提及次数少），黄金标准含 8 个角色 |
| 旧数据 appearance_json 为 NULL | 不包装进 face 字段，直接显示旧字符串 |
| volumes 表无 is_deleted | INSERT 语句不包含 is_deleted |
| worldbook 删除按精确 ID | `char-wb-${character.id}` 而非 LIKE |
| 批量导入同名冲突 | overwrite/skip/copy 三选项 |

---

## 8. 测试与质量

### 已有测试文件

| 测试文件 | 覆盖范围 |
|----------|----------|
| `src/__tests__/parseCharacterJson.test.ts` | 角色卡 JSON 解析容错 |
| `src/__tests__/parseWorldbookJson.test.ts`（如存在） | 世界书 JSON 解析 |
| `src/__tests__/styleChecker.test.ts` | 风格检测 |
| `src/__tests__/characterCardToRow.test.ts` | 角色卡 DB 转换 |
| `src/__tests__/normalizeChar.test.ts` | 角色归一化 |
| `src/__tests__/ContextWeaver.test.ts` | 上下文编织器 |
| `src/__tests__/LLMService.test.ts` | LLM 服务 |
| `src/__tests__/Semaphore.test.ts` | 信号量并发控制 |
| `src/__tests__/AiPolisher.test.ts` | L3 后处理 |

### 未编写的测试用例

- 端到端写作流程（续写 → 评估 → 微调 → 插入正文）
- 深度分析全流程（分段 → 提取 → 合并 → 导入）
- 交互剧场多轮对话
- 数据库迁移回滚
- 2K 分辨率 UI 适配
- 多项目切换数据隔离

### 测试框架选择

- **Vitest**（`^4.1.10`）：Vite 原生集成，快速 HMR，TypeScript 支持，与项目构建工具一致
- **E2E**：`scripts/test-import-export.mjs` + CDP 自动化脚本（`.trae/audit/cdp-*.mjs`）

---

## 9. 开发状态与历史

### 已完成功能清单及完成度

| 功能 | 完成度 | 说明 |
|------|--------|------|
| 写作编辑器（Milkdown + 章节树 + 工具栏） | 100% | 含排版、字体设置、分支、仿写对比 |
| 创作模块（19 项控制 + 三模式 + 评估微调） | 100% | 含草稿持久化、冲突检测、预设 |
| 角色工坊（角色卡 + 深度字段 + 深度分析） | 100% | 含 14 深度字段、结构化外貌 |
| 世界书房（P0/P1/P2 三级 + 关系网络） | 100% | 含注入统计、拖拽分组、冲突标记 |
| 风格实验室（四层指纹 + 分支 + 历史） | 100% | 含 26 字段四层指纹编辑器 |
| 交互剧场（询问/推演 + 张力曲线） | 100% | 含消息插入正文、反应时间线 |
| 深度分析（4 种模式 + 分段并发） | 100% | 含字段完整率检查、批量导入 |
| 上下文编织引擎 | 100% | 含裁决框架、占位符替换、token 截断 |
| LLM 三 Provider 支持 | 100% | OpenAI/Anthropic/Ollama |
| L1/L2/L3 去 AI 化 | 100% | 指令注入 + 参数扰动 + 后处理 |
| 软删除 + 回收站 | 100% | 角色/世界书/项目/章节/风格卡 |
| 全局搜索（Ctrl+K） | 100% | IPC 优先 + 本地回退 |
| 错误报告导出 | 100% | ZIP 打包日志 |
| 2K 分辨率适配 | 100% | 字号自适应 |
| 打包（repack.mjs） | 100% | 6 步自动化 + 启动验证 |

### 已知 Bug

| Bug | 复现步骤 | 修复尝试 |
|-----|----------|----------|
| preload.ts 与 preload.cjs callStream 超时不一致 | ts 15 分钟 / cjs 5 分钟 | 需手动同步 |
| `theater.insertToEditor` minified 函数引用错误 | 压缩后 'y is not a function' | 已修复 |
| `export.errorReport` 超时 | 大量日志时 ZIP 打包超时 | 已修复 |
| 次要角色（罗罗/许雪萍/沉兵）提取不到 | 原文提及 1-2 次 | 非代码缺陷 |

### 下一步开发任务

1. **性能优化**：大文本（4 万字+）编辑器性能、深度分析速度
2. **测试覆盖**：端到端测试、迁移回滚测试
3. **多模型支持**：更多 LLM Provider（如 Google Gemini）
4. **协作功能**：项目导出/导入（部分已实现）
5. **UI 微调**：根据用户反馈持续优化

### 用户偏好与口头决定

| 偏好/决定 | 原话/描述 |
|-----------|-----------|
| 通信语言 | 中文 |
| UI 还原度 | 像素级还原设计规范 |
| CSS 值 | 必须使用 tokens.css 设计令牌，禁止硬编码颜色 |
| 错误提示 | 中文提示，不暴露技术栈 |
| 数据安全 | 所有用户数据本地存储，不上传 |
| 软删除 | 所有 DELETE 改为软删除 |
| 角色工坊宽度 | 左侧 340px（用户反馈"太窄""四个字被挤成竖着排"） |
| 世界书房图标 | "超大的图标"需要缩小 |
| 续写面板 | 上下分框可调节，删除提示文本 |
| 项目标签页 | 浏览器标签页风格 |
| 目录 | 简化逻辑，适合长/短/中篇 |
| 排版联动 | 目录列表体现不同标题层级 |
| 打包 | 禁用 asar，dir 模式 + C# 启动器 |
| 启动速度 | 需要快 |
| 弹窗 | 不喜欢太大 |
| 蒸馏功能 | 已集成到深度分析，删除旧 UI |

---

## 10. 构建、打包与运行

### 开发环境搭建

```bash
# 1. 安装依赖
npm install

# 2. 重编译 better-sqlite3 为 Electron ABI
node rebuild-native.mjs

# 3. 开发模式运行
npm run dev
```

**环境要求**：
- Node.js（支持 ES2022 + ESM）
- Windows x64（当前仅支持 Windows）
- Electron 31.7.7

### 构建命令

| 命令 | 用途 |
|------|------|
| `npm run dev` | Vite 开发模式（HMR） |
| `npm run build` | `check-preload-sync` + `vue-tsc -b` + `vite build` |
| `npm run build:icons` | 生成 ICO/PNG 图标 |
| `npm run pack` | 完整打包（icons + build + electron-builder --win） |
| `npm run pack:dir` | 仅打包目录（不生成 exe） |
| `npm run repack` | 一键重新打包（6 步自动化） |
| `npm test` | Vitest 单元测试 |
| `npm run test:e2e` | E2E 导入导出测试 |

### 打包配置详解

**electron-builder 配置**（内嵌于 `package.json`）：

```json
{
  "build": {
    "appId": "com.sillynovel.app",
    "productName": "SillyNovel",
    "directories": {
      "output": "release2",
      "buildResources": "build-resources"
    },
    "files": ["dist/**/*", "dist-electron/**/*", "package.json"],
    "asar": false,
    "asarUnpack": ["**/*.node", "node_modules/better-sqlite3/**/*"],
    "win": {
      "icon": "build-resources/icon.ico",
      "target": [{ "target": "portable", "arch": ["x64"] }]
    },
    "portable": {
      "artifactName": "SillyNovel-Portable-${version}.exe"
    }
  }
}
```

**repack.mjs 6 步流程**：

1. 生成图标（`node build-icons.mjs`）
2. 构建前端+主进程（`vue-tsc -b` + `vite build`）
3. 下载 better-sqlite3 Electron 31 预编译二进制（`prebuild-install --runtime electron --target 31.7.7`）
4. 准备 win-unpacked 目录（复用或从 Electron cache 解压）
5. 复制到 `release/SillyNovel/`（robocopy）+ 创建 `SillyNovel.bat` / `.vbs` / `.exe`（C# launcher）
6. 启动验证（`verify-exe.mjs`）

**关键设计**：
- 禁用 asar（better-sqlite3 `.node` 路径问题）
- 不使用 NSIS portable（包装器无法启动 electron.exe）
- C# launcher 隐藏命令行窗口
- `SillyNovel.bat`（直接启动）/ `SillyNovel.vbs`（隐藏窗口启动）/ `SillyNovel.exe`（C# 无窗口启动）

### 当前项目运行状态

- **可启动**：`release/SillyNovel/SillyNovel.exe` 或 `SillyNovel.bat`
- **依赖**：无需额外安装，所有依赖打包在 `release/SillyNovel/` 目录内
- **数据位置**：`%APPDATA%/SillyNovel/`（database.db + config.json + logs/）
- **已知问题**：首次启动需配置 API Key（设置页）
- **默认模型**：DeepSeek `deepseek-v4-flash`（`https://api.deepseek.com/v1`）

### vite.config.ts 关键配置

```typescript
// 两个 Electron 入口
electron({
  entry: ['electron-main/main.ts'],  // 主进程 → dist-electron/main.js
  // external: ['better-sqlite3', 'electron-store']
}),
electron({
  entry: {
    'workers/distill-worker-entry': 'electron-main/workers/distill-worker-entry.ts',
    // 对象 key 形式保留 workers/ 子目录
  },
}),
// 自定义插件
copyMigrationsPlugin(),  // 复制 SQL 迁移到 dist-electron/db/migrations/
copyPreloadPlugin(),     // 复制 preload.cjs 到 dist-electron/preload/（不经过 vite 编译）
// 路径别名
resolve: { alias: { '@': path.resolve(__dirname, './src') } }
```

**设计说明**：
- `preload.cjs` 必须是 CommonJS（Electron preload 限制），用 `.cjs` 后缀绕过 ESM，不经过 vite-plugin-electron 编译，直接复制
- SQL 迁移文件需复制到 dist-electron 供生产环境使用
- Worker 入口使用对象 key 形式保留 `workers/` 子目录结构
