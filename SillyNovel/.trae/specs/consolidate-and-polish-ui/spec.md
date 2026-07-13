# SillyNovel UI 整合与打磨 Spec

## Why

用户在日常创作流程中发现当前 UI 存在多处体验断层：顶部菜单栏功能与左下角设置入口重复且过于单调；章节标签页和章节导航仅作展示、缺乏真实的文档切换与定位能力；底部状态栏信息密度不足；浮动工具栏遮挡编辑区；角色工坊详情面板的"编辑"按钮无效且收起动画生硬；默认模型仍为旧版本。本 Spec 将这些散点问题整合为一次以"功能可用、交互自然、信息可见"为目标的 UI 优化。

## What Changes

### 设置中心增强
- 移除顶部菜单栏（File / Edit / View / Window / Help），将相关能力迁移至左下角齿轮设置入口。
- 设置页新增"文档资源库目录"配置项，作为所有小说项目的默认存储根目录。
- 设置页"日志输出目录"支持浏览与修改，并通过 IPC 持久化到主进程配置。
- 设置页保留并完善 API 配置、人性化强度、自动保存间隔、LLM 服务提供商、回收站等现有功能。

### 章节标签页可切换
- 标签页改为可真正切换的文档标签：点击不同标签时，编辑器加载对应章节（chapter）内容。
- 标签宽度根据内容自适应，避免当前过于窄小的视觉表现。
- 关闭标签时不丢失章节数据，仅关闭编辑视图。

### 章节导航 WPS 式超链接与层级
- 章节树支持"卷 → 章 → 节"三级层级，大章节下可挂附属小章节。
- 点击章节名称时，编辑器滚动定位到对应 Markdown 标题位置（类似 WPS 页面超链接）。
- 支持在任意层级右键新建子章节，不再局限于最后一行的 + 按钮。
- 保持现有折叠/展开交互。

### 底部状态栏信息增强
- 状态栏新增"当前模型"显示（如 deepseek-v4-flash）。
- 新增"提供商"（OpenAI 兼容 / Anthropic）。
- 新增"目标字数 / 当前字数 / 完成百分比"。
- 保留并优化保存状态、AI 生成状态、编码、Markdown 标记。

### 浮动工具栏集成
- 将当前悬浮于编辑区上方的"续写 / 仿写 / 询问角色 / 世界书"工具栏，迁移到编辑器顶部或上下文面板侧边的固定工具区。
- 新的工具入口不影响编辑区写作，且支持一键触达。
- 保留原有快捷键（Ctrl+Enter 续写）和右键菜单能力。

### 角色工坊修复
- 修复详情面板"编辑"按钮无效的问题：点击后应使角色名称或字段组进入可编辑状态。
- 优化详情面板与角色网格之间的小箭头（折叠/展开）动画，使用 0.25s ease 的 width/transform 过渡，避免生硬跳变。

### 默认模型升级
- 将默认模型名称从 `deepseek-chat` 更新为 `deepseek-v4-flash`。
- 更新范围覆盖：前端默认 placeholder、ConfigStore 默认值、main.ts 中多处 fallback 默认值、settings store 默认值。

## Impact

- 受影响的页面/组件：
  - `src/components/AppTitlebar.vue` — 移除顶部菜单栏相关 DOM 与样式。
  - `src/components/AppRail.vue` — 确认设置入口。
  - `src/views/SettingsView.vue` — 新增文档资源库目录、日志输出目录等配置项。
  - `src/views/writer/EditorTabs.vue` — 标签页绑定真实章节切换。
  - `src/views/writer/ChapterTree.vue` — 三级层级、点击跳转、右键新建子章节。
  - `src/views/writer/FloatingToolbar.vue` — 迁移或调整位置。
  - `src/components/AppStatusBar.vue` + `src/App.vue` — 状态栏模型信息。
  - `src/views/characters/DetailPanel.vue` + `CharacterWorkshop.vue` — 编辑按钮修复、收起动画。
  - `electron-main/services/ConfigStore.ts` — 默认模型。
  - `electron-main/main.ts` — fallback 默认模型。
  - `src/stores/settings.ts` — 默认模型与新增配置项。

## ADDED Requirements

### Requirement: 设置中心包含文档资源库目录与日志输出目录
系统 SHALL 在设置页提供"文档资源库目录"与"日志输出目录"两个配置项，用户可点击"浏览"按钮通过主进程文件对话框选择目录，选择结果持久化到 electron-store。

