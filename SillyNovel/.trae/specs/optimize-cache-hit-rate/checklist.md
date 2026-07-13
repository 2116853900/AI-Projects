# Checklist

## 排序规则验证
- [ ] `sortWorldbook` 函数比较逻辑为：priority 降序（p0→p1→p2）+ title 字母序升序
- [ ] `sortWorldbook` 不再使用 `updatedAt` 作为排序键
- [ ] 新增 `sortCharacters` 函数，按 `character.id` 字母序升序
- [ ] `weaveContext` 中对 `safeActiveCharacters` 调用了 `sortCharacters`
- [ ] 排序使用 `localeCompare` 而非 `<`/`>` 操作符（确保 Unicode 正确性）

## system 消息拼接顺序验证
- [ ] `systemParts` 的 push 顺序为：全局指令 → L1指令 → 风格卡描述 → system世界书 → 角色卡
- [ ] L1指令在 `aiLevel='off'` 时为空字符串（不 push 空内容或 push 后不影响拼接）
- [ ] 风格卡描述仅在 `styleRole.description` 非空时 push
- [ ] system 世界书条目使用 `sortWorldbook` 排序后依次 push
- [ ] 角色卡信息使用 `sortCharacters` 排序后依次 push

## user 消息拼接逻辑验证
- [ ] 当前 user 消息内容拼接顺序为：场景状态 → author_note世界书条目 → userInput
- [ ] 场景状态格式为 `【当前场景】章节：{chapter}，地点：{location}，在场角色：{characters}，模式：{mode}`
- [ ] author_note 世界书条目格式为 `【作者提醒：{title}】{content}`
- [ ] author_note 世界书条目使用 `sortWorldbook` 排序
- [ ] 历史消息不再拼接到 user 消息内部，作为独立 messages 数组元素追加
- [ ] 最终 messages 数组结构为：system → 历史消息（原样）→ 当前 user 消息
- [ ] 历史消息保持原始 role 和 content，不重新拼接

## 缓存命中率日志验证
- [ ] `LLMService` 新增 `logCacheHitRate` 私有方法
- [ ] `logCacheHitRate` 解析 `usage.prompt_cache_hit_tokens` 和 `usage.prompt_cache_miss_tokens`
- [ ] `logCacheHitRate` 计算命中率并记录 INFO 日志，格式为 `缓存命中率: {rate}% (命中{hit}/{total} tokens)`
- [ ] `logCacheHitRate` 在 `usage` 或 `prompt_cache_hit_tokens` 不存在时静默跳过（不报错）
- [ ] `callAPISync` 在解析响应后调用 `logCacheHitRate(data.usage)`
- [ ] `callAPIStream` 在 `[DONE]` 前解析含 `usage` 的 SSE 事件并调用 `logCacheHitRate`
- [ ] `callAnthropicAPI` 非流式分支在解析响应后调用 `logCacheHitRate(data.usage)`

## 动态内容污染排查
- [ ] `GLOBAL_DIRECTIVE` 是固定文本常量，不含时间戳/日期
- [ ] `L1_DIRECTIVES` 是固定文本块，按 `aiLevel` 选择后不变
- [ ] `styleRole.description` 在会话期间不重新读取（激活时缓存）
- [ ] 不使用 `Object.keys()` 或 `for...in` 遍历对象来构造消息内容

## 功能兼容性验证
- [ ] 蒸馏角色不注入世界书/角色卡（保持隔离）
- [ ] 续写/仿写/剧场推演的功能行为完全不变
- [ ] 去 AI 味引擎 L1/L2/L3 仍按现有逻辑工作
- [ ] 世界书触发匹配仍正常运作
- [ ] `ContextWeaverInput` 和 `ContextWeaverOutput` 接口签名未改变

## 构建与回归验证
- [ ] `npm run build`（vue-tsc + vite build）零错误通过
- [ ] `npm run repack` 重新打包成功
- [ ] 连续两次相同上下文续写，system 消息字节完全一致
- [ ] 连续 5 轮续写后日志显示缓存命中率 ≥ 85%
- [ ] 三轮工作流回归测试 40 步全部通过
