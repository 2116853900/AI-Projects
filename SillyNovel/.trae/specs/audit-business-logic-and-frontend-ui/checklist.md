# SillyNovel 业务逻辑与前端 UI 审计 Checklist

## 阶段一：证据收集

- [x] 已列出所有 `v-show=` 使用位置（2 处：ChapterTree.vue:68、WriterView.vue:11），并对比 `v-if=` 检查混用情况
- [x] 已列出所有 `v-for=` 使用位置（43 处），逐一确认 `:key` 是否存在及是否使用 index 作 key
- [x] 已列出所有 `watch(...{ deep: true })` 与 `watch(...{ immediate: true })` 使用位置
- [x] 已列出所有 `!` 非空断言使用位置并评估安全性（WorldbookView.vue 6 处）
- [x] 已列出所有 computed setter，确认是否修改 store state（WorldbookView 多处直接修改 store.currentEntry）

## 阶段二：六维度审计

### 维度 1：项目上下文绑定

- [x] writing.ts 在 currentProjectId 变化时正确调用 abortInFlightRequests 中止在途请求（loadProject line 461）
- [x] writing.ts loadProject 重置编辑器状态（currentChapterId/editorContent/activeChapter line 470-474）
- [x] theater.ts refreshForProject 清空旧消息并加载新项目历史
- [x] theater.ts sendMessage 使用 token 防竞态
- [x] character.ts loadCharacters 使用 loadRequestId 防竞态
- [x] character.ts saveDistillResults 正确补全 projectId（从前端 writingStore.currentProjectId，line 167-171）
- [x] worldbook.ts loadEntries 强制要求 projectId，缺失时返回空数组
- [x] style.ts watch(currentStyleId) 在首次加载时也触发持久化写入（已知风险）
- [x] settings.ts 不受项目切换影响（设计如此）

### 维度 2：LLM 调用链路

- [x] callLLM 入口正确分发到 callLocalAPI / callAnthropicAPI / callAPISync / callAPIStream（line 79-116）
- [x] SSE 解析覆盖空 chunk / [DONE] / JSON.parse 失败 / 网络中断（line 280-372）
- [x] OpenAI 429 重试 MAX_RETRIES=3 次（line 432-440）
- [x] Anthropic 也有完整重试逻辑（line 774-851，与 OpenAI 对称）
- [x] 截断检测覆盖 OpenAI finish_reason=length 与 Anthropic stop_reason=max_tokens
- [x] 超时与取消使用 AbortSignal.timeout + AbortSignal.any（line 537-541）
- [x] callAPIStream 中 fullText 作用域与外层 catch 引用关系正确（line 535 在 while 内声明）

### 维度 3：蒸馏流程

- [x] DistillWorker.ts 正确监听 exit/error/message 事件
- [x] Worker exit 时通过 rejectPending 拒绝 pending Promise
- [x] activeDistillWorker 单例防止并发蒸馏（main.ts line 2050）
- [x] executeDistill 从 lastOpenedProjectId 读取项目 ID（line 2056，与前端 currentProjectId 可能不一致）
- [x] 蒸馏结果不直接写入 DB（由前端 saveDistillResults 写入，projectId 由前端补全）
- [x] distill-worker-entry.ts process.exit 后 pending 监听器可能未清理
- [x] distill:cancel IPC 与 Worker terminate 语义正确

### 维度 4：前端 UI

- [x] 所有 v-for 都有 :key
- [x] 使用 index 作 key 的位置已识别（FieldGroup/ControlsWrapper history/AppStatusBar）
- [x] watch immediate/deep 使用合理（CharacterWorkshop/StyleLabView/TheaterView/WorldbookView/DetailPanel）
- [x] computed setter 副作用已识别（WorldbookView 修改 store.currentEntry）
- [x] props 类型校验与默认值完整
- [x] `!` 非空断言使用已识别（WorldbookView onAddKeyword 中的 `store.currentEntry!`）

### 维度 5：导入导出

- [x] project:export 打包 8 个文件（含 manuscript/characters/character_fields/character_relations/worldbook/styles/theater/project_meta）
- [x] project:import 仅校验 6 个必需文件（character_fields/relations 为可选）
- [x] project:import-confirm 支持 overwrite/new 两种策略
- [x] overwrite 策略先软删除再 INSERT OR REPLACE
- [x] new 策略 ID 重映射逻辑完整（含孤立关系跳过 line 3920）
- [x] 全部读入内存（zipBuffer = fs.readFileSync line 3619/3666），大文件可能内存压力
- [x] 导入事务化与回滚机制（db.transaction line 3719）

### 维度 6：错误处理一致性

- [x] withErrorHandler 返回 `{ success, error, code }` 格式（ipc-utils.ts line 36）
- [x] 部分 handler 内部还有 try-catch 返回 `{ success, error }`（无 code，如 project:export line 3602-3608）
- [x] 前端 IPC 错误处理三种模式分布已识别（console.error / message.error / throw）
- [x] withErrorHandler 覆盖全部 86 个 ipcMain.handle/on
- [x] logger 中 API Key 过滤（sk- 开头替换为 ***）
- [x] logger 日志截断（>500 字符 + ...[truncated]）

## 阶段三：报告输出

- [x] 六维度问题清单已按 CRITICAL/HIGH/MEDIUM/LOW 排序
- [x] 每个问题含具体文件路径 + 行号 + 描述 + 评级 + 建议
- [x] 综合结论与修复优先级建议已输出
- [x] 报告内嵌在最终回复中（不创建 .md 文件）
- [x] 报告语言为中文
