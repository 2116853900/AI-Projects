# Tasks

## P0: 规则符合度审核

- [x] Task 1: 审核裁决框架四级优先级在所有注入路径中生效
  - [x] SubTask 1.1: 审核续写路径（continueWriting）是否经过 ContextWeaver.weaveContext 并注入裁决框架
  - [x] SubTask 1.2: 审核仿写路径（polishText）是否经过 ContextWeaver.weaveContext 并注入裁决框架
  - [x] SubTask 1.3: 审核分支路径（generateBranches）是否经过 ContextWeaver.weaveContext 并注入裁决框架
  - [x] SubTask 1.4: 审核剧场路径（theater:send）是否经过 ContextWeaver.weaveContext 并注入裁决框架
  - [x] SubTask 1.5: 审核 shouldInjectArbitrationFramework 在所有路径中判断条件一致
  - [x] SubTask 1.6: 修复发现的不一致问题（全部合规，无需修复）

- [x] Task 2: 审核叙事约束指纹五字段完整传递
  - [x] SubTask 2.1: 审核 style_roles 表 schema 是否包含五字段（narrativeTemperature/sentenceRhythm/endingRule/technicalMode/emotionalResonance）
  - [x] SubTask 2.2: 审核 styleRowToCard 转换函数是否正确映射五字段
  - [x] SubTask 2.3: 审核 IPC 传递是否保留五字段
  - [x] SubTask 2.4: 审核 Store 是否正确存储五字段
  - [x] SubTask 2.5: 审核 ContextWeaver.buildL3Block 是否正确消费五字段
  - [x] SubTask 2.6: 审核空值/默认值场景的回退逻辑
  - [x] SubTask 2.7: 修复发现的传递链路问题（emotionalResonance 字段缺失，已添加到 7 个文件）

- [x] Task 3: 审核理念传递指导层注入条件
  - [x] SubTask 3.1: 审核 buildGuidanceLayer 函数的注入条件
  - [x] SubTask 3.2: 审核 guidanceConcepts/guidanceScenes 等字段的传递链路
  - [x] SubTask 3.3: 审核空值场景不注入的逻辑
  - [x] SubTask 3.4: 修复发现的注入条件问题（hasContent 主题词检查与提取逻辑不一致，已修复）

- [x] Task 4: 审核深度分析字数限制统一应用
  - [x] SubTask 4.1: 审核三个深度提取 Prompt 文件都包含【分析深度要求】指令块
  - [x] SubTask 4.2: 审核三个文件的"上限不设"说明一致
  - [x] SubTask 4.3: 审核标题格式统一为【】而非 #
  - [x] SubTask 4.4: 修复发现的不一致问题（全部合规，无需修复）

- [x] Task 5: 审核 P0/P1/P2 世界书注入优先级
  - [x] SubTask 5.1: 审核世界书条目 priority 字段定义与读取
  - [x] SubTask 5.2: 审核系统级（P0）条目注入到 system 消息的逻辑
  - [x] SubTask 5.3: 审核角色关联（P1）条目注入到 user 消息的逻辑
  - [x] SubTask 5.4: 审核关系网络（P2）条目注入到 user 消息的逻辑
  - [x] SubTask 5.5: 审核优先级排序逻辑正确
  - [x] SubTask 5.6: 修复发现的优先级问题（worldbookRowToEntry 中 priority/injectPos 缺少默认值，已修复）

## P0: 逻辑一致性审核

- [x] Task 6: 审核流式与非流式 LLM 调用路径一致性
  - [x] SubTask 6.1: 对比 ai:call 和 ai:call-stream 是否都调用 ContextWeaver.weaveContext
  - [x] SubTask 6.2: 对比两者的 AiPolisher 调用条件是否一致（aiLevel === 'medium' || 'heavy'）
  - [x] SubTask 6.3: 对比两者的错误处理格式是否一致
  - [x] SubTask 6.4: 对比两者的 customSystemPrefix 处理是否一致
  - [x] SubTask 6.5: 修复发现的不一致问题（全部合规，无需修复）