#### Scenario: 设置文档资源库目录
- **WHEN** 用户在设置页点击"文档资源库目录"的浏览按钮
- **THEN** 调用主进程 `dialog:open` 弹出目录选择对话框
- **AND** 选择后路径显示在输入框并可通过"保存设置"持久化

#### Scenario: 设置日志输出目录
- **WHEN** 用户在设置页点击"日志输出目录"的浏览按钮
- **THEN** 调用主进程 `dialog:open` 弹出目录选择对话框
- **AND** 选择后日志目录即时生效并持久化

### Requirement: 章节标签页切换真实章节
系统 SHALL 使写作编辑器的标签页与真实章节绑定，点击标签切换时编辑器内容同步更新，关闭标签仅关闭视图而不删除章节。

#### Scenario: 点击标签切换章节
- **WHEN** 用户点击标签栏中的"第一章.md"
- **THEN** 编辑器加载并显示"第一章"的 Markdown 内容

#### Scenario: 关闭标签
- **WHEN** 用户点击标签关闭按钮
- **THEN** 该标签关闭，对应章节数据仍保留在数据库与章节树中

### Requirement: 章节导航支持三级层级与点击跳转
系统 SHALL 在章节树中展示"卷 → 章 → 节"三级结构，点击任意章节名称时，编辑器滚动到对应 Markdown 标题处。

#### Scenario: 三级层级展示
- **WHEN** 用户在编辑器中输入 `# 第一卷`、`## 第一章`、`### 第一节`
- **THEN** 章节树按层级缩进显示上述结构

#### Scenario: 点击章节跳转
- **WHEN** 用户在章节树中点击"第一节"
- **THEN** 编辑器滚动到 `### 第一节` 所在位置并将光标置于此处

### Requirement: 底部状态栏显示模型与进度信息
系统 SHALL 在底部状态栏显示当前使用的 LLM 模型、提供商、字数进度等信息。

#### Scenario: 模型信息展示
- **WHEN** 用户位于写作编辑器
- **THEN** 状态栏显示"deepseek-v4-flash"与"OpenAI 兼容"或"Anthropic"

#### Scenario: 字数进度展示
- **WHEN** 用户位于写作编辑器
- **THEN** 状态栏显示"当前字数 / 目标字数"与进度条

### Requirement: 浮动工具栏迁移到固定工具区
系统 SHALL 将续写/仿写/询问角色/世界书功能迁移到编辑器顶部固定工具区或上下文面板侧边，不再以悬浮窗形式遮挡编辑区。

#### Scenario: 点击续写
- **WHEN** 用户点击固定工具区的"续写"按钮
- **THEN** 在光标位置触发 AI 续写，编辑区不被悬浮窗遮挡

#### Scenario: 点击世界书
- **WHEN** 用户点击固定工具区的"世界书"按钮
- **THEN** 打开世界书快速插入面板，无需跳转页面即可插入条目

### Requirement: 角色工坊编辑按钮可用
系统 SHALL 修复角色详情面板的"编辑"按钮，使其能够将角色卡切换到可编辑状态。

#### Scenario: 点击编辑
- **WHEN** 用户点击角色详情面板的"编辑"按钮
- **THEN** 角色名称与字段组进入可编辑状态，保存后更新数据库

### Requirement: 角色工坊详情面板收起动画平滑
系统 SHALL 优化角色网格与详情面板之间的小箭头折叠/展开动画，过渡时长 0.25s ease，避免生硬跳变。

#### Scenario: 折叠详情面板
- **WHEN** 用户点击折叠箭头
- **THEN** 详情面板宽度平滑过渡到 0px，动画时长 0.25s

## MODIFIED Requirements

### Requirement: 顶部菜单栏移除
**原**: AppTitlebar 各 variant 中展示"文件 / 编辑 / 视图 / 帮助"等顶部菜单或功能按钮。
**改**: 移除顶部菜单栏中与设置重复的功能，统一收敛到左下角齿轮设置入口。仅保留项目选择器、搜索、前进/后退、窗口控制等必要控件。

### Requirement: 默认模型升级
**原**: 默认模型为 `deepseek-chat`。
**改**: 默认模型为 `deepseek-v4-flash`，覆盖 ConfigStore、settings store、main.ts fallback、前端 placeholder。
