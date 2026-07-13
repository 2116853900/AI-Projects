# SillyNovel 核心研发纲要（最终版）

> 本文档为 SillyNovel 后续所有编程工作的唯一权威依据。UI 前端已 100% 验收通过，**不可再进行任何视觉或布局修改**。

---

## 1. 产品核心理念

SillyNovel 围绕四大设计思想构建，每一项均与已完成的 UI 界面形成强对应：

### 1.1 角色卡即灵魂
- **理念**：角色卡是叙事的核心驱动单元，包含人设、对话示例、叙事风格备注、外貌、背景、隐藏秘密等结构化字段。
- **UI 关联**：`/characters` 视图（`CharacterWorkshop.vue` + 7 个子组件）已实现角色网格、详情面板、6 个 `FieldGroup` 折叠组、"一键蒸馏"按钮（`DistillStrip`）。后端需绑定蒸馏 API、字段保存、角色库 CRUD。

### 1.2 世界书即记忆
- **理念**：世界书是可被关键词触发的动态记忆库，按优先级（P0/P1/P2）和注入位置（system / author_note）分级注入。
- **UI 关联**：`/worldbook` 视图（`WorldbookView.vue` + 12 个子组件）已实现条目树、优先级色条、触发关键词 chip、注入统计柱状图。后端需实现触发匹配算法、编织器集成、注入可视化反馈（`RightTriggeredBadge` 脉冲）。

### 1.3 上下文编织引擎
- **理念**：所有 LLM 请求必须经过 `ContextWeaver` 纯函数组装，按固定顺序拼接 system / user 消息，禁止渲染进程直连 LLM。
- **UI 关联**：写作编辑器 `/writer` 的 `FloatingToolbar`（续写/仿写/询问角色/世界书）、风格实验室 `/style-lab` 的"生成"按钮、交互剧场 `/theater` 的 `SendBtn` 均为编织引擎的触发入口。

### 1.4 交互剧场
- **理念**：创作者与角色进行多轮对话，支持"询问模式"（创作者提问）和"推演模式"（上帝指令推动剧情），推演结果可插入正文。
- **UI 关联**：`/theater` 视图（`TheaterView.vue` + 53 个子组件）已实现抽屉折叠、`ModeToggle`、`MsgBubble`（不同角色不同左边框色）、`GodDivider`、`ReactionTimeline`、`InsertAllRow`。后端需实现聊天流式输出、推演内容解析、一键插入正文。

---

## 2. 全局约束与技术边界

### 2.1 最终技术栈

| 层级 | 技术 | 版本 | 用途 |
|------|------|------|------|
| 桌面框架 | Electron | ^31 | 主进程 + 渲染进程隔离 |
| 前端框架 | Vue 3 | ^3.5.13 | 已就位，禁改 |
| UI 库 | Naive UI | ^2.40.3 | 已就位，仅用 NConfigProvider |
| 路由 | Vue Router | ^4.5.0 | 已就位 |
| 状态管理 | Pinia | ^2.3.0 | **待引入** |
| 数据库 | better-sqlite3 | ^11 | 本地结构化数据 |
| 持久化 | electron-store | ^10 | 配置与轻量数据 |
| 构建 | Vite + electron-builder | ^6 / ^24 | 已就位 + 待配置 |
| 类型 | TypeScript | ^5.7.3 | 已就位 |

### 2.2 性能要求
- **持续高性能模式**：UI 主线程 60fps，AI 调用与文本处理在 Worker Threads 中执行
- **多核 CPU 利用**：通过 `worker_threads` 并行处理蒸馏、编织、后处理
- **内存**：无硬限，但必须防止泄漏（流式输出完成后释放、长对话定期截断）
- **数据库**：better-sqlite3 同步调用但置于主进程，渲染进程通过 IPC 访问

### 2.3 网络隔离
- **所有 LLM 请求由主进程代理**，渲染进程禁止任何 `fetch`/`XMLHttpRequest` 直连 LLM API
- 渲染进程仅通过 `ipcRenderer.invoke('ai:call', payload)` 调用
- 主进程封装 `LLMService`，统一处理 API Key、超时、重试、流式输出
- CSP 策略：渲染进程 `connect-src` 仅允许 `ipc:`

### 2.4 日志铁律
- **路径**：`userData/logs/`
- **文件名**：`YYYY-MM-DD.log`（每日一个文件）
- **格式**：`[HH:mm:ss.SSS][LEVEL][module] message + stack`
- **级别**：`DEBUG` / `INFO` / `WARN` / `ERROR`
- **模块标识**：`[main]` / `[renderer]` / `[weaver]` / `[distill]` / `[ai]` / `[db]` / `[theater]`
- **错误报告导出**：将最近 7 天日志 + 数据库快照（脱敏）打包为 ZIP，通过 `dialog.showSaveDialog` 选择路径
- **实现**：使用 `electron-log` 或自实现 `rollbar`-like 写入器

### 2.5 数据安全
- **API Key 加密存储**：使用 `electron-store` + `safeStorage`（Electron 内置）加密
- **所有用户数据存于本地**：`userData/` 目录下，包括 `projects/`（项目文件）、`database.db`（SQLite）、`config.json`（加密配置）
- **禁止任何遥测**：不收集任何用户数据

### 2.6 打包与体积
- **目标体积**：<20GB（含 Electron 运行时 + 依赖 + 用户数据缓存空间预留）
- **代码整洁**：ESLint + Prettier 强制，无未使用导入
- **Tree-shaking**：Vite 生产构建已启用

### 2.7 UI 保护条款（绝对红线）
- **禁止修改已验收的 Vue 组件模板结构和样式**
- **禁止新增硬编码视觉数值**（颜色、尺寸、间距），必须使用 `src/styles/tokens.css` 中的 CSS 变量
- **禁止删除或替换设计令牌变量**
- 新增功能只能：填充业务逻辑、绑定数据、调用 IPC、在 `<script setup>` 中补充代码
- 如需在模板中新增数据绑定，必须使用已存在的 DOM 节点，不得新增元素

---

## 3. 核心数据结构定义

> 所有接口定义于 `src/types/` 目录，建议按模块拆分：`character.ts` / `worldbook.ts` / `scene.ts` / `weaver.ts` / `project.ts` / `chat.ts`。

### 3.1 Project

```typescript
// src/types/project.ts
interface Project {
  id: string                          // UUID
  name: string                        // 项目名（显示在 AppTitlebar）
  path: string                        // 文件系统路径
  createdAt: number                   // Unix timestamp
  updatedAt: number
  wordCount: number                   // 总字数
  targetWordCount: number             // 目标字数（状态栏进度条）
  currentChapterId: string | null
  currentVolumeId: string | null
  settings: ProjectSettings
}

interface ProjectSettings {
  defaultStyleId: string | null       // 默认风格角色
  defaultAiLevel: 'light' | 'medium' | 'heavy'  // 去 AI 味强度，默认 'light'
  language: 'zh-CN'
  autoSaveInterval: number            // 自动保存间隔（ms），默认 30000
}

interface Volume {
  id: string
  projectId: string
  title: string
  order: number
  chapters: Chapter[]
}

interface Chapter {
  id: string
  volumeId: string
  title: string
  content: string                     // Markdown 格式正文
  wordCount: number
  order: number
  createdAt: number
  updatedAt: number
  tags?: string[]
}
```