- [x] Task 7: 审核续写/仿写/分支生成路径一致性
  - [x] SubTask 7.1: 审核三者的消息构建逻辑是否一致
  - [x] SubTask 7.2: 审核三者的 LLM 调用方式是否一致
  - [x] SubTask 7.3: 审核三者的结果处理是否一致
  - [x] SubTask 7.4: 修复发现的不一致问题（全部合规，无需修复）

- [x] Task 8: 审核蒸馏/深度分析/对话补全路径一致性
  - [x] SubTask 8.1: 审核三者的 Worker 调用方式是否一致
  - [x] SubTask 8.2: 审核三者的 JSON 解析逻辑是否一致
  - [x] SubTask 8.3: 审核三者的结果存储逻辑是否一致
  - [x] SubTask 8.4: 修复发现的不一致问题（全部合规，无需修复）

- [x] Task 9: 审核 JSON 解析容错逻辑一致性
  - [x] SubTask 9.1: 对比 parseCharacterJson/parseWorldbookJson/parseStyleJson 的重试策略
  - [x] SubTask 9.2: 审核三个函数是否都使用 extractCompleteJsonObjects 作为最终容错
  - [x] SubTask 9.3: 审核错误日志格式是否一致
  - [x] SubTask 9.4: 修复发现的不一致问题（parseWorldbookJson 注释"2次重试"改为"3次重试"）

- [x] Task 10: 审核数据库写入读取映射逻辑一致性
  - [x] SubTask 10.1: 审核 characters 表 INSERT 字段 ↔ SELECT 字段 ↔ characterRowToCard 映射
  - [x] SubTask 10.2: 审核 worldbook_entries 表 INSERT ↔ SELECT ↔ worldbookRowToEntry 映射
  - [x] SubTask 10.3: 审核 style_roles 表 INSERT ↔ SELECT ↔ styleRowToCard 映射
  - [x] SubTask 10.4: 审核 chat_messages 表 INSERT ↔ SELECT 映射
  - [x] SubTask 10.5: 修复发现的映射不一致问题（全部合规，无需修复）

## P1: 边界清晰度审核

- [ ] Task 11: 审核 IPC 数据传递类型安全
  - [ ] SubTask 11.1: 审核 preload.ts 暴露的 API 类型定义
  - [ ] SubTask 11.2: 审核 main.ts ipcMain.handle 的参数/返回值类型
  - [ ] SubTask 11.3: 审核两者类型是否双向匹配
  - [ ] SubTask 11.4: 审核是否有 any 类型逃逸
  - [ ] SubTask 11.5: 修复发现的类型安全问题

- [ ] Task 12: 审核 Worker 消息类型守卫
  - [ ] SubTask 12.1: 审核 distill-worker-entry.ts 的 DistillResult 类型定义
  - [ ] SubTask 12.2: 审核类型守卫函数（isCharacterResult/isWorldbookResult/isStyleResult）的实现与使用
  - [ ] SubTask 12.3: 审核主进程消费 DistillResult 的位置是否使用类型守卫
  - [ ] SubTask 12.4: 修复发现的类型安全问题

- [ ] Task 13: 审核 Pinia Store 类型安全
  - [ ] SubTask 13.1: 审核 character/worldbook/style/writing/settings store 的 state 类型定义
  - [ ] SubTask 13.2: 审核 getters 返回类型
  - [ ] SubTask 13.3: 审核 actions 参数/返回值类型
  - [ ] SubTask 13.4: 修复发现的类型安全问题

- [ ] Task 14: 审核 ContextWeaver 数据输入类型
  - [ ] SubTask 14.1: 审核 WeaveContext 接口字段定义
  - [ ] SubTask 14.2: 审核所有调用 weaveContext 的位置传入的数据
  - [ ] SubTask 14.3: 审核类型是否匹配
  - [ ] SubTask 14.4: 修复发现的类型安全问题

