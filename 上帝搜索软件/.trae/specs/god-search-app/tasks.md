# Tasks

## Phase 1: 项目初始化与基础设施

- [x] **Task 1: 初始化 Electron + React + TypeScript 项目骨架**
  - [x] 使用 electron-vite 或手动搭建项目结构
  - [x] 配置 TypeScript（主进程 + 渲染进程）
  - [x] 安装核心依赖：electron 28+, react 18, react-dom, zustand, @tanstack/react-virtual
  - [x] 配置 package.json scripts（dev, build, build:win, lint, typecheck）
  - [x] 配置 electron-builder（NSIS 安装程序，含应用图标）
  - [x] 验证：`npm run dev` 可启动空白 Electron 窗口

- [x] **Task 2: 搭建 Electron 主进程架构**
  - [x] 创建主进程入口 `src/main/index.ts`
  - [x] 实现窗口管理（BrowserWindow，无边框/亚克力效果配置）
  - [x] 实现 IPC 通信框架（主进程 ↔ 渲染进程）
  - [x] 实现 preload 脚本，通过 contextBridge 暴露安全 API
  - [x] 配置安全策略（CSP、nodeIntegration: false、contextIsolation: true）
  - [x] 实现应用生命周期管理（ready、window-all-closed、activate）
  - [x] 验证：窗口正常创建，IPC 通信可用

- [x] **Task 3: 搭建渲染进程基础架构**
  - [x] 创建 `src/renderer/` 目录结构
  - [x] 实现 React 入口（App.tsx, main.tsx）
  - [x] 配置 React Router（搜索页、设置页）
  - [x] 实现全局 Zustand store 骨架（appStore, searchStore, fileStore, layoutStore, settingsStore）
  - [x] 创建全局样式系统（CSS Variables 主题变量、reset 样式）
  - [x] 验证：React 应用正常渲染，路由跳转正常

## Phase 2: 文件名搜索引擎

- [x] **Task 4: 集成 Everything SDK**
  - [x] 下载 Everything SDK（64 位 DLL）
  - [x] 在主进程实现 Everything 客户端模块（`src/main/everything/`）
  - [x] 封装 Everything IPC 查询接口（search, getResult, setSort, setMaxResults）
  - [x] 实现 Everything 服务检测与自动启动
  - [x] 实现降级方案：Everything 不可用时切换 NTFS USN Journal 扫描
  - [x] 通过 IPC 向渲染进程暴露搜索 API
  - [x] 验证：主进程可查询 Everything 并返回文件列表

- [x] **Task 5: 实现文件系统操作 IPC 模块**
  - [x] 创建 `src/main/file-system/` 模块
  - [x] 实现文件浏览 IPC（listDirectory, getDrives, getFileInfo, getFileIcon）
  - [x] 实现文件操作 IPC（copy, move, delete, rename, createFolder）
  - [x] 实现文件打开 IPC（openFile, openInExplorer, showProperties）
  - [x] 实现缩略图生成 IPC（基于系统 Shell API）
  - [x] 验证：渲染进程可通过 IPC 完成文件浏览与操作

## Phase 3: UI 框架与设计系统

- [x] **Task 6: 实现 Fluent Design 亚克力效果与主题系统**
  - [x] 实现 Windows 11 亚克力背景（通过主进程调用 SetWindowCompositionAttribute）
  - [x] 实现 Mica/云母材料效果（需 Windows 11 22H2+ API）
  - [x] 创建 CSS 变量主题系统（明/暗双主题）
  - [x] 实现主题自动切换（监听系统 prefers-color-scheme）
  - [x] 创建半透明组件样式（rgba + backdrop-filter: blur）
  - [x] 实现圆角窗口（12px corner radius）
  - [x] 验证：窗口呈现亚克力模糊效果，主题切换正常