### 3.2 CharacterCard

```typescript
// src/types/character.ts
type Role = 'protagonist' | 'supporting' | 'antagonist'
type TagKind = 'distilled' | 'worldbook'

interface CharacterCard {
  id: string                          // UUID
  projectId: string
  name: string
  avatarText: string                  // 单字头像
  role: Role
  keywords: string[]                  // 蒸馏关键词
  tags: TagKind[]
  fieldGroups: CharacterFieldGroup[]
  relations: CharacterRelation[]
  sourceText?: string                 // 蒸馏源文本
  createdAt: number
  updatedAt: number
}

interface CharacterFieldGroup {
  key: 'coreSetting' | 'dialogueExample' | 'narrativeStyle' | 'appearance' | 'background' | 'secret'
  label: string                       // 显示名
  preview: string                     // 折叠时预览
  content: string                     // text 类型字段内容
  type: 'text' | 'dialogue'
  dialogues: Dialogue[]               // dialogue 类型字段
}

interface Dialogue {
  speaker: string
  text: string
}

interface CharacterRelation {
  targetId: string                    // 关联角色 ID
  targetName: string
  label: string                       // 关系标签（室友/宿敌/导师）
  role: Role
}
```

### 3.3 WorldbookEntry

```typescript
// src/types/worldbook.ts
type Priority = 'p0' | 'p1' | 'p2'
type InjectPosition = 'system' | 'author_note'
type Scope = 'global' | 'chapters'

interface WorldbookEntry {
  id: string                          // UUID
  projectId: string
  title: string
  priority: Priority                  // P0 核心 / P1 重要 / P2 参考
  injectPos: InjectPosition           // 注入位置
  scope: Scope                        // 生效范围
  scopeChapters?: string[]            // scope='chapters' 时的章节 ID 列表
  keywords: string[]                  // 触发关键词
  content: string                     // 条目内容
  triggered: boolean                  // 是否当前已触发（运行时状态）
  injectStats: InjectStat[]           // 注入统计
  createdAt: number
  updatedAt: number
}

interface InjectStat {
  chapterId: string
  chapterTitle: string
  count: number                       // 注入次数
}

interface WorldbookGroup {
  label: string                       // 分组标签（人物关系/地点设定/事件规则/全局设定）
  count: number | string
  children: WorldbookEntry[]
}
```

### 3.4 SceneContext

```typescript
// src/types/scene.ts
interface SceneContext {
  chapterId: string
  chapterTitle: string
  location: string                    // 场景地点
  presentCharacters: string[]         // 在场角色 ID 列表
  mode: 'ask' | 'god'                 // 询问模式 / 推演模式
  atmosphere?: string                 // 氛围描述
}
```

### 3.5 ContextWeaver Input / Output

```typescript
// src/types/weaver.ts
interface ContextWeaverInput {
  projectId: string
  chapterId: string
  scene: SceneContext
  activeCharacters: CharacterCard[]   // 在场角色卡
  worldbookEntries: WorldbookEntry[]  // 全部世界书条目（编织器内部过滤）
  styleRole?: StyleRole               // 当前风格角色
  history: ChatMessage[]              // 对话历史（交互剧场）或最近编辑文本（写作）
  userInput: string                   // 用户输入
  placeholders?: Record<string, string>  // {{char:XX}} 替换映射
  aiLevel: 'light' | 'medium' | 'heavy'  // 去 AI 味强度
}

interface ContextWeaverOutput {
  systemMessage: string               // 拼接后的 system 消息
  userMessage: string                 // 拼接后的 user 消息
  triggeredEntries: WorldbookEntry[]  // 已触发的世界书条目（用于 UI 反馈）
  metadata: {
    totalTokens: number               // 预估 token 数
    systemTokens: number
    userTokens: number
    weaverDurationMs: number          // 编织耗时
  }
}
```

### 3.6 ChatMessage

```typescript
// src/types/chat.ts
type MessageType = 'system' | 'author' | 'character' | 'god'

interface ChatMessage {
  id: string                          // UUID
  chapterId: string
  type: MessageType
  speaker?: string                    // character 类型时的角色名
  speakerId?: string                  // 角色 ID
  text: string
  timestamp: number
  insertable: boolean                 // 是否可插入正文
  inserted: boolean                   // 是否已插入
  charClass?: string                  // UI 样式 class（char-linwq / char-chenmo 等）
  tokens?: number                     // 消耗 token 数
}
```

### 3.7 StyleRole

```typescript
// src/types/style.ts
interface StyleRole {
  id: string
  projectId: string
  name: string                        // 风格名（冷峻推理风）
  description: string                 // 风格描述
  config: StyleConfig
  createdAt: number
  updatedAt: number
}

interface StyleConfig {
  length: number                      // 生成长度（字），默认 500
  creativity: number                  // 创造性 0-1，默认 0.7
  temperature: number                 // 温度 0-1，默认 0.5
  injectWorldbook: boolean            // 是否注入世界书，默认 true
  injectCharacterCard: boolean        // 是否注入角色卡，默认 true
  coherence: boolean                  // 是否启用连贯性检查，默认 true
}

interface GenerationResult {
  id: string
  styleId: string
  input: string
  output: string
  branches: GenerationBranch[]
  adoptedBranchIndex: number          // -1 表示未采用
  createdAt: number
}

interface GenerationBranch {
  id: string
  text: string
  matchScore: number                  // 匹配度 0-100
}
```

### 3.8 AiTask

```typescript
// src/types/ai.ts
type AiTaskType = 'continue-write' | 'rewrite' | 'ask-character' | 'chat' | 'generate' | 'distill'
type AiTaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'

interface AiTask {
  id: string
  type: AiTaskType
  status: AiTaskStatus
  progress: number                    // 0-100
  progressText: string                // "生成中 48% — 剩余 23s"
  result?: string
  error?: string
  startedAt: number
  completedAt?: number
}
```

---

## 4. 禁止行为清单（绝对红线）

### 4.1 架构红线

| 编号 | 禁止行为 | 理由 |
|------|----------|------|
| R-01 | 渲染进程禁止任何网络请求（`fetch`/`XHR`/`WebSocket` 直连 LLM） | 网络隔离，API Key 保护 |
| R-02 | LLM 调用必须经过 `ContextWeaver` 纯函数组装 | 保证上下文一致性 |
| R-03 | 蒸馏过程必须与主创作流程隔离 | 防止蒸馏 API 异常影响主流程 |
| R-04 | 不自动覆盖角色卡的 `dialogueExample` 字段 | 用户确认后才保存 |
| R-05 | 流式输出期间锁定编辑器（`EditorSurface` 设为 `contentEditable=false`） | 防止用户中途修改导致冲突 |
| R-06 | 占位符 `{{char:XX}}` 必须替换为展开指令，不得透传给 LLM | 保证角色信息正确注入 |
| R-07 | 禁止静默吞错，所有异常必须记录日志并向上抛出 | 可调试性 |
| R-08 | 禁止在 Worker Thread 中访问数据库或 UI | 主进程独占 DB，Worker 仅处理纯计算 |