- [ ] Task 15: 审核深度分析提取结果解析与存储链路
  - [ ] SubTask 15.1: 审核 LLM JSON 响应 → parseXxxJson → DB INSERT 的字段映射
  - [ ] SubTask 15.2: 审核字段名、类型、嵌套结构的一致性
  - [ ] SubTask 15.3: 审核可选字段的默认值处理
  - [ ] SubTask 15.4: 修复发现的映射问题

## P1: 代码健康度审核

- [x] Task 16: 审核死代码清理
  - [x] SubTask 16.1: 审核 ContextWeaver.ts 无不可达代码、无未使用常量/导入、无恒真/恒假条件
  - [x] SubTask 16.2: 审核 LLMService.ts 无不可达代码、无未使用常量/导入
  - [x] SubTask 16.3: 审核 main.ts 无不可达代码、无未使用常量/导入
  - [x] SubTask 16.4: 审核 workers/ 无不可达代码、无未使用常量/导入
  - [x] SubTask 16.5: 修复发现的死代码（全部合规，无需修复）

- [x] Task 17: 审核过时逻辑标记
  - [x] SubTask 17.1: 审核废弃的 IPC（如 character:distill）是否有 @deprecated 标记
  - [x] SubTask 17.2: 审核废弃的函数是否有 @deprecated 标记
  - [x] SubTask 17.3: 审核过渡期兼容逻辑是否有清晰注释
  - [x] SubTask 17.4: 修复发现的标记缺失（character:distill 添加 @deprecated JSDoc，normalizeAiTaskType 添加过渡期注释）

- [x] Task 18: 审核错误处理一致性
  - [x] SubTask 18.1: 审核 IPC handler 的 try-catch 覆盖
  - [x] SubTask 18.2: 审核错误返回格式统一（{success: false, error: string}）
  - [x] SubTask 18.3: 审核 Worker 错误传递机制
  - [x] SubTask 18.4: 修复发现的错误处理问题（weaver:build 错误返回添加 success: false）

- [x] Task 19: 审核默认值与回退逻辑
  - [x] SubTask 19.1: 审核所有可选字段有合理默认值
  - [x] SubTask 19.2: 审核降级路径明确（如 ConfigStore 未初始化的 try-catch）
  - [x] SubTask 19.3: 审核空值场景的回退行为合理
  - [x] SubTask 19.4: 修复发现的默认值/回退问题（全部合规，无需修复）

- [x] Task 20: 审核日志级别与内容
  - [x] SubTask 20.1: 审核 error/warn/info/log 使用恰当
  - [x] SubTask 20.2: 审核日志含上下文信息（函数名、参数摘要）
  - [x] SubTask 20.3: 审核无敏感信息泄露（API Key 等）
  - [x] SubTask 20.4: 修复发现的日志问题（全部合规，无需修复）

## P2: 文档同步度审核

- [x] Task 21: 审核约束文档与实现一致性
  - [x] SubTask 21.1: 逐条审核 project_memory 约束条款与代码实现
  - [x] SubTask 21.2: 审核代码中的关键设计决策是否记录在约束文档
  - [x] SubTask 21.3: 更新约束文档以反映实现现状（修复3处不一致+新增5条约束+更新1条约束）
  - [x] SubTask 21.4: 更新相关 spec 文档的依赖关系

## 验证

- [x] Task 22: 类型检查与测试验证
  - [x] SubTask 22.1: vue-tsc 零错误（主进程 tsconfig.electron.json + 渲染进程 tsconfig.app.json 均通过）
  - [x] SubTask 22.2: vitest 全部通过（59/59）
  - [x] SubTask 22.3: check-preload-sync 通过

# Task Dependencies
- Task 1-5（规则符合度）互相独立，可并行
- Task 6-10（逻辑一致性）互相独立，可并行
- Task 11-15（边界清晰度）互相独立，可并行
- Task 16-20（代码健康度）互相独立，可并行
- Task 21（文档同步度）依赖 Task 1-20 完成
- Task 22（验证）依赖 Task 1-21 完成
- P0 维度（Task 1-10）优先于 P1 维度（Task 11-20）
