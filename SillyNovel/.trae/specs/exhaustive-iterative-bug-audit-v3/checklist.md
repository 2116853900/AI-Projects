# Checklist

## 第一轮：13 维度审计检查点

### Task 1: 类型系统一致性
- [ ] NarrativeConstraint / StructuralStyle / AuthorFingerprint 接口字段在 DB Row ↔ IPC ↔ Store ↔ UI 全链路类型一致
- [ ] 无 any 类型绕过类型检查的关键路径（worker 入口、IPC handler 返回值除外）
- [ ] vue-tsc -b --force 零错误

### Task 2: LLM 交互路径完整性
- [ ] continueWriting 的 styleRole 传递 narrativeConstraint
- [ ] theater.send 的 styleRole 传递四层指纹（structuralStyle + authorFingerprint + narrativeConstraint）
- [ ] polishText 的 styleCard 深拷贝包含 narrativeConstraint
- [ ] generateBranches / formatText 的 styleRole: undefined 有注释说明设计意图
- [ ] distill worker 不直接调用 LLM
- [ ] style:analyze / style:generate-from-text IPC 返回 narrativeConstraint

### Task 3: ContextWeaver 注入逻辑
- [ ] 注入顺序：全局指令→L1→L2→L3→L4→世界书→角色卡
- [ ] getNarrativeConstraint 兼容 narrativeConstraintJson 和 narrativeConstraint 两种形式
- [ ] buildNarrativeConstraintSection 五字段全"不适用"返回空串
- [ ] totalTokens > 32000 截断逻辑有效（保留最新 10 轮）
- [ ] {{char:XX}} 占位符使用 regex /\{\{char:(.+?)\}\}/g 替换

### Task 4: 数据库读写一致性
- [ ] migration 011 创建 narrative_constraint_json 列
- [ ] 4 处 INSERT INTO style_roles 包含 narrative_constraint_json 字段
- [ ] styleCardToRow 序列化 narrativeConstraint 为 JSON 字符串
- [ ] styleRowToCard 反序列化 narrative_constraint_json 为对象
- [ ] 空值存 NULL，非空值存 JSON 字符串
- [ ] characters/worldbook/projects/chapters/style_cards DELETE 全部软删除
- [ ] 所有 SELECT 查询包含 WHERE is_deleted = 0
- [ ] volumes 表 INSERT 不含 is_deleted

### Task 5: IPC 处理完整性
- [ ] style:* / theater:* / ai:* / chapter:* / character:* / worldbook:* IPC handler 全部含 try-catch
- [ ] catch 块记录 logger 日志
- [ ] 错误返回使用中文提示
- [ ] preload.ts 与 preload.cjs 的 IPC 暴露一致

### Task 6: 前端 UI 与 design tokens 合规
- [ ] 无硬编码颜色值（#xxx / rgb / rgba）
- [ ] 无遗留的 max-height: 40vh 限制 textarea 高度
- [ ] 2K 分辨率媒体查询存在且字号调整合规（10→11, 11→12, 12→13, 13→14, 16→18, 20→22, 22→24）
- [ ] titlebar 背景使用 --bg-base-default

### Task 7: 错误处理与日志
- [ ] 所有 IPC handler 含 try-catch
- [ ] 所有 API 调用含 try-catch
- [ ] 所有数据库操作含 try-catch
- [ ] 错误提示中文，不暴露技术栈

### Task 8: 事件监听器泄漏
- [ ] 所有 onMounted 注册的事件监听器在 onUnmounted 中移除
- [ ] 推荐使用 AbortController 统一管理
- [ ] 防抖/节流定时器在 onUnmounted 中清理

### Task 9: 并发竞态保护
- [ ] writing.ts 的 loadRequestId / continueWritingToken / polishToken / formatToken 有效
- [ ] theater.ts 的 loadRequestId / sendMessageToken 有效
- [ ] 过期请求回调静默丢弃
- [ ] finally 块检查 token 一致性后重置 isGenerating

### Task 10: Vue 响应式与 IPC 序列化
- [ ] 所有跨 IPC 传递的 Vue reactive 对象使用 JSON.parse(JSON.stringify()) 深拷贝
- [ ] styleRole / styleCard / sendParams / input 参数全部深拷贝