### 4.2 UI 保护红线（补充）

| 编号 | 禁止行为 | 理由 |
|------|----------|------|
| U-01 | 禁止修改已验收的 Vue 组件 `<template>` 结构 | UI 已 100% 验收通过 |
| U-02 | 禁止修改已验收的 Vue 组件 `<style scoped>` 内容 | 同上 |
| U-03 | 禁止在新增代码中硬编码颜色（`#hex` / `rgb()` / `rgba()`） | 必须使用 `var(--xxx)` |
| U-04 | 禁止在新增代码中硬编码尺寸/间距（`12px` / `1.5rem` 等） | 必须使用 `var(--spacer-xxx)` / `var(--radius-xxx)` |
| U-05 | 禁止删除或重命名 `src/styles/tokens.css` 中的 CSS 变量 | 全局令牌不可变 |
| U-06 | 禁止新增需要修改 DOM 结构的 v-if/v-for（必须复用已存在的节点） | 保持视觉一致性 |
| U-07 | 禁止修改 `src/router/index.ts` 中的路由路径 | 路由已固定 |
| U-08 | 禁止修改 `src/App.vue` 中的顶级 Grid 布局 | 主框架已固定 |
| U-09 | 后端逻辑只能在 `<script setup>` 中补充，或通过 props/emits 与组件通信 | 不得污染模板 |
| U-10 | 若必须新增 DOM 节点（如 Teleport 弹窗），必须先经用户确认 | 例外条款 |

### 4.3 数据红线

| 编号 | 禁止行为 | 理由 |
|------|----------|------|
| D-01 | 禁止将用户创作内容上传至任何服务器 | 数据本地化 |
| D-02 | 禁止明文存储 API Key | 必须使用 `safeStorage` 加密 |
| D-03 | 禁止删除项目文件时不备份 | 软删除 + 回收站 |
| D-04 | 禁止数据库迁移不提供回滚脚本 | 数据安全 |

---

## 5. 上下文编织器不可变逻辑

### 5.1 模块定位

- **文件**：`src/main/services/ContextWeaver.ts`
- **类型**：纯函数 `(input: ContextWeaverInput) => ContextWeaverOutput`
- **可测试性**：100% 纯函数，无副作用，可单元测试
- **不可变性**：输入参数不可变，内部不修改任何外部状态

### 5.2 message 拼接顺序

#### System 区（按顺序拼接）

```
1. 全局指令（固定的系统 prompt，定义 AI 为小说创作助手）
2. system 位置世界书条目（按 priority 降序：P0 → P1 → P2；同 priority 按 updatedAt 降序）
3. 激活角色卡信息：
   a. 角色人设（fieldGroups.coreSetting.content）
   b. 角色对话示例（fieldGroups.dialogueExample.dialogues，格式："{speaker}: {text}"）
   c. 角色叙事风格备注（fieldGroups.narrativeStyle.content）
4. 当前风格角色描述（styleRole.description，若存在）
5. 去 AI 味 L1 注入（根据 aiLevel 追加人性化写作指令）
```

#### User 区（按顺序拼接）

```
1. 场景状态（SceneContext：当前章节 + 地点 + 在场角色 + 模式）
2. author_note 位置世界书条目（按 priority 降序；同 priority 按 updatedAt 降序）
3. 最近 10 轮对话历史（ChatMessage[]，格式："{speaker}: {text}"；写作场景为最近 2000 字编辑文本）
4. 处理占位符后的用户输入（{{char:XX}} → 展开为角色指令）
```

### 5.3 占位符替换规则

| 占位符 | 替换为 | 示例 |
|--------|--------|------|
| `{{char:角色ID}}` | 该角色的 `coreSetting.content` + `narrativeStyle.content` | `{{char:lin-wanqiu}}` → "林晚秋：表面温和的天文系研究生...叙事风格：描写侧重内心独白..." |
| `{{char}}` | 当前章节的默认角色 | 同上 |
| `{{scene}}` | 当前场景状态 | "场景：旧城区·雨夜咖啡馆；在场：林晚秋, 陈默" |
| `{{style}}` | 当前风格角色描述 | "风格：冷峻推理风..." |

未匹配的占位符保留原样并记录 WARN 日志。

### 5.4 世界书触发匹配算法

```typescript
function isTriggered(entry: WorldbookEntry, context: { userInput: string; history: string[] }): boolean {
  if (entry.keywords.length === 0) return false
  const fullText = context.userInput + context.history.join('\n')
  // 任一关键词匹配即触发
  return entry.keywords.some(kw => fullText.includes(kw))
}
```

- 触发后 `entry.triggered = true`，UI 通过 `RightTriggeredBadge` 脉冲反馈
- 触发的条目按 priority 降序注入对应位置（system / author_note）

### 5.5 Token 预估

- 使用 `tiktoken` 或 `gpt-tokenizer` 预估 token 数
- 超出模型上下文窗口时，从 history 最早开始截断，保留最近 10 轮
- 截断后记录 INFO 日志

---

## 6. 去 AI 味引擎（已内嵌）

### 6.1 L1 源头注入

- **位置**：`ContextWeaver` 的 system 消息末尾追加
- **三档强度**：

| 强度 | 注入指令 |
|------|----------|
| light（默认） | "请以自然的人类写作风格输出，避免过度工整的句式和堆砌的形容词。" |
| medium | "请以自然的人类写作风格输出。要求：1) 避免使用'然而'、'总之'、'不仅如此'等连接词开头；2) 句式长短交替；3) 不使用万能开头如'在这个寂静的夜晚'。" |
| heavy | "请以高度个性化的人类写作风格输出。要求：1) 禁止使用任何模板化连接词；2) 句式必须打散重组；3) 删除所有万能开头和结尾；4) 加入口语化表达和不规则停顿。" |

- **配置**：`ProjectSettings.defaultAiLevel`，可在项目设置中修改
- **UI 关联**：风格实验室 `ControlsWrapper` 可补充强度切换开关（需复用已存在的 `CtrlToggle` 组件）

### 6.2 L2 动态扰动

- **位置**：`LLMService` 调用 API 前
- **参数随机化范围表**：

| 参数 | 基准值 | 随机范围 | 随机方式 |
|------|--------|----------|----------|
| `temperature` | 用户设置值（0-1） | 基准 ± 0.05 | `base + (Math.random() - 0.5) * 0.1` |
| `frequency_penalty` | 0 | 0 ~ 0.3 | `Math.random() * 0.3` |
| `presence_penalty` | 0 | 0 ~ 0.3 | `Math.random() * 0.3` |
| `top_p` | 1.0 | 0.9 ~ 1.0 | `0.9 + Math.random() * 0.1` |

- **约束**：随机化后的值必须 clamp 到 API 允许范围
- **日志**：每次随机化记录 DEBUG 日志：`[ai] L2 perturbation: temperature=0.72, freq_penalty=0.18, pres_penalty=0.05, top_p=0.97`

### 6.3 L3 后处理

- **位置**：流式输出完成后，`LLMService` 返回前
- **策略**：

| 强度 | 启用策略 |
|------|----------|
| light | 不启用 L3 |
| medium | 连接词稀释 + 句式打散 + 删除万能开头 |
| heavy | medium 全部 + 对话改动需用户确认 |

