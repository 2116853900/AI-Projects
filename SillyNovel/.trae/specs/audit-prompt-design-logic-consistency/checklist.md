# Checklist

## 代码修复验证

### Task 1: ai:call L3 调用一致性
- [x] `main.ts` 的 `ai:call` handler 中 `aiPolisher.polish` 调用被 `if (aiLevel === 'medium' || aiLevel === 'heavy')` 包裹
- [x] `ai:call` 和 `ai:call-stream` 两个入口的 L3 调用逻辑一致（都仅在 medium/heavy 时调用）
- [x] `ai:call` 在 aiLevel='off' 或 'light' 时不调用 AiPolisher

### Task 2: distill-worker-entry.ts 类型守卫
- [x] 定义了 CharacterDistillResponse / WorldbookDistillResponse / StyleDistillResponse 三个独立接口
- [x] 实现了 isCharacterResult / isWorldbookResult / isStyleResult 三个类型守卫函数
- [x] 类型守卫函数使用 `r is CharacterCard[]` 等谓词返回类型
- [x] 接口和函数带 export 关键字，可供主进程使用

### Task 3: parseStyleJson 容错重试
- [x] `parseStyleJson` 有 3 次重试逻辑（直接解析 → 移除markdown → extractCompleteJsonObjects）
- [x] 第三次重试使用 `extractCompleteJsonObjects` 函数
- [x] 失败时日志记录"已重试 3 次"
- [x] 与 parseCharacterJson/parseWorldbookJson 的重试逻辑一致

## 死代码清理验证

### Task 4: Token 二次截断死代码
- [x] `ContextWeaver.ts` 中二次截断代码块已删除
- [x] 未使用的 `MIN_HISTORY_ITEMS` 常量定义已删除
- [x] `MAX_HISTORY_ITEMS` 常量保留（仍在第一次截断中使用）
- [x] 删除后 vue-tsc 零错误
- [x] vitest 全部通过（ContextWeaver.test.ts 4/4）

## 约束同步验证

### Task 5: project_memory 更新
- [x] 约束 1 已更新为反映裁决框架引入后的实际消息构建顺序
- [x] 约束 14 已更新为"character:distill 标记废弃并转发，过渡期保留"
- [x] project_memory.md 其他约束未被意外修改

## 构建验证

### Task 6: 类型检查与测试
- [x] vue-tsc 零错误
- [x] vitest 全部通过（59/59）
- [x] check-preload-sync 通过

## 审核确认合规项（无需修改，仅记录）

- [x] 约束 2：{{char:XX}} 占位符使用 regex /\{\{char:(.+?)\}\}/g 替换
- [x] 约束 3：totalTokens > 32000 时截断保留最新 20 条消息（10 轮）
- [x] 约束 4：蒸馏场景 maxTokens = 8192（main.ts:2322）
- [x] 约束 5：OpenAI API body 含 max_tokens；Anthropic 用 config.maxTokens || 4096
- [x] 约束 6：extractCompleteJsonObjects 存在；parseCharacterJson/parseWorldbookJson 有 3 次重试
- [x] 约束 7：ContextWeaverOutput 返回 { messages, triggeredEntries, estimatedTokens }
- [x] 约束 9：无旧蒸馏 Prompt 残留
- [x] 约束 10：StyleAnalyzer 使用 DEEP_STYLE_EXTRACT_PROMPT，命名统一
- [x] 约束 11：L2 logs 记录 frequency_penalty/presence_penalty
- [x] 约束 12：Worker 通过 parentPort 请求主进程代理 LLM 调用
- [x] Prompt 字段名不匹配有归一化函数兜底（normalizeDialogueExamples/normalizeWorldbookEntries）
- [x] few-shot 示例 2 个角色（1主角+1次要）已足够展示字段格式