### Task 11: project_memory 硬约束合规
- [ ] ContextWeaver 处理顺序：system (全局指令→系统世界书→角色卡) → user (场景→author_note 世界书→历史→用户输入)
- [ ] {{char:XX}} 替换使用 regex /\{\{char:(.+?)\}\}/g
- [ ] totalTokens > 32000 截断保留最新 10 轮
- [ ] OpenAI 兼容端点 /v1/chat/completions SSE 流式
- [ ] 默认端点 https://api.deepseek.com/v1，模型 deepseek-v4-flash
- [ ] 信号量并发 maxConcurrency=3, Semaphore max=3/2
- [ ] ContextWeaverOutput 返回 { messages, triggeredEntries, estimatedTokens }
- [ ] callStream taskId 过滤使用 async preload
- [ ] AiTaskType 统一（continue-write/rewrite/ask-character/chat/generate/distill）
- [ ] theater 模式统一（ask/god）
- [ ] ChatMessage.role 与 DB schema 一致
- [ ] IPC 实现完整：character:load/create/update-field/distill/save-dialogue-example
- [ ] IPC 实现完整：chapter:load/close
- [ ] IPC 实现完整：search:open/query
- [ ] IPC 实现完整：shortcut:register/unregister
- [ ] IPC 实现完整：worldbook:load-entry/create-entry/extract-from-text/export
- [ ] IPC 实现完整：log:write, app:get-user-data-path
- [ ] IPC 实现完整：project:switch/create/open/delete
- [ ] IPC 实现完整：trash:list/restore
- [ ] characters.role CHECK 约束 ('protagonist','supporting','antagonist')
- [ ] callStream 等待流式完成后再 resolve
- [ ] theater.insertToEditor 修复 'y is not a function' 错误
- [ ] export.errorReport 生成 ZIP 文件
- [ ] continueWriting 有可选 cursorContext 参数
- [ ] 续写后 {{char:XX}} 自动从 editorContent 移除
- [ ] L3 post-processing 在 ai:call-stream handler 中调用
- [ ] L2 参数链接 humanityLevel
- [ ] Naive UI 组件包裹在 n-message-provider/n-dialog-provider
- [ ] Worldbook store loadEntries 必须接收 projectId
- [ ] better-sqlite3 使用 prebuild-install Electron 31 (ABI 125)
- [ ] 蒸馏场景 maxTokens = 8192
- [ ] OpenAI 兼容 API body 包含 max_tokens

### Task 12: Prompt 完整性
- [ ] deep-style-extract.ts 第四层字段定义与 NarrativeConstraint 接口中文键一致
- [ ] 黄金标准示例 5 字段值具体可操作
- [ ] 强制要求清单包含"narrativeConstraint 5 字段全部必填"
- [ ] StyleAnalyzer 解析逻辑与 Prompt 输出 schema 一致

### Task 13: 跨功能交互验证
- [ ] 续写流程注入叙事约束（system 消息含【叙事约束·你必须严格遵守的克制边界】块）
- [ ] 剧场模式注入三层+四层指纹
- [ ] 仿写保留叙事约束（深拷贝 styleCard 包含 narrativeConstraint）
- [ ] 风格检测防抖 500ms 重新扫描
- [ ] 风格检测忽略状态在新一轮扫描中保留
- [ ] 风格检测点击问题项滚动编辑器到对应位置
- [ ] 风格检测点击修改按钮选中违规文本
- [ ] 深度分析后 styleStore.currentStyle.narrativeConstraint 已更新
- [ ] hasConstraint 正确判断字段有效性
- [ ] generateRules 生成对应检测规则
- [ ] callStream taskId 过滤逻辑正确

## 第二轮：迭代回归验证

### Task 14: 第一轮修复回归验证
- [x] vue-tsc -b --force 零错误 ✓
- [x] vite build 零错误 ✓
- [x] vitest 全部通过（59/59）✓
- [x] check-preload-sync 通过 ✓
- [x] 重新执行关键检查点，确认无回归 ✓

### Task 15: 第二轮穷尽审计（5 轮迭代）
- [x] 第二轮审计：发现 2 个新问题（character:create role + project:import SELECT is_deleted）→ 已修复
- [x] 第三轮审计：发现 1 个新问题（saveCharacter role）→ 已修复
- [x] 第四轮审计：发现 1 个新问题（project:import-confirm role）→ 已修复
- [x] 第五轮审计：零新问题 ✅ 全项目 characters.role 写入路径校验闭环
- [x] 审计完成：共 5 轮迭代，修复 15 个问题，最终零新问题