- **连接词稀释**：识别"然而/总之/不仅如此/此外/另外/同时/与此同时"等连接词，按 50% 概率删除或替换为逗号
- **句式打散**：识别超过 60 字的长句，按逗号/分号切分为短句
- **删除万能开头**：识别"在这个寂静的夜晚/夜深人静时/月光洒下时"等模板化开头，整句删除
- **保留原始文本**：L3 处理前保存 `originalText`，用户可通过 UI 撤销（`SModal` 确认对话框）
- **heavy 对话确认**：涉及对话内容的改动，通过 `SModal`（size=md）弹出对比，用户确认后采用

### 6.4 引擎集成点

| 场景 | L1 | L2 | L3 |
|------|----|----|----|
| 写作编辑器续写 | ✓ | ✓ | ✓ |
| 风格实验室生成 | ✓ | ✓ | ✓ |
| 交互剧场对话 | ✓ | ✓ | ✗（对话不改写） |
| 角色蒸馏 | ✗ | ✓ | ✗ |
| 仿写润色 | ✓ | ✓ | ✓ |

---

## 7. 分阶段开发计划

> 每个阶段只填充逻辑和数据，不修改 UI 视觉层。所有新增代码必须遵守 §4 禁止行为清单。

### 阶段 0：Electron 集成增强

**核心任务**：
1. 在现有 Vite + Vue3 项目基础上集成 Electron 主进程
2. 配置 `electron-main/` 目录结构：`main.ts`（主进程入口）、`preload.ts`（预加载脚本）、`services/`（业务服务）
3. 建立日志系统（`electron-log` 或自实现，遵循 §2.4 日志铁律）
4. 初始化 better-sqlite3 数据库，创建所有表（见 §9.4）
5. 初始化 electron-store，存储加密配置（API Key 等）
6. 完善 preload API：通过 `contextBridge.exposeInMainWorld('silly', {...})` 暴露 IPC 调用接口
7. 配置 CSP 策略，禁止渲染进程直连网络

**依赖的 UI 组件**：无（纯后端基建）

**需实现的 IPC 通道**：
- `app:get-version` → 返回应用版本
- `app:get-user-data-path` → 返回 userData 路径
- `log:write` → 渲染进程写日志到主进程
- `db:query` → 通用数据库查询（仅 SELECT）
- `db:execute` → 通用数据库执行（INSERT/UPDATE/DELETE）

**数据库操作**：
- 创建 `projects` / `volumes` / `chapters` / `characters` / `character_fields` / `character_relations` / `worldbook_entries` / `worldbook_inject_stats` / `style_roles` / `chat_messages` / `generation_results` / `ai_tasks` 表
- 创建索引：`idx_chapters_volume_id` / `idx_characters_project_id` / `idx_worldbook_project_id` 等

**验收标准**：
- `npm run dev` 启动 Electron 窗口，显示已验收的 UI
- 控制台无错误，日志文件生成于 `userData/logs/YYYY-MM-DD.log`
- 数据库文件生成于 `userData/database.db`
- 渲染进程尝试 `fetch('https://example.com')` 被 CSP 阻止

---

### 阶段 1：API 代理与编织引擎

**核心任务**：
1. 实现 `LLMService`（`electron-main/services/LLMService.ts`）：
   - 支持 OpenAI / Anthropic / 自定义 OpenAI-compatible 端点
   - 流式输出（SSE 解析）
   - 错误映射（401/429/500 等 → 用户可读消息）
   - 并发控制（最多 3 个并发请求，队列管理）
   - L2 动态扰动（§6.2）
2. 实现 `ContextWeaver` 纯函数（`electron-main/services/ContextWeaver.ts`）：
   - 遵循 §5.2 拼接顺序
   - 占位符替换（§5.3）
   - 世界书触发匹配（§5.4）
   - Token 预估与截断（§5.5）
   - L1 源头注入（§6.1）
3. 实现去 AI 味 L3 后处理（`electron-main/services/AiPolisher.ts`）：
   - 连接词稀释 / 句式打散 / 删除万能开头
   - 保留原始文本，支持撤销
4. 引入 Pinia，建立 Store 雏形（见 UI 衔接文档 §5）
5. 实现 Worker Threads 封装（`electron-main/workers/`）：
   - `DistillWorker`：角色蒸馏
   - `WeaverWorker`：编织器（可选，若纯函数性能足够可不用 Worker）

**依赖的 UI 组件**：
- `AppStatusBar`：显示 AI 待命/生成中状态（`status-dot.dot-ai-active`）
- `AppStatusBar`：显示进度（`progress` + `progressText`）

**需实现的 IPC 通道**：
- `ai:call` → 主进程调用 LLM，返回流式 chunk
- `ai:call-stream` → 流式版本，通过 `webContents.send('ai:stream-chunk', ...)` 推送
- `ai:cancel` → 取消正在进行的 AI 任务
- `weaver:build` → 构建上下文（调试用，返回 `ContextWeaverOutput`）

**IPC 事件监听**：
- `ai:stream-chunk` → `{ taskId, chunk }`
- `ai:stream-done` → `{ taskId, fullText }`
- `ai:progress` → `{ taskId, progress, remaining? }`
- `ai:error` → `{ taskId, error }`

**验收标准**：
- 单元测试：`ContextWeaver` 纯函数覆盖率 >90%
- 集成测试：从渲染进程调用 `ai:call`，收到流式 chunk
- 日志：每次调用记录 `[ai]` 模块日志，含 L2 随机化参数
- 错误场景：API Key 错误时渲染进程收到可读错误消息

---

### 阶段 2：角色工坊

**核心任务**：
1. 绑定 `CharacterWorkshop.vue` 的数据到 `useCharacterStore`
2. 实现角色库 CRUD（IPC：`character:list` / `character:load` / `character:create` / `character:update-field` / `character:delete`）
3. 实现蒸馏流程：
   - `CharacterToolbar` 的"一键蒸馏"按钮 → 调用 `character:distill`
   - 主进程启动 `DistillWorker`，分段处理源文本（每段 2000 字）
   - 蒸馏 Prompt 见 §9.1
   - 蒸馏结果分段返回，实时更新 `useCharacterStore`
   - 蒸馏异常不影响主创作流程（隔离）
4. 实现角色卡编辑保存：
   - `DetailPanel` 的 `FieldGroup` 编辑 → 防抖 3 秒自动保存
   - `dialogueExample` 字段不自动覆盖，需用户确认
5. 实现世界书自动映射：
   - 蒸馏角色时，自动提取角色相关关键词，创建 `WorldbookEntry`（priority=p1, injectPos=system）
6. 实现 `CharacterCard` 点击选中 → 加载详情
7. 实现 `CharacterCard` hover `CardHoverActions` → 编辑/删除按钮

**依赖的 UI 组件**：
- `CharacterWorkshop.vue` / `CharacterToolbar` / `DistillStrip` / `CharacterGrid` / `CharacterCard` / `DetailPanel` / `FieldGroup` / `RelationshipGraphSection`

**需实现的 IPC 通道**：
- `character:list` / `character:load` / `character:create` / `character:update-field` / `character:delete` / `character:import` / `character:distill`

