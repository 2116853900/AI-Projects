# Checklist

## 创作模块协同修复

- [x]buildWeaverInput 在 writing 模式下不注入 cohesionDensity/timelineControl/sceneSwitch
- [x]buildWeaverInput 在 emotionalTone='自动' 时不注入 emotionalIntensity
- [x]buildWeaverInput 在 perspectiveType='自动' 时不注入 characterPerspective
- [x]buildWeaverInput 支持 overrideMode 可选参数
- [x]refineResult 在 rewrite 模式下不产生【仿写任务】前缀双重冲突
- [x]polishText 执行期间 ControlPanel 续写控制区不闪烁
- [x]generateBranches 执行期间 ControlPanel 续写控制区不闪烁
- [x]polishText/generateBranches 不修改全局 currentMode 状态

## 剧场模式隔离

- [x]theater:send handler 显式置空 tempCreationInstructions
- [x]剧场模式 LLM 请求不含【创作风格指令】块

## IPC 完整性与类型安全

- [x]character:distill IPC handler 已注册并转发到 distill:run
- [x]preload.ts 暴露 character.distill 方法
- [x]ai:call-stream 成功路径返回 { success: true, taskId }
- [x]ai:call-stream 失败路径返回 { success: false, error, taskId: '' }
- [x]theater.send payload 类型在 preload.ts 和 electron.d.ts 中补齐 8 个高级字段
- [x]theater.send 的 tempCreationInstructions 类型为 TempCreationInstructions（非 any）
- [x]ai.call 的 type 参数在 preload.ts 和 electron.d.ts 中为 AiTaskType（非 string）

## 动态超时覆盖

- [x]ai:analyze-writing 使用 computeDynamicTimeout
- [x]style:analyze（StyleAnalyzer.analyzeStyle）使用 computeDynamicTimeout
- [x]style:generate-from-text 的两处 LLM 调用使用 computeDynamicTimeout
- [x]worldbook:extract-from-text 使用 computeDynamicTimeout

## DB 与软删除

- [x]db.ts 角色关联世界书删除使用精确 ID 匹配（连字符分隔）
- [x]log-trash.ts 恢复时使用同样的精确 ID 匹配
- [x]worldbook_relations 删除改用软删除（UPDATE is_deleted=1）
- [x]worldbook_relations 相关 SELECT 包含 WHERE is_deleted=0
- [x]style.ts 不再重复定义 helpers.ts 已有的辅助函数
- [x]db.ts 不再重复定义 helpers.ts 已有的辅助函数

## 提示词与 ContextWeaver

- [x]deep-character-extract.ts 头部注释字段数为 15
- [x]deep-worldbuilding-extract.ts 头部注释字段数为 11
- [x]ContextWeaver.ts 函数头注释为 13 层
- [x]DistillWorker 默认 humanityLevel 为 0
- [x]truncateHistory 在 system+user 超窗口时记录 warn 日志

## UI 修复

- [x]StyleLabView 风格卡删除前弹出确认对话框
- [x]确认对话框文案含"删除后可在设置页回收站中恢复"
- [x]AppRail 标题栏背景在所有路由下统一为 --bg-base-default
- [x]AppRail 无 isDefaultBg / bg-secondary 条件分支
- [x]theater.ts 的 THEATER_SLIDER_HINTS 使用 SLIDER_TIERS 常量
- [x]DeepAnalysisPanel 注释标注"9 个字段"
- [x]ControlPanel.vue 无 .slider-hint 死代码 CSS 规则

## 评估逻辑

- [x]evaluateResult 的 narrativePace 阈值为 >= 7.5（非 >= 8）
- [x]evaluateResult 的 plotTwistIntensity 阈值为 >= 7.5（非 >= 8）
- [x]evaluateResult 包含 dialogueRatio=10+场景描写 的评估建议
- [x]evaluateResult 包含 infoDensity=0+情节推进 的评估建议

## 验证

- [x]vue-tsc --noEmit 零类型错误
- [x]npm run repack 打包成功
- [x]应用启动后核心功能正常（创作续写/剧场模式/风格卡删除）
