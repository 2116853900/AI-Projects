# Tasks

## 阶段一：类型定义与 ContextWeaver 扩展（后端基础）

- [ ] Task 1: 扩展 ContextWeaverInput 接口和 AiTaskType 类型
  - [ ] SubTask 1.1: 在 `electron-main/types/index.ts` 的 ContextWeaverInput 接口新增字段：`creationMode: 'writing' | 'continue' | 'rewrite'`（必选）、`tempCreationInstructions?: TempCreationInstructions`（可选）、`freeCreationInstruction?: string`（可选）、`forbiddenElements?: string[]`（可选）、`forcedWorldbookEntryIds?: string[]`（可选）
  - [ ] SubTask 1.2: 新增 TempCreationInstructions 接口定义，包含 19 个控制项的可选字段（wordCount/narrativePace/characterPerspective/emotionalTone/infoDensity/dialogueRatio/plotDirection/plotTwistIntensity/characterIntentions/characterRelationDynamic/suspensePosition/foreshadowing/paragraphLengthPreference/cohesionDensity/timelineControl/sceneSwitch）
  - [ ] SubTask 1.3: AiTaskType 新增 'create' 取值（用于创作模块的 LLM 调用区分）
  - [ ] SubTask 1.4: 同步 `src/types/electron.d.ts` 中相关类型声明

- [x] Task 2: 扩展 ContextWeaver buildL1Block 支持禁止元素列表注入
  - [ ] SubTask 2.1: 修改 `electron-main/services/ContextWeaver.ts` 的 buildL1Block 函数签名，新增可选参数 `forbiddenElements?: string[]`
  - [ ] SubTask 2.2: 在叙事约束指纹五字段之后，当 forbiddenElements 非空时注入"【临时补充约束】本次创作中禁止以下内容：xxx"
  - [ ] SubTask 2.3: weaveContext 中调用 buildL1Block 时传入 input.forbiddenElements

- [ ] Task 3: 扩展 ContextWeaver buildL2Block 支持临时创作指令注入
  - [ ] SubTask 3.1: 修改 buildL2Block 函数签名，新增可选参数 `tempInstructions?: string`
  - [ ] SubTask 3.2: 在角色卡和世界书条目之后注入临时指令块；若 freeCreationInstruction 存在，作为"用户特别指令·必须遵守"置于 L2 指令块最前方
  - [ ] SubTask 3.3: 新增 buildTempInstructions 辅助函数：将 TempCreationInstructions 转换为"【本次创作临时指令】"格式文本，仅注入非默认值的控制项
  - [ ] SubTask 3.4: weaveContext 中调用 buildL2Block 时传入组装好的 tempInstructions 字符串

- [x] Task 4: 扩展 ContextWeaver weaveContext 处理 creationMode
  - [ ] SubTask 4.1: weaveContext 根据 creationMode 区分用户输入来源处理：writing 模式 userInput 为创作指令；continue 模式 userInput 为编辑器光标前文本；rewrite 模式 userInput 为待仿写文本+系统风格转换指令
  - [ ] SubTask 4.2: rewrite 模式自动生成风格转换指令："按照当前风格指纹和叙事约束重写文本，保留核心信息和结构，用当前项目的角色和世界观重新表达"
  - [ ] SubTask 4.3: 处理 forcedWorldbookEntryIds：将强制引用的世界书条目合并到 worldbookEntries 列表（去重）
  - [ ] SubTask 4.4: 确保 creationMode 为必选参数，缺失时抛出明确错误

## 阶段二：创作 Store 实现

- [ ] Task 5: 新建创作 store（src/stores/creation.ts）
  - [ ] SubTask 5.1: 定义 CreationState：currentMode（'writing'|'continue'|'rewrite'）、controlItems（19 个控制项的响应式状态）、isGenerating、generationToken（竞态保护）
  - [ ] 5.2: 定义默认控制项状态常量 DEFAULT_CONTROL_ITEMS（叙事节奏=5、信息释放密度=5、对话比例=5、衔接紧密度=8、其余均为"自动"或空）
  - [ ] SubTask 5.3: 实现 resetControlItems action：恢复默认状态
  - [ ] SubTask 5.4: 实现 isControlModified getter：判断某控制项是否被手动修改（用于高亮边框和注入判断）
  - [ ] SubTask 5.5: 实现 generateWriting action：构建 ContextWeaverInput（creationMode='writing'，userInput=创作指令），调用 ai.callStream，流式输出到编辑器光标位置
  - [ ] SubTask 5.6: 实现 generateContinue action：读取编辑器光标前文本作为 userInput，构建 ContextWeaverInput（creationMode='continue'），调用 ai.callStream
  - [ ] SubTask 5.7: 实现 generateRewrite action：userInput 由待仿写文本+风格转换指令组成，构建 ContextWeaverInput（creationMode='rewrite'），调用 ai.callStream
  - [ ] SubTask 5.8: 三个 generate action 均使用 token 机制竞态保护，isGenerating 锁定，异常路径解锁
  - [ ] SubTask 5.9: 构建 ContextWeaverInput 时收集当前项目已激活角色卡、世界书条目、当前风格卡；处理 forcedWorldbookEntryIds 强制注入
  - [ ] SubTask 5.10: Vue reactive proxy 对象在 IPC 序列化前通过 JSON.parse(JSON.stringify()) 深拷贝

## 阶段三：前端视图与 UI 组件

- [x] Task 6: 新建 CreationView.vue 主视图
  - [ ] SubTask 6.1: 顶部三标签页（写作/续写/仿写），切换时更新 store.currentMode
  - [ ] SubTask 6.2: 根据当前模式渲染对应的核心输入区域（WritingPanel/ContinuePanel/RewritePanel）
  - [ ] SubTask 6.3: 配置面板（ControlPanel）在标签页下方，所有模式共享
  - [ ] SubTask 6.4: 面板顶部"重置全部"按钮，调用 store.resetControlItems
  - [ ] SubTask 6.5: 使用设计 tokens（--bg-base-default/--text-default/--border-neutral-l1 等），与现有视图风格一致