**数据库操作**：
- `characters` 表 CRUD
- `character_fields` 表 CRUD（6 个字段组）
- `character_relations` 表 CRUD
- `worldbook_entries` 表插入（蒸馏时自动创建）

**验收标准**：
- 点击"一键蒸馏"→ 选择源文本 → 蒸馏进度显示在状态栏 → 角色卡片出现在网格
- 编辑 `FieldGroup` → 3 秒后自动保存 → 状态栏显示"已保存"
- 删除角色 → 确认对话框 → 从网格移除
- 蒸馏过程中可继续操作其他功能（隔离验证）

---

### 阶段 3：世界书房

**核心任务**：
1. 绑定 `WorldbookView.vue` 的数据到 `useWorldbookStore`
2. 实现条目管理 CRUD（IPC：`worldbook:list` / `worldbook:load-entry` / `worldbook:create-entry` / `worldbook:save-entry` / `worldbook:delete-entry`）
3. 实现"从文本提取"功能：
   - `LeftHeader` 旁边的"从文本提取"按钮 → 弹出 `SModal` → 输入文本 → 调用 `worldbook:extract-from-text`
   - 主进程调用 LLM 提取关键词和内容 → 返回 `WorldbookEntry` 草稿
4. 实现编织器集成与注入可视化反馈：
   - 当 `ContextWeaver` 触发某条目时，通过 IPC 事件 `worldbook:triggered` 通知渲染进程
   - 渲染进程更新 `RightTriggeredBadge` 脉冲状态
   - `InjectChart` 显示注入统计
5. 实现 `MetaSelect` 优先级/注入位置/生效范围变更 → 保存
6. 实现 `KeywordChips` 添加/移除关键词
7. 实现 `ContentTextarea` 防抖保存
8. 实现 `RightFooter` 保存/导出按钮

**依赖的 UI 组件**：
- `WorldbookView.vue` / `LeftHeader` / `TreeDivider` / `TreeEntry` / `RightTitleInput` / `RightTriggeredBadge` / `MetaSelect` / `KeywordChips` / `ContentTextarea` / `InjectChart` / `RightFooter`

**需实现的 IPC 通道**：
- `worldbook:list` / `worldbook:load-entry` / `worldbook:create-entry` / `worldbook:save-entry` / `worldbook:delete-entry` / `worldbook:extract-from-text` / `worldbook:export`

**IPC 事件监听**：
- `worldbook:triggered` → `{ entryId, chapterId }`（编织器触发时推送）

**数据库操作**：
- `worldbook_entries` 表 CRUD
- `worldbook_inject_stats` 表更新

**验收标准**：
- 新建条目 → 出现在树中 → 编辑内容 → 自动保存
- "从文本提取"→ 弹窗输入 → 生成草稿 → 用户确认后保存
- 在写作编辑器续写时，触发的世界书条目在右侧面板显示"注入中"脉冲
- 导出世界书为 JSON 文件

---

### 阶段 4：写作与风格实验室

**核心任务**：
1. 绑定 `WriterView.vue` 的数据到 `useChapterStore`
2. 实现章节树 CRUD（IPC：`chapter:list` / `chapter:load` / `chapter:create` / `chapter:save` / `chapter:delete`）
3. 实现编辑器集成：
   - `EditorSurface` 绑定 `contenteditable` 或 `textarea`（复用现有 DOM）
   - 防抖 30 秒自动保存（`chapter:save`）
   - 流式输出期间锁定编辑器（`contentEditable=false`）
   - 光标位置追踪（用于续写插入点）
4. 实现续写流程：
   - `FloatingToolbar` "续写"按钮 → 调用 `ai:continue-write`
   - 主进程：构建 `ContextWeaverInput` → 调用 `ContextWeaver` → 调用 `LLMService`（含 L1/L2/L3）→ 流式返回
   - 渲染进程：接收流式 chunk → 插入到光标位置 → 更新字数
5. 实现仿写/询问角色/世界书插入
6. 绑定 `StyleLabView.vue` 的数据到 `useStyleStore`
7. 实现风格卡 CRUD（IPC：`style:list` / `style:load` / `style:create` / `style:delete` / `style:update-config`）
8. 实现生成流程：
   - `ControlsWrapper` 的"生成"按钮 → 调用 `ai:generate`
   - 生成 3 个分支（`BranchCard`）→ 用户选择"采用"
   - `GenBadge` 脉冲 + 状态栏进度更新
9. 实现历史记录（`HistoryItem`）加载
10. 实现去 AI 味引擎完整集成（L1/L2/L3）

**依赖的 UI 组件**：
- 写作：`WriterView.vue` / `ChapterTree` / `EditorTabs` / `EditorSurface` / `FloatingToolbar` / `ContextPanel`
- 风格：`StyleLabView.vue` / `StyleListWrapper` / `StyleCard` / `ControlsWrapper` / `CtrlSlider` / `CtrlToggle` / `PanelRightEditor` / `EditorPane` / `GenBadge` / `BranchCard` / `HistoryItem`

**需实现的 IPC 通道**：
- 章节：`chapter:list` / `chapter:load` / `chapter:create` / `chapter:save` / `chapter:close` / `chapter:delete`
- 风格：`style:list` / `style:load` / `style:create` / `style:update-config` / `style:delete` / `style:adopt-branch` / `style:adopt-result` / `style:load-history`
- AI：`ai:continue-write` / `ai:rewrite` / `ai:ask-character` / `ai:generate` / `ai:regenerate`

**数据库操作**：
- `chapters` 表 CRUD
- `style_roles` 表 CRUD
- `generation_results` 表插入
- `ai_tasks` 表插入/更新

**验收标准**：
- 章节树点击切换 → 编辑器内容更新 → 字数更新
- 编辑文本 → 30 秒后自动保存 → 状态栏显示"已保存"
- 续写 → 流式输出可见 → 完成后光标定位到末尾
- 风格实验室生成 3 个分支 → 选择采用 → 文本插入到编辑器
- 去 AI 味 L3 处理后，可通过 UI 撤销恢复原文

---

### 阶段 5：交互剧场

**核心任务**：
1. 绑定 `TheaterView.vue` 的数据到 `useTheaterStore`
2. 实现聊天逻辑：
   - `ChatTextarea` 输入 → `SendBtn` 或 Enter → 调用 `ai:chat`
   - 主进程：构建 `ContextWeaverInput`（mode='ask'）→ 调用 `ContextWeaver` → 调用 `LLMService`（含 L1/L2，不含 L3）→ 流式返回
   - 渲染进程：接收流式 chunk → 创建 `MsgBubble` → 滚动到底部
3. 实现询问/推演模式切换：
   - `ModeToggle` 切换 → 更新 `scene.mode`
   - 推演模式：用户输入作为"上帝指令" → `GodDivider` 显示 → AI 生成多角色反应（`ReactionTimeline`）
4. 实现推演内容解析与插入正文：
   - `MsgAction` "插入正文" → 调用 `theater:insert-to-chapter`
   - `InsertAllRow` "一键插入正文" → 批量插入
5. 实现对话保存为示例：
   - `DrawerFooter` "保存对话为角色示例" → 弹出 `SModal` 选择角色 → 调用 `character:save-dialogue-example`
   - 不自动覆盖，需用户确认
