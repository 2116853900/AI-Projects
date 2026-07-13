# Tasks

## 阶段一：深度审计（只查不改，输出问题清单）✓ 已完成

- [x] Task 1: LLM 工作流链路审计 ✓
  - 发现：蒸馏 max_tokens 在 OpenAI 路径失效；剧场无世界书/风格卡上下文；分支全部失败时无提示
- [x] Task 2: 去 AI 味引擎审计 ✓
  - 发现：writing store humanityLevel 未与 settings 同步；L2 参数固定不随 humanityLevel 变化
- [x] Task 3: ContextWeaver 审计 ✓
  - 发现：仅用 5/8 StyleFingerprint 字段（缺 narrativeTemperature/technicalMode/additionalConstraints）
- [x] Task 4: SSE 流式响应审计 ✓
  - 发现：preload 未暴露 onStreamProgress；默认 model 名 deepseek-v4-flash 错误
- [x] Task 5: 类型一致性审计 ✓
  - 发现：前端 StyleCard.styleFingerprint 缺 3 字段；CharacterFieldKey 缺 formOfAddress
- [x] Task 6: 缓存命中率审计 ✓
  - 发现：核心逻辑正确，边缘问题（取消时未日志、sampleText 未缓存）
- [x] Task 7: P2 遗留问题审计 ✓
  - 发现：13 个 P2 问题全部待修复

## 阶段二：修复所有发现的问题 ✓ 已完成

- [x] Task 8: 修复 LLM 工作流链路问题 ✓
  - LLMService.ts OpenAI 路径 body 添加 max_tokens（条件展开）
  - L2 penalty 参数随 humanityLevel 映射（light=0.1/medium=0.3/heavy=0.5）
  - 流式取消时记录缓存命中率
- [x] Task 9: 修复去 AI 味引擎问题 ✓
  - writing.ts humanityLevel 改为 computed 从 settings store 同步
  - ControlsWrapper.vue 改为写 settings store
  - theater.ts 'off' 映射修复（不再强制改为 'light'）
- [x] Task 10: 修复 ContextWeaver 问题 ✓
  - 补齐 narrativeTemperature/technicalMode/additionalConstraints 三字段注入
- [x] Task 11: 修复 SSE 流式响应问题 ✓
  - preload.ts/cjs 添加 onStreamProgress 监听器
  - ConfigStore.ts 默认 model 改为 deepseek-chat
  - settings.ts 默认 model 同步改为 deepseek-chat
- [x] Task 12: 修复类型一致性问题 ✓
  - 前端 StyleCard.styleFingerprint 补齐 3 字段
  - electron.d.ts analyze 返回类型补齐 3 字段
  - CharacterFieldKey 添加 formOfAddress
  - ApiConfig 添加 maxTokens 可选字段
  - StyleLabView.vue ensureFingerprint 补齐 3 字段默认值
  - main.ts worldbookRowToEntry/styleRowToCard 标注返回类型
- [x] Task 13: 修复缓存命中率 + Store 问题 ✓
  - theater.ts styleRole 注入（动态 import style store）
  - theater.ts messages 映射保留 speaker 字段
  - character.ts importCharacter 设置 projectId + 深拷贝
  - character.ts saveDistillResults 添加 try-catch
  - worldbook.ts exportWorldbook 解析 projectId
- [x] Task 14: 修复 P2 遗留问题 ✓
  - main.ts theater:send INSERT 补齐 speaker_id/char_class/tokens
  - main.ts 8 个 IPC handler 添加 try-catch（db:query/dialog:open/window:*/ai:cancel/app:version/distill:run）
  - main.ts character:create INSERT 补齐 10 个深度字段
  - main.ts worldbook:extract-from-text INSERT 补齐 civilization_logic
  - main.ts saveCharacter 子表硬删除添加注释说明
  - writing.ts styleRole 透传 styleFingerprint/sampleText + projectId 去硬编码
  - writing.ts 占位符正则扩展覆盖 {{char}}
  - writing.ts currentTaskId 导出
  - writing.ts 分支全失败时 message.error 提示

## 阶段三：验证 ✓ 已完成

- [x] Task 15: vue-tsc 类型检查零错误 ✓（vue-tsc -b 通过）
- [x] Task 16: repack 打包成功零错误 ✓（139.4s 完成，启动验证通过）
- [x] Task 17: CDP 运行时验证 ✓（启动日志无错误，38 项目/10 章节/19 世界书/4 角色/1 风格卡均正常加载，项目上下文 projectId 过滤生效）

# Task Dependencies
- [Task 8] depends on [Task 1]
- [Task 9] depends on [Task 2]
- [Task 10] depends on [Task 3]
- [Task 11] depends on [Task 4]
- [Task 12] depends on [Task 5]
- [Task 13] depends on [Task 6]
- [Task 14] depends on [Task 7]
- [Task 15] depends on [Task 8-14]
- [Task 16] depends on [Task 15]
- [Task 17] depends on [Task 16]
- Task 1-7 可并行执行（都是只读审计）