- [x] **Task 7: 实现自研 UI 组件库**
  - [x] 实现 Button 组件（多种变体，悬停微放弹动效果）
  - [x] 实现 Input 组件（搜索框胶囊型，带光晕扫描线动画）
  - [x] 实现 Toggle/Switch 组件（模式切换开关）
  - [x] 实现 ContextMenu 组件（右键菜单，Windows 11 风格）
  - [x] 实现 Tooltip 组件
  - [x] 实现 Modal/Dialog 组件
  - [x] 实现 Slider 组件（文件大小筛选）
  - [x] 实现 Select/Dropdown 组件
  - [x] 实现 ProgressBar 组件（索引进度）
  - [x] 验证：组件库可独立使用，动效流畅

- [x] **Task 8: 实现动画系统**
  - [x] 创建动画工具函数（ease-out cubic-bezier, spring physics）
  - [x] 实现列表项错落淡入动画（staggered fade-in）
  - [x] 实现标签页切换动画（滑动/覆盖）
  - [x] 实现拖拽目标蓝色发光扩散圈动画
  - [x] 实现搜索框极光光晕扫描线动画
  - [x] 所有动画使用 will-change + transform 确保 GPU 合成
  - [x] 验证：动画帧率稳定 120fps+

## Phase 4: 核心 UI 布局

- [x] **Task 9: 实现主窗口布局骨架**
  - [x] 实现顶部工具栏（48px，Logo + 搜索模式切换 + 搜索框 + 窗口按钮）
  - [x] 实现底部状态栏（25px，结果数量、索引状态、系统占用指示器）
  - [x] 实现侧边栏折叠动画（200px ↔ 图标模式）
  - [x] 实现窗口自定义标题栏按钮（最小化、最大化/还原、关闭）
  - [x] 验证：主窗口布局完整，各区域尺寸正确

- [x] **Task 10: 实现多栏分栏布局系统**
  - [x] 实现分栏容器组件（PanelContainer）
  - [x] 实现分栏间可拖拽分隔线（ResizableDivider）
  - [x] 实现分栏动态添加/关闭（最多 5 栏）
  - [x] 实现分栏宽度持久化（localStorage）
  - [x] 实现面包屑式导航（当前分栏路径链）
  - [x] 验证：可动态增减分栏，拖拽调整宽度，状态持久化

- [x] **Task 11: 实现多标签页系统**
  - [x] 实现标签页栏组件（TabBar）
  - [x] 实现标签页组件（Tab，显示文件夹名）
  - [x] 实现新建/关闭标签页
  - [x] 实现标签页右键菜单（关闭、关闭其他、关闭右侧）
  - [x] 实现标签页拖拽排序
  - [x] 实现标签页跨栏拖拽移动
  - [x] 实现标签页状态记忆（滚动位置、选中项、排序、视图模式）
  - [x] 验证：标签页创建/关闭/拖拽/跨栏移动正常，状态独立

## Phase 5: 文件浏览与搜索 UI

- [x] **Task 12: 实现文件列表虚拟滚动组件**
  - [x] 集成 @tanstack/react-virtual
  - [x] 实现宫格视图布局（可变尺寸网格）
  - [x] 实现列表视图布局（详细列表，可排序列）
  - [x] 实现 GPU 加速滚动（transform: translateZ(0)）
  - [x] 实现文件项组件（图标/缩略图 + 文件名 + 元信息）
  - [x] 实现文件项悬停/选中高亮样式
  - [x] 实现多选（Ctrl+点击、Shift+点击、Ctrl+A）
  - [x] 验证：10000+ 文件项流畅滚动 120fps

- [x] **Task 13: 实现搜索功能 UI**
  - [x] 实现搜索框组件（含极光动画、清空按钮、搜索图标）
  - [x] 实现搜索模式切换（文件名 / 内容）
  - [x] 实现实时联想补全下拉列表
  - [x] 实现文件类型胶囊筛选按钮组
  - [x] 实现高级筛选面板（文件大小滑块、日期快选、范围限定）
  - [x] 实现结果排序控件（名称/路径/修改时间/大小，升/降序）
  - [x] 验证：搜索输入 → 结果展示 → 筛选排序全流程正常

