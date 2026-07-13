# Checklist

## 阶段一：深度审计完成验证
- [x] LLM 工作流链路审计完成（续写/仿写/分支/剧场/蒸馏 5 条链路）
- [x] 去 AI 味引擎审计完成（L1/L2/L3 三层）
- [x] ContextWeaver 审计完成（消息顺序/占位符/截断/返回结构）
- [x] SSE 流式响应审计完成（4 个事件 + taskId 过滤）
- [x] 类型一致性审计完成（CharacterCard/WorldbookEntry/StyleCard/ChatMessage/AiTaskType/theater mode）
- [x] 缓存命中率审计完成（三区架构/稳定排序/日志）
- [x] P2 遗留问题审计完成（13 个问题）

## 阶段二：修复完成验证
- [x] LLM 工作流链路问题全部修复
- [x] 去 AI 味引擎问题全部修复
- [x] ContextWeaver 问题全部修复
- [x] SSE 流式响应问题全部修复
- [x] 类型一致性问题全部修复
- [x] 缓存命中率问题全部修复
- [x] P2 遗留问题全部修复（13 个）

## ContextWeaver 规范验证
- [x] system 消息顺序：global instructions → system worldbook → character card
- [x] user 消息顺序：scene → author_note worldbook → history → user input
- [x] 占位符 {{char:XX}} 使用正则替换（writing.ts 扩展覆盖 {{char}}）
- [x] totalTokens > 32000 时截断历史保留最新 10 轮
- [x] 返回 { messages: ChatMessage[]; triggeredEntries; estimatedTokens }
- [x] 风格指纹 8 个字段全部注入（补齐 narrativeTemperature/technicalMode/additionalConstraints）

## 去 AI 味引擎验证
- [x] L1 根据 humanityLevel 向 system 消息注入去 AI 味指令
- [x] L2 temperature/frequency_penalty/presence_penalty 按 humanityLevel 基准 ± 0.05
- [x] L2 日志记录 frequency_penalty/presence_penalty
- [x] L3 humanityLevel 为 medium/heavy 时调用 aiPolisher.polish
- [x] L3 保留 originalText 用于 UI undo
- [x] L3 集成到 ai:call 工作流
- [x] writing.ts humanityLevel 与 settings store 同步（computed）
- [x] theater.ts 'off' 不再被映射为 'light'

## SSE 流式响应验证
- [x] ai:stream-chunk 事件正确推送文本片段
- [x] ai:stream-done 事件在流式完成时推送
- [x] ai:stream-progress 事件推送进度更新
- [x] ai:stream-error 事件在错误时推送
- [x] preload 暴露 onStreamProgress 监听器（preload.ts + preload.cjs）
- [x] callStream taskId 过滤使用 async preload 获取 taskId
- [x] 默认 model 名为 deepseek-chat（ConfigStore.ts + settings.ts）

## 类型一致性验证
- [x] CharacterCard 接口字段与 characterRowToCard 返回值完全匹配
- [x] WorldbookEntry 接口字段与 worldbookRowToEntry 返回值完全匹配
- [x] StyleCard 接口字段与 styleRowToCard 返回值完全匹配
- [x] 前端 StyleCard.styleFingerprint 包含全部 8 个字段
- [x] electron.d.ts analyze 返回类型包含全部 8 个字段
- [x] CharacterFieldKey 包含 formOfAddress（7 个值）
- [x] ApiConfig 包含 maxTokens 可选字段
- [x] ChatMessage.role 值统一
- [x] AiTaskType 枚举值统一
- [x] theater mode 统一

## LLM 工作流链路验证
- [x] OpenAI 路径 body 包含 max_tokens（条件展开）
- [x] L2 penalty 参数随 humanityLevel 映射
- [x] 流式取消时记录缓存命中率
- [x] theater.ts styleRole 注入（动态 import style store）
- [x] theater.ts messages 映射保留 speaker 字段
- [x] writing.ts styleRole 透传 styleFingerprint/sampleText
- [x] writing.ts projectId 去硬编码（使用 currentProjectId.value）
- [x] writing.ts 占位符正则扩展覆盖 {{char}}
- [x] writing.ts currentTaskId 导出
- [x] writing.ts 分支全失败时 message.error 提示

## P2 遗留问题修复验证
- [x] theater:send 保存 chat_messages 字段完整（含 speaker_id/char_class/tokens）
- [x] saveCharacter 重建子表硬删除已加注释说明（子表无 is_deleted 列）
- [x] 8 个 IPC handler 添加 try-catch（db:query/dialog:open/window:*/ai:cancel/app:version/distill:run）
- [x] character/worldbook/style store 新方法深拷贝参数
- [x] worldbook.exportWorldbook 解析 projectId
- [x] character.importCharacter 设置 projectId + 深拷贝
- [x] writing.ts 导出 currentTaskId
- [x] store 错误处理一致（saveDistillResults try-catch）
- [x] character:create INSERT 包含 10 个深度字段
- [x] worldbook:extract-from-text INSERT 包含 civilization_logic

## 阶段三：构建与运行时验证
- [x] vue-tsc 类型检查零错误
- [x] repack 打包成功零错误（139.4s）
- [x] CDP 运行时验证：启动应用无控制台错误
- [x] CDP 运行时验证：项目切换功能正常（projectId 过滤生效）
- [x] CDP 运行时验证：角色卡创建/导入功能正常（4 个角色加载）
- [x] CDP 运行时验证：深度分析面板功能正常（启动日志无错误）
