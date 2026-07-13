# Checklist

## 阶段一：类型定义与 ContextWeaver 适配

### 类型定义
- [x] TempCreationInstructions.characterIntentions 类型改为 `Record<string, { enabled: boolean, intention: string }>`
- [x] TempCreationInstructions 新增 characterRelationPairs 字段
- [x] TempCreationInstructions 删除 characterRelationDynamic 字段
- [x] electron.d.ts 类型声明同步

### ContextWeaver 适配
- [x] buildTempInstructions 适配新 characterIntentions 结构（仅注入 enabled=true 且 intention 非空）
- [x] buildTempInstructions 适配 characterRelationPairs（注入"角色A ↔ 角色B：关系方向"）
- [x] creation store buildWeaverInput 适配新结构

## 阶段二：创作 Store 扩展

### 冲突检测
- [x] conflicts computed 属性实时返回冲突列表
- [x] detectConflicts 函数实现 3 条冲突规则
- [x] 冲突项不自动修改用户配置，仅提示

### 角色意图与关系动态
- [x] DEFAULT_CONTROL_ITEMS.characterIntentions 改为带 enabled/intention 结构
- [x] DEFAULT_CONTROL_ITEMS 新增 characterRelationPairs 数组
- [x] DEFAULT_CONTROL_ITEMS 删除 characterRelationDynamic
- [x] isControlModified 适配新 characterIntentions 结构
- [x] buildWeaverInput 适配新 characterRelationPairs

### 预设方案
- [x] PRESETS 常量定义 5 个预设方案
- [x] applyPreset action 正确设置相关控制项值
- [x] applyPreset 不覆盖自由创作指令和禁止元素列表

### 配置快照
- [x] configSnapshots 栈最多保留 10 个快照
- [x] pushSnapshot 在 generate* action 调用前执行
- [x] popSnapshot 供编辑器撤销时调用

### 生成过程反馈
- [x] generatedWordCount ref 在 onChunk 中实时累计
- [x] 生成完成或取消时 generatedWordCount 清零
- [x] cancelGeneration action 调用 ai:cancel 终止生成
- [x] cancelGeneration 恢复编辑器到生成前状态（preGenerationContent）
- [x] streamToEditor 保存生成前 editorContent 快照

### 结果评估与微调
- [x] evaluationResult ref 记录用户评估
- [x] evaluateResult action 在"不满意"时生成启发式优化建议
- [x] refineResult action 构建微调 ContextWeaverInput 并调用 ai.callStream
- [x] refineResult 在当前结果基础上追加局部修改，非重新生成

## 阶段三：ControlPanel UI 扩展

### 冲突提示
- [x] 面板顶部冲突提示条（v-if="store.conflicts.length > 0"）
- [x] "冲突检测"按钮点击展开完整冲突列表
- [x] 冲突项添加警告样式（CSS class conflict-warning）

### 预设选择器
- [x] 基础配置区上方新增预设 n-select
- [x] 选择预设后调用 store.applyPreset

### 角色行为意图卡片化
- [x] 每个角色独立卡片（角色名 + n-switch + n-input）
- [x] 开关关闭时意图输入框禁用
- [x] getCharIntention/setCharIntention 适配新结构

### 角色关系动态列表化
- [x] 动态列表：每行两个角色 n-select + 关系方向 n-select + 删除按钮
- [x] "添加关系"按钮
- [x] 数据绑定到 store.controlItems.characterRelationPairs

### 样式
- [x] 2K 分辨率字体大小调整适配新增组件
- [x] 冲突警告样式使用 --accent-amber 或 --status-warning 变量

## 阶段四：模式面板扩展

### 生成反馈
- [x] 三个模式面板新增"取消"按钮（v-if="store.isGenerating"）
- [x] 三个模式面板显示字数统计（"正在生成…（已生成 XXX 字）"）
- [x] 取消按钮调用 store.cancelGeneration

### 结果评估
- [x] 生成完成后显示评估条（满意/一般/不满意）
- [x] 点击"不满意"显示优化建议
- [x] 微调入口（n-input + "微调"按钮）
- [x] 微调按钮调用 store.refineResult

### 样式
- [x] 字数统计用 --text-brand
- [x] 取消按钮用 --status-error

## 阶段五：回归验证

### 编译与类型检查
- [x] vue-tsc (tsconfig.app.json) 零错误
- [x] vue-tsc (tsconfig.electron.json) 零错误
- [x] check-preload-sync 通过

### 功能验证
- [x] 控制项冲突检测：对话比例=10+剧情走向=场景描写 → 显示冲突提示
- [x] 角色行为意图：启用开关控制意图注入
- [x] 角色关系动态：动态角色对列表正确注入
- [x] 生成过程字数统计：实时更新
- [x] 取消生成：编辑器恢复到生成前状态
- [x] 预设方案：一键应用 5 个预设
- [x] 配置快照：撤销编辑器内容时配置回退
- [x] 结果评估：不满意时显示优化建议
- [x] 微调：追加局部修改

### 打包与启动
- [x] repack 打包成功零错误
- [x] 启动验证通过

## 最终交付标准
- [x] 类型定义完整，TempCreationInstructions 新结构就位
- [x] ContextWeaver 适配新 characterIntentions 和 characterRelationPairs
- [x] 冲突检测、预设、快照、评估、微调全部实现
- [x] ControlPanel UI 扩展完成（冲突提示/预设/角色意图卡片/关系动态列表）
- [x] 模式面板扩展完成（字数统计/取消/评估/微调）
- [x] vue-tsc 零错误
- [x] check-preload-sync 通过
- [x] repack 打包成功
- [x] 启动验证通过