- [x] **Task 14: 实现搜索范围选择**
  - [x] 实现搜索范围下拉/弹出面板
  - [x] 支持"全局搜索"、"当前分栏"、"指定文件夹"三种范围
  - [x] 指定文件夹时弹出文件夹选择对话框
  - [x] 范围选择状态与搜索联动
  - [x] 验证：不同搜索范围下搜索结果正确过滤

## Phase 6: 交互功能

- [x] **Task 15: 实现跨分栏/跨窗口拖拽**
  - [x] 实现文件项拖拽源（HTML5 Drag API + Electron startDrag）
  - [x] 实现文件夹节点拖拽目标（拖入高亮效果）
  - [x] 实现拖拽半透明缩略图 + 数量角标
  - [x] 实现释放弹出菜单（移动到此处/复制到此处/创建快捷方式）
  - [x] 实现从 Windows 资源管理器拖入文件到应用
  - [x] 使用 requestAnimationFrame 同步拖拽位置
  - [x] 验证：应用内分栏间拖拽、外部拖入均正常

- [x] **Task 16: 实现右键上下文菜单**
  - [x] 实现 Windows 11 风格右键菜单 UI
  - [x] 实现文件基本操作（打开、剪切、复制、粘贴、删除、重命名、属性）
  - [x] 实现应用特有功能（在新分栏中打开、复制完整路径、打开所在文件夹、添加到收藏夹、用指定程序打开）
  - [x] 菜单根据选中项（文件/文件夹/混合）动态调整选项
  - [x] 验证：右键菜单样式与功能完整

- [x] **Task 17: 实现侧边栏功能**
  - [x] 实现快速访问列表（主目录、盘符列表）
  - [x] 实现自定义收藏夹（添加/移除/排序）
  - [x] 实现最近关闭标签页列表
  - [x] 实现侧边栏树形目录展开/折叠
  - [x] 实现侧边栏节点拖拽文件到目标
  - [x] 验证：侧边栏导航正常，收藏夹持久化

- [x] **Task 18: 实现快速预览功能**
  - [x] 实现预览窗格组件（可浮动、可拖拽到其他显示器）
  - [x] 实现图片预览（支持缩放、旋转）
  - [x] 实现视频预览（调用系统 Media Foundation / GPU 硬解码）
  - [x] 实现文本/代码预览（语法高亮）
  - [x] 实现空格键触发/关闭预览
  - [x] 验证：图片/视频/文本预览正常，空格键控制

## Phase 7: 设置与系统集成

- [x] **Task 19: 实现设置页面**
  - [x] 创建设置页面路由与布局
  - [x] 实现索引管理区块（添加/移除目录，重建索引按钮，索引进度）
  - [x] 实现外观设置（主题色、字体大小、缩略图尺寸）
  - [x] 实现快捷键设置（自定义全局快捷键，冲突检测）
  - [x] 实现高级硬件设置（线程数、GPU 加速开关、内存上限）
  - [x] 实现通用设置（开机启动、集成系统搜索）
  - [x] 验证：设置页面各选项联动生效，持久化存储

- [x] **Task 20: 实现系统集成功能**
  - [x] 实现全局快捷键注册（默认 Ctrl+Shift+F）
  - [x] 实现系统托盘图标（含右键菜单：显示、退出）
  - [x] 实现关闭窗口时最小化到托盘选项
  - [x] 实现 Windows 右键菜单注册（"在极光搜索中打开"）
  - [x] 实现开机自启注册
  - [x] 实现电源状态检测（插电/电池，控制索引速率）
  - [x] 验证：全局快捷键唤起、托盘常驻、右键菜单均正常

## Phase 8: 文档内容搜索引擎