6. 实现历史持久化：
   - 对话消息保存到 `chat_messages` 表
   - 切换章节时加载对应对话
7. 实现 `ChatHeader` "清空对话" → 确认对话框 → 清空
8. 实现 `ToolBtn` "@" 提及角色 → 弹出角色选择
9. 实现 `CharChipAdd` 添加角色到在场
10. 实现 `TensionChart` 张力曲线数据更新

**依赖的 UI 组件**：
- `TheaterView.vue` / 所有 53 个子组件（`Drawer*` / `Chat*` / `Msg*` / `God*` / `Timeline*` / `Char*` / `Stat*` / `Tension*`）

**需实现的 IPC 通道**：
- `theater:load-messages` / `theater:clear-messages` / `theater:insert-to-chapter` / `theater:insert-all` / `theater:update-scene` / `theater:save-dialogue` / `theater:add-character`
- AI：`ai:chat`

**数据库操作**：
- `chat_messages` 表 CRUD
- `characters` 表更新（`dialogueExample` 字段）

**验收标准**：
- 输入问题 → 角色回复流式显示 → 消息气泡颜色对应角色
- 切换推演模式 → 输入上帝指令 → `GodDivider` 显示 → 多角色反应时间线
- "插入正文"→ 文本插入到当前章节编辑器
- "保存对话为角色示例"→ 选择角色 → 确认 → 对话保存到角色卡
- 切换章节 → 加载该章节的对话历史

---

### 阶段 6：交互打磨与错误报告

**核心任务**：
1. 实现微交互逻辑：
   - 所有 hover/active 状态的延迟和过渡（已由 CSS 实现，仅需确保数据驱动）
   - `AppTitlebar` 项目选择器 → 弹出项目列表
   - `AppTitlebar` 搜索栏 Ctrl+K → 全局搜索（`search:open`）
   - `AppRail` 设置按钮 → 路由跳转 `/settings`
2. 实现错误报告导出：
   - 新增 IPC `error-report:export` → 收集最近 7 天日志 + 数据库快照（脱敏）→ 打包 ZIP → `dialog.showSaveDialog`
3. 实现日志覆盖检查：
   - 单元测试：所有 IPC 方法至少记录一条 INFO 日志
   - 集成测试：错误场景至少记录一条 ERROR 日志
4. 完善 `SettingsView`（当前为占位）：
   - API 配置（API Key 加密存储 / 模型选择 / 端点配置）
   - 去 AI 味强度切换（light/medium/heavy）
   - 自动保存间隔配置
   - 日志路径显示 + 导出错误报告按钮
5. 实现全局快捷键：
   - Ctrl+K：全局搜索
   - Ctrl+S：手动保存
   - Ctrl+Enter：续写（写作编辑器）
   - Ctrl+D：一键蒸馏（角色工坊）

**依赖的 UI 组件**：
- `AppTitlebar` / `AppRail` / `SettingsView.vue`（需填充内容，但不得修改现有标题/副标题结构）

**需实现的 IPC 通道**：
- `search:open` / `search:query`
- `error-report:export`
- `settings:get` / `settings:set`
- `shortcut:register` / `shortcut:unregister`

**验收标准**：
- Ctrl+K 打开全局搜索 → 输入关键词 → 显示搜索结果
- 错误报告导出 → 选择路径 → ZIP 文件生成 → 包含日志和数据库快照
- 设置页可修改 API Key / 去 AI 味强度 → 保存后生效
- 所有 IPC 方法调用时日志文件有记录

---

### 阶段 7：打包与交付

**核心任务**：
1. 配置 `electron-builder`：
   - 目标平台：Windows（nsis）/ macOS（dmg）/ Linux（AppImage）
   - 应用图标：`build/icon.png`（1024×1024）+ `.ico`（Windows）
   - 签名：可选（需用户提供证书）
2. 端到端测试：
   - 完整创作流程（见 §8）
   - 多项目管理
   - 数据库迁移测试
3. 文档编写：
   - 用户手册（`docs/user-guide.md`）
   - 开发文档（`docs/development.md`）
   - API 参考（`docs/api-reference.md`）
4. 性能优化：
   - 启动时间 <3 秒
   - 流式输出延迟 <500ms
   - 数据库查询 <100ms
5. 体积控制：
   - 安装包 <200MB
   - 运行时内存 <500MB

**验收标准**：
- Windows/macOS/Linux 三平台安装包生成成功
- 端到端测试全部通过
- 用户手册完整，覆盖所有功能
- 安装包体积 <200MB

---

## 8. 验收核心闭环

### 8.1 必现的完整创作流程

```
1. 新建项目 → 进入 /writer
2. 切换到 /characters → 点击"一键蒸馏" → 选择第一章文本 → 蒸馏出 3-5 个角色
3. 切换到 /worldbook → 查看自动生成的世界书条目 → 编辑关键词和内容
4. 返回 /writer → 点击 FloatingToolbar "续写" → AI 流式输出（含去 AI 味）
5. 切换到 /theater → 选择"询问模式" → 提问 → 角色回复
6. 切换到"推演模式" → 输入上帝指令 → 多角色反应时间线
7. 点击"一键插入正文" → 推演内容插入到当前章节
8. 返回 /writer → 查看插入的内容 → 编辑保存
```

**验证点**：
- 每一步都有日志记录
- 世界书条目在续写时触发（`RightTriggeredBadge` 脉冲）
- 去 AI 味 L3 处理可撤销
- 推演内容正确插入正文
- 状态栏字数实时更新

### 8.2 日志追踪验证

- 运行完整创作流程后，检查 `userData/logs/YYYY-MM-DD.log`
- 必须包含以下模块的日志：
  - `[main]`：应用启动/关闭
  - `[weaver]`：每次 `ContextWeaver` 调用，含 token 预估
  - `[ai]`：每次 LLM 调用，含 L2 随机化参数
  - `[distill]`：蒸馏过程
  - `[db]`：数据库迁移和异常
  - `[theater]`：剧场消息发送和插入
- 日志格式必须符合 §2.4 规范

### 8.3 错误报告导出验证

- 模拟错误场景（API Key 错误 / 网络断开 / 数据库锁定）
- 触发错误报告导出
- 验证 ZIP 文件包含：
  - 最近 7 天日志文件
  - 数据库快照（脱敏，API Key 字段为 `***`）
  - 系统信息（OS / Electron 版本 / 应用版本）

---

## 9. 附录

### 9.1 蒸馏 Prompt 模板

```
SYSTEM:
你是一位专业的小说角色分析师。请从以下小说文本中蒸馏出角色信息，返回 JSON 格式。

要求：
1. 识别文本中的所有主要角色（出场超过 1 次）
2. 为每个角色生成以下字段：
   - name: 角色名
   - role: 'protagonist' | 'supporting' | 'antagonist'（根据戏份和立场判断）
   - keywords: 3-5 个关键词（性格/职业/特征）
   - coreSetting: 核心人设（100-200 字）
   - narrativeStyle: 叙事风格备注（50-100 字）
   - appearance: 外貌特征（50-100 字）
   - background: 背景故事（100-200 字）
   - secret: 隐藏秘密（50-100 字，若文本中无明确秘密则留空）
3. 对话示例：从文本中提取 2-3 条该角色的典型对话

返回格式：
{
  "characters": [
    {
      "name": "...",
      "role": "...",
      "keywords": ["...", "..."],
      "coreSetting": "...",
      "narrativeStyle": "...",
      "appearance": "...",
      "background": "...",
      "secret": "...",
      "dialogues": [
        { "speaker": "...", "text": "..." }
      ]
    }
  ]
}

USER:
【待蒸馏文本】
{{text}}

【当前已存在角色】
{{existingCharacters}}

请蒸馏出新的角色，避免与已存在角色重复。若文本中无新角色，返回空数组。
```

