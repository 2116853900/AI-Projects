# 上帝搜索 - 本地文件搜索与多任务分栏管理中心 Spec

## Why
传统文件搜索工具（Windows 自带搜索、Everything 等）仅提供单一结果列表，缺乏高效的文件管理能力。现代创作者和开发者需要在搜索结果中直接进行多层级文件管理操作。本项目专为高性能硬件（R9 9955HX + 32GB + RTX 5070Ti + NVMe SSD）深度优化，打造极致流畅的"搜索即管理"体验。

## What Changes
- 新建完整的 Electron + React + TypeScript 桌面应用项目
- 集成 Everything SDK 实现毫秒级文件名搜索
- 使用 Rust (tantivy + napi-rs) 构建原生文档内容搜索引擎
- 实现夸克网盘式多栏分栏文件管理布局
- 实现亚克力/Fluent Design 风格 UI 界面
- 注册 Windows 系统集成（右键菜单、全局快捷键、系统托盘）
- 打包为 .exe 安装程序（NSIS）

## Impact
- Affected specs: 无（全新项目）
- Affected code: 无（全新项目），项目根目录下新建全部源码

---

## ADDED Requirements

### Requirement: 项目基础设施与构建系统
系统 SHALL 提供完整的 Electron + React + TypeScript 项目骨架，包含开发环境、构建脚本和打包配置。

#### Scenario: 开发者启动开发环境
- **WHEN** 开发者执行 `npm run dev`
- **THEN** Electron 窗口启动，React 开发服务器运行，支持 HMR 热更新

#### Scenario: 构建生产安装包
- **WHEN** 开发者执行 `npm run build:win`
- **THEN** 生成 GodSearch-Setup-x.x.x.exe 安装程序（NSIS 格式）

### Requirement: 文件名/文件夹名极速搜索
系统 SHALL 通过 Everything SDK 提供文件名/文件夹名的实时搜索，结果在 100ms 内呈现。

#### Scenario: 基础文件名搜索
- **WHEN** 用户在搜索框中输入关键词
- **THEN** 系统通过 Everything IPC 查询，结果在虚拟滚动列表中实时展示

#### Scenario: 文件类型筛选
- **WHEN** 用户点击类型胶囊按钮（视频/文档/文件夹/应用程序/压缩包/自定义）
- **THEN** 搜索结果仅显示对应扩展名的文件

#### Scenario: Everything 服务不可用时降级
- **WHEN** Everything SDK 连接失败
- **THEN** 系统自动切换至 NTFS USN Journal 扫描模式，并通知用户

### Requirement: 文档内容搜索
系统 SHALL 通过 Rust 原生模块（tantivy）提供文档内容全文搜索，支持常用办公文档格式。

#### Scenario: 内容搜索
- **WHEN** 用户切换到"内容"搜索模式并输入关键词
- **THEN** 系统返回包含关键词的文档列表，命中片段高亮显示

#### Scenario: 文档索引管理
- **WHEN** 用户在设置中添加/移除索引目录
- **THEN** 索引器自动重建对应目录的内容索引

### Requirement: 多栏分栏式文件管理
系统 SHALL 提供可动态调整的多栏布局，每栏包含独立标签页，支持文件浏览与管理。

#### Scenario: 默认三栏布局
- **WHEN** 应用启动
- **THEN** 显示左侧快速访问栏、中间文件列表栏、右侧预览/子目录栏

#### Scenario: 文件夹单击展开
- **WHEN** 用户单击某个文件夹
- **THEN** 在右侧新分栏中展示该文件夹内容，形成面包屑式横向目录链

#### Scenario: 分栏宽度调整
- **WHEN** 用户拖拽分栏之间的分隔线
- **THEN** 分栏宽度实时调整，调整后的宽度持久化存储

### Requirement: 多标签页管理
系统 SHALL 在每个分栏顶部提供独立的标签页栏，支持多标签页并行浏览。

#### Scenario: 新建标签页
- **WHEN** 用户点击新建标签页按钮
- **THEN** 在当前分栏创建新标签页，显示"此电脑"内容

#### Scenario: 标签页拖拽排序与跨栏移动
- **WHEN** 用户拖拽标签页到其他分栏
- **THEN** 标签页移动到目标分栏，源分栏关闭该标签页

### Requirement: 跨窗口/跨分栏拖拽
系统 SHALL 支持文件在分栏之间、与外部资源管理器之间的拖拽操作。

#### Scenario: 分栏间拖拽文件
- **WHEN** 用户选中文件并拖拽到另一分栏的文件夹节点
- **THEN** 弹出菜单选择"移动到此处"、"复制到此处"或"创建快捷方式"

#### Scenario: 从外部拖入文件
- **WHEN** 用户从 Windows 资源管理器拖拽文件到应用内的文件夹节点
- **THEN** 文件被复制到目标文件夹

### Requirement: 视图模式切换
系统 SHALL 支持宫格视图和列表视图两种文件展示模式，按标签页独立记忆。

#### Scenario: 宫格视图
- **WHEN** 用户选择宫格视图
- **THEN** 文件以大缩略图/类型图标 + 文件名形式展示

#### Scenario: 快速预览
- **WHEN** 用户选中文件并按空格键
- **THEN** 弹出预览窗格，显示图片/视频/文档内容预览

### Requirement: Fluent Design UI 界面
系统 SHALL 实现 Windows 11 Fluent Design 风格的亚克力/毛玻璃界面，支持明暗主题。

#### Scenario: 主题跟随系统
- **WHEN** 系统主题切换（明/暗）
- **THEN** 应用界面自动切换对应主题

#### Scenario: 亚克力背景效果
- **WHEN** 应用窗口显示
- **THEN** 主背景呈现半透明模糊的亚克力材质效果

### Requirement: 系统集成
系统 SHALL 注册 Windows 右键菜单、全局快捷键和系统托盘图标。

#### Scenario: 全局快捷键唤起
- **WHEN** 用户按下 Ctrl+Shift+F
- **THEN** 应用主窗口显示并聚焦到前台

#### Scenario: 系统托盘常驻
- **WHEN** 应用最小化或关闭窗口
- **THEN** 应用图标驻留在系统托盘，后台继续索引任务

### Requirement: 设置与偏好
系统 SHALL 提供完整的设置界面，管理索引、外观、快捷键和硬件配置。

#### Scenario: 调整索引目录
- **WHEN** 用户在设置中添加或移除索引目录
- **THEN** 索引器立即开始增量索引变更

#### Scenario: 硬件性能配置
- **WHEN** 用户查看高级硬件设置
- **THEN** 显示线程分配、GPU 加速开关、内存上限配置选项，默认全部最优

### Requirement: 右键上下文菜单
系统 SHALL 提供还原 Windows 11 原生风格的文件右键菜单，并添加应用特有功能。

#### Scenario: 右键菜单操作
- **WHEN** 用户右键点击文件/文件夹
- **THEN** 显示包含"打开"、"在新分栏中打开"、"复制路径"、"添加到收藏夹"等选项的菜单

### Requirement: 性能与硬件优化
系统 SHALL 针对 R9 9955HX + RTX 5070Ti + 32GB RAM + NVMe SSD 硬件进行专项优化。

#### Scenario: CPU 亲和性绑定
- **WHEN** 索引器启动
- **THEN** 索引 worker 线程绑定到独立 CPU 核心组，避免与 UI 线程竞争

#### Scenario: GPU 加速缩略图
- **WHEN** 系统生成文件缩略图
- **THEN** 使用 GPU 硬件解码（视频）或 GPU 纹理直接渲染（图片），避免 CPU 回读
