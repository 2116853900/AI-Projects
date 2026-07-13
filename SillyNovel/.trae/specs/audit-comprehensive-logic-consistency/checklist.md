# Checklist

## 规则符合度

- [x] 裁决框架四级优先级在续写/仿写/分支/剧场四条路径中都生效
- [x] shouldInjectArbitrationFramework 在所有路径中判断条件一致
- [x] 裁决框架注入顺序为 PREAMBLE → L1 → L2_HEADER → L2 → L3_HEADER → L3 → L4_EPILOGUE
- [x] 叙事约束指纹五字段（narrativeTemperature/sentenceRhythm/endingRule/technicalMode/emotionalResonance）从 DB 到 Prompt 完整传递无丢失
- [x] 五字段空值/默认值场景有合理回退
- [x] narrativeTemperature === 0 被正确处理（>= 0 而非 > 0）
- [x] 理念传递指导层仅在 styleRole 存在 guidanceConcepts/guidanceScenes 等字段时注入
- [x] 理念传递指导层空值场景不注入
- [x] 深度分析字数限制在三个 Prompt 文件中统一应用
- [x] 三个 Prompt 文件使用【分析深度要求】标题格式（非 #）
- [x] 三个 Prompt 文件包含"上限不设"说明
- [x] P0 系统级世界书条目注入到 system 消息
- [x] P1 角色关联世界书条目注入到 user 消息
- [x] P2 关系网络世界书条目注入到 user 消息
- [x] 世界书优先级排序逻辑正确

## 边界清晰度

- [x] preload.ts 暴露的 API 与 main.ts handler 参数类型双向匹配
- [x] preload.ts 暴露的 API 与 main.ts handler 返回值类型双向匹配
- [x] 无 any 类型逃逸的 IPC 边界
- [x] distill-worker-entry.ts 定义了三个独立返回类型接口
- [x] distill-worker-entry.ts 实现了 isCharacterResult/isWorldbookResult/isStyleResult 类型守卫
- [x] 主进程消费 DistillResult 时使用类型守卫做类型安全区分
- [x] Pinia Store 的 state 类型定义完整
- [x] Pinia Store 的 getters 返回类型定义完整
- [x] Pinia Store 的 actions 参数/返回值类型定义完整
- [x] WeaveContext 接口字段定义完整
- [x] 所有调用 weaveContext 的位置传入数据类型匹配
- [x] 深度分析提取结果解析与 DB INSERT 字段映射一致
- [x] 深度分析可选字段有默认值处理

## 逻辑一致性

- [x] ai:call 和 ai:call-stream 都调用 ContextWeaver.weaveContext
- [x] 两者 AiPolisher 调用条件一致（aiLevel === 'medium' || 'heavy'）
- [x] 两者错误处理格式一致
- [x] 两者 customSystemPrefix 处理一致
- [x] 续写/仿写/分支消息构建逻辑一致
- [x] 续写/仿写/分支 LLM 调用方式一致
- [x] 续写/仿写/分支结果处理一致
- [x] 蒸馏/深度分析/对话补全 Worker 调用方式一致
- [x] 蒸馏/深度分析/对话补全 JSON 解析逻辑一致
- [x] 蒸馏/深度分析/对话补全结果存储逻辑一致
- [x] parseCharacterJson/parseWorldbookJson/parseStyleJson 重试策略一致（3 次）
- [x] 三个 parse 函数都使用 extractCompleteJsonObjects 作为最终容错
- [x] 三个 parse 函数错误日志格式一致
- [x] characters 表 INSERT ↔ SELECT ↔ characterRowToCard 映射一致
- [x] worldbook_entries 表 INSERT ↔ SELECT ↔ worldbookRowToEntry 映射一致
- [x] style_roles 表 INSERT ↔ SELECT ↔ styleRowToCard 映射一致
- [x] chat_messages 表 INSERT ↔ SELECT 映射一致

## 代码健康度

- [x] ContextWeaver.ts 无不可达代码
- [x] ContextWeaver.ts 无未使用常量/导入
- [x] ContextWeaver.ts 无恒真/恒假条件分支
- [x] LLMService.ts 无不可达代码
- [x] LLMService.ts 无未使用常量/导入
- [x] main.ts 无不可达代码
- [x] main.ts 无未使用常量/导入
- [x] workers/ 无不可达代码
- [x] workers/ 无未使用常量/导入
- [x] 废弃 IPC（character:distill）有 @deprecated 标记
- [x] 废弃函数有 @deprecated 标记
- [x] 过渡期兼容逻辑有清晰注释
- [x] 所有 IPC handler 有 try-catch 覆盖
- [x] 错误返回格式统一（{success: false, error: string}）
- [x] Worker 错误传递机制一致
- [x] 所有可选字段有合理默认值
- [x] ConfigStore 未初始化场景有 try-catch 降级
- [x] 空值场景的回退行为合理
- [x] 日志级别使用恰当（error/warn/info）
- [x] 日志含上下文信息（函数名、参数摘要）
- [x] 无敏感信息（API Key 等）泄露到日志

## 文档同步度

- [x] project_memory 约束 1（消息构建顺序）与 ContextWeaver.weaveContext 实现一致
- [x] project_memory 约束 14（character:distill IPC）与 main.ts 实现一致
- [x] 每条约束都能在代码中找到对应实现
- [x] 代码中的关键设计决策都记录在约束文档中
- [x] 相关 spec 文档的依赖关系已更新

## 验证

- [x] vue-tsc 零错误
- [x] vitest 全部通过
- [x] check-preload-sync 通过