### 9.2 去 AI 味 L2 参数随机化范围表

| 参数 | 基准值 | 随机范围 | 随机公式 | Clamp 范围 |
|------|--------|----------|----------|------------|
| `temperature` | 用户设置（0-1） | 基准 ± 0.05 | `base + (Math.random() - 0.5) * 0.1` | [0, 1] |
| `frequency_penalty` | 0 | 0 ~ 0.3 | `Math.random() * 0.3` | [0, 2] |
| `presence_penalty` | 0 | 0 ~ 0.3 | `Math.random() * 0.3` | [0, 2] |
| `top_p` | 1.0 | 0.9 ~ 1.0 | `0.9 + Math.random() * 0.1` | [0, 1] |

**约束**：
- 每次调用 `LLMService.call()` 时随机化
- 随机化后的值必须 clamp 到 API 允许范围
- 记录 DEBUG 日志：`[ai] L2 perturbation: temperature=0.72, freq_penalty=0.18, pres_penalty=0.05, top_p=0.97`

### 9.3 关键 IPC 频道速查表

#### 应用基础

| 频道名 | 方向 | 参数类型 | 返回值 |
|--------|------|----------|--------|
| `app:get-version` | renderer → main | — | `string` |
| `app:get-user-data-path` | renderer → main | — | `string` |
| `log:write` | renderer → main | `{ level, module, message }` | — |
| `db:query` | renderer → main | `{ sql, params }` | `rows[]` |
| `db:execute` | renderer → main | `{ sql, params }` | `{ changes }` |

#### 项目管理

| 频道名 | 方向 | 参数类型 | 返回值 |
|--------|------|----------|--------|
| `project:list` | renderer → main | — | `Project[]` |
| `project:switch` | renderer → main | `{ id }` | `Project` |
| `project:create` | renderer → main | `{ name, path }` | `Project` |
| `project:open` | renderer → main | `{ path }` | `Project` |

#### 章节管理

| 频道名 | 方向 | 参数类型 | 返回值 |
|--------|------|----------|--------|
| `chapter:list` | renderer → main | `{ projectId }` | `Volume[]` |
| `chapter:load` | renderer → main | `{ chapterId }` | `{ content, wordCount }` |
| `chapter:create` | renderer → main | `{ projectId, volumeId, title }` | `Chapter` |
| `chapter:save` | renderer → main | `{ chapterId, content }` | `{ success, wordCount }` |
| `chapter:close` | renderer → main | `{ chapterId, force }` | `{ success }` |
| `chapter:delete` | renderer → main | `{ chapterId }` | `{ success }` |

#### 角色管理

| 频道名 | 方向 | 参数类型 | 返回值 |
|--------|------|----------|--------|
| `character:list` | renderer → main | `{ projectId }` | `CharacterCard[]` |
| `character:load` | renderer → main | `{ characterId }` | `CharacterCard` |
| `character:create` | renderer → main | `{ projectId, name }` | `CharacterCard` |
| `character:update-field` | renderer → main | `{ characterId, fieldKey, value }` | `{ success }` |
| `character:delete` | renderer → main | `{ characterId }` | `{ success }` |
| `character:import` | renderer → main | `{ filePath }` | `CharacterCard` |
| `character:distill` | renderer → main | `{ projectId, text? }` | `CharacterCard[]`（流式） |
| `character:save-dialogue-example` | renderer → main | `{ characterId, dialogues }` | `{ success }` |

#### 世界书管理

| 频道名 | 方向 | 参数类型 | 返回值 |
|--------|------|----------|--------|
| `worldbook:list` | renderer → main | `{ projectId }` | `WorldbookEntry[]` |
| `worldbook:load-entry` | renderer → main | `{ entryId }` | `WorldbookEntry` |
| `worldbook:create-entry` | renderer → main | `{ projectId, title }` | `WorldbookEntry` |
| `worldbook:save-entry` | renderer → main | `{ entryId, data }` | `{ success }` |
| `worldbook:delete-entry` | renderer → main | `{ entryId }` | `{ success }` |
| `worldbook:extract-from-text` | renderer → main | `{ text }` | `{ keywords, content }` |
| `worldbook:export` | renderer → main | `{ projectId, format }` | `{ filePath }` |
| `worldbook:triggered` | main → renderer | `{ entryId, chapterId }` | — |

#### 风格管理

| 频道名 | 方向 | 参数类型 | 返回值 |
|--------|------|----------|--------|
| `style:list` | renderer → main | `{ projectId }` | `StyleRole[]` |
| `style:load` | renderer → main | `{ styleId }` | `StyleRole` |
| `style:create` | renderer → main | `{ projectId, name }` | `StyleRole` |
| `style:update-config` | renderer → main | `{ styleId, config }` | `{ success }` |
| `style:delete` | renderer → main | `{ styleId }` | `{ success }` |
| `style:adopt-branch` | renderer → main | `{ branchId }` | `{ success }` |
| `style:adopt-result` | renderer → main | `{ result }` | `{ success }` |
| `style:load-history` | renderer → main | `{ historyId }` | `{ input, output }` |

#### AI 调用

| 频道名 | 方向 | 参数类型 | 返回值 |
|--------|------|----------|--------|
| `ai:call` | renderer → main | `{ type, input }` | `AiTask` |
| `ai:cancel` | renderer → main | `{ taskId }` | `{ success }` |
| `ai:stream-chunk` | main → renderer | `{ taskId, chunk }` | — |
| `ai:stream-done` | main → renderer | `{ taskId, fullText }` | — |
| `ai:progress` | main → renderer | `{ taskId, progress, remaining? }` | — |
| `ai:error` | main → renderer | `{ taskId, error }` | — |

#### 交互剧场

| 频道名 | 方向 | 参数类型 | 返回值 |
|--------|------|----------|--------|
| `theater:load-messages` | renderer → main | `{ chapterId }` | `ChatMessage[]` |
| `theater:clear-messages` | renderer → main | `{ chapterId }` | `{ success }` |
| `theater:insert-to-chapter` | renderer → main | `{ messageId, chapterId }` | `{ success }` |
| `theater:insert-all` | renderer → main | `{ messageIds, chapterId }` | `{ success }` |
| `theater:update-scene` | renderer → main | `{ chapterId, scene }` | `{ success }` |
| `theater:save-dialogue` | renderer → main | `{ messages, characterId }` | `{ success }` |
| `theater:add-character` | renderer → main | `{ chapterId, characterId }` | `{ success }` |

#### 窗口控制

| 频道名 | 方向 | 参数类型 | 返回值 |
|--------|------|----------|--------|
| `window:minimize` | renderer → main | — | — |
| `window:maximize` | renderer → main | — | — |
| `window:close` | renderer → main | — | — |