- [ ] Task 7: 新建 ControlPanel.vue 控制项面板
  - [ ] SubTask 7.1: 基础配置区（默认展开）：字数目标（数值输入）、叙事节奏（滑块0-10）、角色主视角（下拉，来源当前项目角色+"自动"）、情绪基调（下拉：自动/紧张/舒缓/悲伤/激昂/悬疑/温情）、信息释放密度（滑块0-10）、对话与叙述比例（滑块0-10）
  - [ ] SubTask 7.2: 续写专属控制项：衔接紧密度（滑块0-10,默认8）、时间线控制（单选：自动/立即接续/短暂跳跃/长时间跳跃/倒叙）、场景切换（下拉，来源世界书P1场景+"不切换"+"自动"）— 仅 continue 模式显示
  - [ ] SubTask 7.3: 高级配置折叠面板（"更多创作选项"）：剧情走向选择（单选）、情节转折强度（滑块0-10）、角色行为意图（动态输入框组，为每个已选角色生成一个）、角色关系动态（下拉）、悬念设置位置（单选）、伏笔埋设（单行文本）、段落长度偏好（单选）、自由创作指令（多行文本）、禁止元素列表（标签输入）、引用指定设定（复选框列表，来源当前项目世界书条目）
  - [ ] SubTask 7.4: 每个控制项修改后高亮边框标记（通过 isControlModified 判断）
  - [ ] SubTask 7.5: "重置全部"按钮恢复所有控制项默认状态
  - [ ] SubTask 7.6: 2K 分辨率（min-width:1920px and min-resolution:1.5dppx）字体大小调整

- [x] Task 8: 新建三个模式面板组件
  - [ ] SubTask 8.1: WritingPanel.vue — 多行文本输入框（创作指令）+"生成"按钮，指令为空时提示"请输入创作指令"
  - [ ] SubTask 8.2: ContinuePanel.vue — 无独立核心输入区，显示提示"续写将读取编辑器光标前文本"+"续写"按钮
  - [ ] SubTask 8.3: RewritePanel.vue — 多行文本输入框（待仿写文本）+"仿写"按钮，文本为空时提示"请粘贴待仿写的文本"
  - [ ] SubTask 8.4: 三个按钮分别调用 store.generateWriting/generateContinue/generateRewrite，生成期间按钮禁用+loading 状态

## 阶段四：导航与路由集成

- [ ] Task 9: AppRail 新增"创作"导航入口
  - [ ] SubTask 9.1: 在 `src/components/AppRail.vue` mainItems 数组中，"写作编辑器"之后、"角色工坊"之前新增 `{ key: 'creation', title: '创作', icon: CreationIcon, label: '创作' }`
  - [ ] SubTask 9.2: 新增 CreationIcon 图标定义（使用 h('path') 函数组件，风格与现有图标一致，建议用闪电/火花/灯泡类图标）

- [x] Task 10: 新增 /creation 路由
  - [ ] SubTask 10.1: 在 `src/router/index.ts` 路由表中新增 `{ path: '/creation', name: 'creation', component: () => import('@/views/CreationView.vue') }`
  - [ ] SubTask 10.2: 确认路由懒加载正常，name 与 path 段一致

## 阶段五：回归验证

- [x] Task 11: 编译与类型检查
  - [ ] SubTask 11.1: vue-tsc (tsconfig.app.json) 零错误
  - [ ] SubTask 11.2: vue-tsc (tsconfig.electron.json) 零错误
  - [ ] SubTask 11.3: check-preload-sync 通过

- [x] Task 12: 功能验证
  - [ ] SubTask 12.1: 左侧导航栏出现"创作"入口，点击后切换至创作界面
  - [ ] SubTask 12.2: 创作界面三标签页可正常切换，配置面板跟随变化
  - [ ] SubTask 12.3: 写作模式：填写创作指令，配置各项参数，点击生成，编辑器中出现流式生成的原创文本，且编辑器原有内容未被读取
  - [ ] SubTask 12.4: 续写模式：编辑器有内容时，点击续写，内容从光标处开始追加，生成期间编辑器锁定
  - [ ] SubTask 12.5: 仿写模式：粘贴外部文本，点击仿写，生成结果为改写后的文本，风格与当前项目设定一致
  - [ ] SubTask 12.6: 各模式下控制项的显示/隐藏与适用总表一致（写作/仿写隐藏衔接紧密度/时间线控制/场景切换；续写全部显示）
  - [ ] SubTask 12.7: 默认状态下所有控制项为自动，修改后高亮，重置全部恢复默认
  - [ ] SubTask 12.8: ContextWeaver 的消息中包含对应的临时指令，且自由创作指令、禁止元素列表、引用设定均正确注入

- [x] Task 13: 打包与启动验证
  - [ ] SubTask 13.1: repack 打包成功零错误
  - [ ] SubTask 13.2: 启动验证通过 — 进程正常启动、创作模块可正常访问

# Task Dependencies
- Task 1（类型定义）是所有任务的基础，必须最先完成
- Task 2-4（ContextWeaver 扩展）依赖 Task 1，三者可并行
- Task 5（创作 store）依赖 Task 1-4 完成
- Task 6-8（前端视图）依赖 Task 5，三者可并行（ControlPanel 和三个模式面板可并行开发）
- Task 9-10（导航与路由）可与 Task 6-8 并行
- Task 11-13（回归验证）依赖 Task 1-10 全部完成