- [x] **Task 21: 搭建 Rust 原生模块项目**
  - [x] 使用 napi-rs 创建 Rust 项目 `src-native/`
  - [x] 配置 Cargo.toml（tantivy 0.21+, rayon, napi 依赖）
  - [x] 配置编译优化（target-cpu=native, lto=true）
  - [x] 实现 Node.js 绑定骨架（初始化、搜索、索引状态查询）
  - [x] 编写 npm 脚本编译原生模块
  - [x] 验证：`npm run build:native` 编译成功，Node.js 可 require

- [x] **Task 22: 实现 Tantivy 索引器**
  - [x] 实现文档遍历与发现（多线程文件扫描）
  - [x] 实现索引 Schema 定义（文件名、路径、内容、修改时间、大小）
  - [x] 实现文档解析器（txt, md, html, csv → 直接读取）
  - [x] 实现增量索引（文件变更检测）
  - [x] 实现 Mmap 索引存储（内存映射文件）
  - [x] 实现 Rayon 线程池索引（28 线程）
  - [x] 实现索引内存预算配置（默认 12 GB）
  - [x] 验证：可索引目录并查询结果

- [x] **Task 23: 实现 Office/PDF 文档解析**
  - [x] 实现 docx 解析（提取文本，保留段落结构）
  - [x] 实现 xlsx 解析（提取单元格文本）
  - [x] 实现 pptx 解析（提取幻灯片文本）
  - [x] 实现 PDF 解析（提取文本，支持 GPU 加速渲染）
  - [x] 所有解析器作为独立 worker 运行
  - [x] 验证：各格式文档内容正确提取并索引

- [x] **Task 24: 实现内容搜索 UI 与 IPC 集成**
  - [x] 通过 IPC 桥接 Rust 搜索 API 到渲染进程
  - [x] 实现内容搜索结果列表（文件名、路径、命中片段高亮）
  - [x] 实现搜索结果点击 → 调用关联程序打开并跳转
  - [x] 实现与文件类型筛选联动
  - [x] 实现索引状态 UI（进度条、已索引文件数、队列状态）
  - [x] 验证：内容搜索全流程端到端可用

## Phase 9: 打包与交付

- [x] **Task 25: 配置 electron-builder 打包**
  - [x] 配置 electron-builder.yml（appId, 图标, NSIS 安装程序）
  - [x] 配置 extraResources（Everything SDK DLL, Rust native module）
  - [x] 配置 NSIS 安装界面（许可证、安装目录、快捷方式）
  - [x] 实现首次启动向导（硬件检测 + 默认优化配置写入）
  - [x] 验证：`npm run build:win` 生成可安装 .exe

- [x] **Task 26: 最终集成测试与优化**
  - [x] 全功能流程测试（搜索 → 浏览 → 管理 → 操作）
  - [x] 性能基准测试（搜索延迟、滚动帧率、索引速度）
  - [x] 内存泄漏检测与修复
  - [x] UI 动效最终调优
  - [x] 异常场景测试（Everything 离线、磁盘满、权限不足）
  - [x] 验证：应用稳定运行，性能指标达标

# Task Dependencies

- Task 2-3 依赖 Task 1
- Task 4-5 依赖 Task 2
- Task 7-8 依赖 Task 6
- Task 9 依赖 Task 6
- Task 10-11 依赖 Task 9
- Task 12 依赖 Task 3
- Task 13-14 依赖 Task 4, Task 12
- Task 15-16 依赖 Task 10-12
- Task 17 依赖 Task 10
- Task 18 依赖 Task 12
- Task 19 依赖 Task 6
- Task 20 依赖 Task 2
- Task 22-23 依赖 Task 21
- Task 24 依赖 Task 22, Task 13
- Task 25 依赖 Task 1-24
- Task 26 依赖 Task 25

Tasks within the same phase can be worked on in parallel where dependencies allow.