#### 搜索与设置

| 频道名 | 方向 | 参数类型 | 返回值 |
|--------|------|----------|--------|
| `search:open` | renderer → main | — | — |
| `search:query` | renderer → main | `{ query, scope }` | `SearchResult[]` |
| `settings:get` | renderer → main | `{ key }` | `any` |
| `settings:set` | renderer → main | `{ key, value }` | `{ success }` |
| `error-report:export` | renderer → main | — | `{ filePath }` |

### 9.4 数据库表结构完整 SQL

```sql
-- ============================================================
-- SillyNovel 数据库表结构
-- ============================================================

-- 项目表
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  word_count INTEGER DEFAULT 0,
  target_word_count INTEGER DEFAULT 200000,
  current_chapter_id TEXT,
  current_volume_id TEXT,
  settings TEXT,  -- JSON: ProjectSettings
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER
);

-- 卷表
CREATE TABLE IF NOT EXISTS volumes (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL,
  "order" INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 章节表
CREATE TABLE IF NOT EXISTS chapters (
  id TEXT PRIMARY KEY,
  volume_id TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT DEFAULT '',
  word_count INTEGER DEFAULT 0,
  "order" INTEGER NOT NULL,
  tags TEXT,  -- JSON: string[]
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  FOREIGN KEY (volume_id) REFERENCES volumes(id) ON DELETE CASCADE
);

-- 角色表
CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  avatar_text TEXT DEFAULT '',
  role TEXT NOT NULL CHECK(role IN ('protagonist', 'supporting', 'antagonist')),
  keywords TEXT,  -- JSON: string[]
  tags TEXT,  -- JSON: TagKind[]
  source_text TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 角色字段组表
CREATE TABLE IF NOT EXISTS character_fields (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL,
  field_key TEXT NOT NULL CHECK(field_key IN ('coreSetting', 'dialogueExample', 'narrativeStyle', 'appearance', 'background', 'secret')),
  label TEXT NOT NULL,
  preview TEXT,
  content TEXT DEFAULT '',
  type TEXT NOT NULL CHECK(type IN ('text', 'dialogue')),
  dialogues TEXT,  -- JSON: Dialogue[]
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  UNIQUE(character_id, field_key)
);

-- 角色关系表
CREATE TABLE IF NOT EXISTS character_relations (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_name TEXT NOT NULL,
  label TEXT NOT NULL,
  target_role TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  FOREIGN KEY (target_id) REFERENCES characters(id) ON DELETE CASCADE
);

-- 世界书条目表
CREATE TABLE IF NOT EXISTS worldbook_entries (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL,
  priority TEXT NOT NULL CHECK(priority IN ('p0', 'p1', 'p2')),
  inject_pos TEXT NOT NULL CHECK(inject_pos IN ('system', 'author_note')),
  scope TEXT NOT NULL CHECK(scope IN ('global', 'chapters')),
  scope_chapters TEXT,  -- JSON: string[]
  keywords TEXT,  -- JSON: string[]
  content TEXT DEFAULT '',
  triggered INTEGER DEFAULT 0,
  group_label TEXT,  -- 分组标签
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 世界书注入统计表
CREATE TABLE IF NOT EXISTS worldbook_inject_stats (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  chapter_title TEXT NOT NULL,
  count INTEGER DEFAULT 0,
  last_injected_at INTEGER NOT NULL,
  FOREIGN KEY (entry_id) REFERENCES worldbook_entries(id) ON DELETE CASCADE,
  UNIQUE(entry_id, chapter_id)
);

-- 风格角色表
CREATE TABLE IF NOT EXISTS style_roles (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  config TEXT,  -- JSON: StyleConfig
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 生成结果表
CREATE TABLE IF NOT EXISTS generation_results (
  id TEXT PRIMARY KEY,
  style_id TEXT NOT NULL,
  input TEXT NOT NULL,
  output TEXT,
  branches TEXT,  -- JSON: GenerationBranch[]
  adopted_branch_index INTEGER DEFAULT -1,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (style_id) REFERENCES style_roles(id) ON DELETE CASCADE
);

-- 对话消息表
CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  chapter_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('system', 'author', 'character', 'god')),
  speaker TEXT,
  speaker_id TEXT,
  text TEXT NOT NULL,
  timestamp INTEGER NOT NULL,
  insertable INTEGER DEFAULT 0,
  inserted INTEGER DEFAULT 0,
  char_class TEXT,
  tokens INTEGER,
  FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
);

-- AI 任务表
CREATE TABLE IF NOT EXISTS ai_tasks (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK(type IN ('continue-write', 'rewrite', 'ask-character', 'chat', 'generate', 'distill')),
  status TEXT NOT NULL CHECK(status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
  progress INTEGER DEFAULT 0,
  progress_text TEXT,
  result TEXT,
  error TEXT,
  started_at INTEGER NOT NULL,
  completed_at INTEGER
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_volumes_project_id ON volumes(project_id);
CREATE INDEX IF NOT EXISTS idx_chapters_volume_id ON chapters(volume_id);
CREATE INDEX IF NOT EXISTS idx_chapters_updated_at ON chapters(updated_at);
CREATE INDEX IF NOT EXISTS idx_characters_project_id ON characters(project_id);
CREATE INDEX IF NOT EXISTS idx_character_fields_character_id ON character_fields(character_id);
CREATE INDEX IF NOT EXISTS idx_worldbook_entries_project_id ON worldbook_entries(project_id);
CREATE INDEX IF NOT EXISTS idx_worldbook_entries_priority ON worldbook_entries(priority);
CREATE INDEX IF NOT EXISTS idx_worldbook_inject_stats_entry_id ON worldbook_inject_stats(entry_id);
CREATE INDEX IF NOT EXISTS idx_style_roles_project_id ON style_roles(project_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_chapter_id ON chat_messages(chapter_id);
CREATE INDEX IF NOT EXISTS idx_ai_tasks_status ON ai_tasks(status);

-- 视图：项目概览
CREATE VIEW IF NOT EXISTS v_project_overview AS
SELECT
  p.id,
  p.name,
  p.path,
  p.word_count,
  p.target_word_count,
  p.created_at,
  p.updated_at,
  (SELECT COUNT(*) FROM characters WHERE project_id = p.id AND is_deleted = 0) AS character_count,
  (SELECT COUNT(*) FROM worldbook_entries WHERE project_id = p.id AND is_deleted = 0) AS worldbook_count,
  (SELECT COUNT(*) FROM style_roles WHERE project_id = p.id AND is_deleted = 0) AS style_count
FROM projects p
WHERE p.is_deleted = 0;
```

---

## 10. 文档维护

- **版本**：1.0（最终版）
- **生成日期**：2026-07-06
- **UI 现状基线**：UI 完成总结与后端衔接文档 v1.0
- **维护原则**：本文档为后端开发的唯一权威依据，任何技术决策不得与之冲突。若需修订，必须经用户确认。
- **冲突解决**：当本文档与 UI 衔接文档冲突时，以本文档为准；当本文档与 UI 设计规范冲突时，以 UI 设计规范为准（UI 不可变）。

---

**结束**
