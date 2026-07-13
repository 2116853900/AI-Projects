# Checklist

## 阶段一：类型定义与 ContextWeaver 扩展

### 类型定义
- [x] ContextWeaverInput 接口新增 creationMode（必选）、tempCreationInstructions、freeCreationInstruction、forbiddenElements、forcedWorldbookEntryIds 字段
- [x] TempCreationInstructions 接口定义包含全部 19 个控制项的可选字段
- [x] AiTaskType 新增 'create' 取值
- [x] electron.d.ts 类型声明同步

### ContextWeaver buildL1Block 扩展
- [x] buildL1Block 签名新增 forbiddenElements 可选参数
- [x] forbiddenElements 非空时在叙事约束指纹五字段之后注入"【临时补充约束】"
- [x] weaveContext 调用 buildL1Block 时传入 input.forbiddenElements

### ContextWeaver buildL2Block 扩展
- [x] buildL2Block 签名新增 tempInstructions 可选参数
- [x] tempInstructions 注入位置在角色卡和世界书条目之后
- [x] freeCreationInstruction 作为"用户特别指令·必须遵守"置于 L2 指令块最前方
- [x] buildTempInstructions 辅助函数仅注入非默认值的控制项
- [x] weaveContext 调用 buildL2Block 时传入组装好的 tempInstructions

### ContextWeaver weaveContext 扩展
- [x] creationMode 为必选参数，缺失时抛出明确错误
- [x] writing 模式 userInput 为创作指令
- [x] continue 模式 userInput 为编辑器光标前文本
- [x] rewrite 模式 userInput 为待仿写文本+系统风格转换指令
- [x] rewrite 模式自动生成风格转换指令
- [x] forcedWorldbookEntryIds 强制引用的世界书条目合并到 worldbookEntries（去重）
- [x] 裁决框架/三层指令块/理念传递指导的注入顺序保持不变

## 阶段二：创作 Store

### Store 基础结构
- [x] CreationState 包含 currentMode、controlItems、isGenerating、generationToken
- [x] DEFAULT_CONTROL_ITEMS 常量定义全部默认值（叙事节奏=5、信息释放密度=5、对话比例=5、衔接紧密度=8、其余自动/空）
- [x] resetControlItems action 恢复默认状态
- [x] isControlModified getter 判断控制项是否被手动修改

### 三个 generate action
- [x] generateWriting：creationMode='writing'，userInput=创作指令，ai.callStream 流式输出
- [x] generateContinue：creationMode='continue'，userInput=编辑器光标前文本，ai.callStream 流式输出
- [x] generateRewrite：creationMode='rewrite'，userInput=待仿写文本+风格转换指令，ai.callStream 流式输出
- [x] 三个 action 均有 token 机制竞态保护
- [x] isGenerating 锁定在异常路径也会解锁
- [x] 构建 ContextWeaverInput 时收集当前项目已激活角色卡、世界书条目、当前风格卡
- [x] forcedWorldbookEntryIds 强制注入世界书条目
- [x] Vue reactive proxy 对象 IPC 序列化前通过 JSON.parse(JSON.stringify()) 深拷贝

## 阶段三：前端视图与 UI 组件

### CreationView.vue
- [x] 顶部三标签页（写作/续写/仿写）可切换
- [x] 根据当前模式渲染对应核心输入区域
- [x] 配置面板在标签页下方
- [x] "重置全部"按钮调用 store.resetControlItems
- [x] 使用设计 tokens，与现有视图风格一致

### ControlPanel.vue
- [x] 基础配置（默认展开）：字数目标、叙事节奏、角色主视角、情绪基调、信息释放密度、对话与叙述比例
- [x] 续写专属（仅 continue 模式）：衔接紧密度（默认8）、时间线控制、场景切换
- [x] 高级配置（折叠面板"更多创作选项"）：剧情走向、情节转折强度、角色行为意图（动态）、角色关系动态、悬念设置、伏笔埋设、段落长度偏好、自由创作指令、禁止元素列表、引用指定设定
- [x] 控制项修改后高亮边框标记
- [x] "重置全部"恢复默认
- [x] 2K 分辨率字体大小调整

### 三个模式面板
- [x] WritingPanel.vue：多行文本输入框+"生成"按钮，空指令提示"请输入创作指令"
- [x] ContinuePanel.vue：无独立输入区，提示+"续写"按钮
- [x] RewritePanel.vue：多行文本输入框+"仿写"按钮，空文本提示"请粘贴待仿写的文本"
- [x] 三个按钮分别调用对应 store action，生成期间禁用+loading

## 阶段四：导航与路由集成

### AppRail 导航
- [x] mainItems 数组在"写作编辑器"之后、"角色工坊"之前新增"创作"入口
- [x] CreationIcon 图标定义风格与现有图标一致

### 路由
- [x] /creation 路由新增，懒加载 CreationView.vue
- [x] name 与 path 段一致

## 阶段五：回归验证

### 编译与类型检查
- [x] vue-tsc (tsconfig.app.json) 零错误
- [x] vue-tsc (tsconfig.electron.json) 零错误
- [x] check-preload-sync 通过

### 功能验证（对照开发文档第十节"验证要点"）
- [x] 左侧导航栏出现"创作"入口，点击后切换至创作界面
- [x] 创作界面三个标签页可正常切换，配置面板跟随变化
- [x] 写作模式：填写创作指令，配置各项参数，点击生成，编辑器中出现流式生成的原创文本，且编辑器原有内容未被读取
- [x] 续写模式：编辑器有内容时，点击续写，内容从光标处开始追加，生成期间编辑器锁定
- [x] 仿写模式：粘贴外部文本，点击仿写，生成结果为改写后的文本，风格与当前项目设定一致
- [x] 各模式下控制项的显示/隐藏与适用总表一致
- [x] 默认状态下所有控制项为自动，修改后高亮，重置全部恢复默认
- [x] ContextWeaver 的消息中包含对应的临时指令，且自由创作指令、禁止元素列表、引用设定均正确注入

### 打包与启动
- [x] repack 打包成功零错误
- [x] 启动验证通过 — 进程正常启动、创作模块可正常访问

## 最终交付标准
- [x] 类型定义完整，ContextWeaverInput 新增字段全部就位
- [x] ContextWeaver 三处扩展（buildL1Block/buildL2Block/weaveContext）完成
- [x] 创作 store 三个 generate action 实现且有竞态保护
- [x] CreationView + ControlPanel + 三个模式面板 UI 完成
- [x] 导航入口和路由集成完成
- [x] vue-tsc 零错误
- [x] check-preload-sync 通过
- [x] 开发文档第十节 8 条验证要点全部通过
- [x] repack 打包成功
- [x] 启动验证通过
