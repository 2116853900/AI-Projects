# Tasks

> **实现前必读**：P0-01、P0-05、P0-06、P1-12 已完成（用户确认），本 tasks 不再列入，仅在 Task 29 回归测试中验证无回归。P0-03 已有 isGenerating 保护，本 tasks 保留为确认项。

## 阶段一：S 级最高优先级新功能

- [x] Task 1: S-01 项目备份与恢复机制
  - [x] SubTask 1.1: 主进程新增 `project:export` IPC handler，查询当前项目的 characters/worldbook_entries/style_roles/chat_messages/volumes/chapters + project_meta，用 archiver 或原生 zlib 打包为 ZIP（.sillynovel），含 manuscript.md（拼接章节 content）+ 5 个 JSON 文件
  - [x] SubTask 1.2: 主进程新增 `project:import` IPC handler，接收文件路径，解压校验完整性（6 文件齐全），检查项目 ID 冲突，返回冲突状态供前端确认；确认后事务化导入（db.transaction），失败回滚
  - [x] SubTask 1.3: 前端 SettingsView 新增"导出项目"/"导入项目"按钮，调用 dialog 选目录/文件，调 IPC，显示进度；导入冲突时弹 Naive UI dialog 选择"覆盖/作为新项目"
  - [x] SubTask 1.4: 导出/导入过程 loading 状态 + 错误中文提示
  - 验证：导出后解压检查 6 文件齐全；导入新项目后角色/世界书/风格/剧场数据完整

- [x] Task 2: S-02 切换/关闭前自动保存提示（补全）
  - [x] SubTask 2.1: 主进程 main.ts 监听主窗口 `close` 事件，event.preventDefault() 后通过 IPC（如 `window:check-dirty`）向渲染进程查询 isDirty 状态
  - [x] SubTask 2.2: 渲染进程 App.vue 注册 IPC 监听，收到查询后检查 writingStore.isDirty，若 true 弹 Naive UI dialog 三选项（保存/不保存/取消），将用户选择通过 IPC 返回主进程
  - [x] SubTask 2.3: 主进程根据返回结果："保存"→ 通知渲染进程 saveCurrentChapter() 成功后销毁窗口；"不保存"→ 直接销毁窗口；"取消"→ 不销毁（已 preventDefault）
  - [x] SubTask 2.4: writing.ts 自动保存防抖间隔从当前值调整为 3000ms
  - 验证：编辑后关闭窗口弹出三选项；选"取消"窗口不关闭；选"保存"后内容持久化

- [x] Task 3: S-03 本地 LLM 推理接口（Ollama）
  - [x] SubTask 3.1: settings store 新增 localEndpoint（默认 http://localhost:11434）、localModelName、modelProvider（'cloud'|'local'）字段，SettingsView 新增"本地模型"配置区
  - [x] SubTask 3.2: LLMService.ts callLLM 增加 provider 判断分支，'local' 时使用 localEndpoint + localModelName 走 OpenAI 兼容端点（/v1/chat/completions），不发 Authorization header
  - [x] SubTask 3.3: 本地模型连接失败时捕获 fetch error，返回中文"无法连接到本地模型，请检查Ollama是否启动"
  - [x] SubTask 3.4: 本地模型时 globalSemaphore maxConcurrency 放宽至 10（配合 P1-09）
  - 验证：配置本地端点后切换到本地模型，调用 LLM 走本地端点；Ollama 未启动时显示中文错误

- [x] Task 4: S-04 AI 写作建议
  - [x] SubTask 4.1: 新增 `ai:analyze-writing` IPC handler，接收 chapterId/projectId，提取章节文本 + 激活角色卡 + 世界书条目，组装分析 Prompt（要求返回 conflicts/deviations JSON）
  - [x] SubTask 4.2: 新增 WritingSuggestionsPanel.vue 组件，含"分析当前章节"按钮 + 结果列表（conflicts/deviations 分组，每条含引用原文）
  - [x] SubTask 4.3: WriterView 右侧面板集成 WritingSuggestionsPanel，分析失败时显示"分析暂时不可用"，不影响主流程
  - [x] SubTask 4.4: 解析 LLM 返回 JSON（复用 extractCompleteJsonObjects），渲染 conflicts（description+location）和 deviations（characterName+expected+actual+location）
  - 验证：点击分析后返回结构化建议；LLM 失败时面板显示"分析暂时不可用"

## 阶段二：P0 级必须立即修复

- [x] Task 5: P0-02 对话示例补全
  - [x] SubTask 5.1: distill-worker-entry.ts 解析角色卡后检查 dialogueExamples.length < 2，若不足则通过 distill:llm-request 消息请求主进程代理发起补全请求
  - [x] SubTask 5.2: 主进程 distill:run handler 增加补全请求处理分支，使用专门 Prompt 要求生成至少 3 组对话，15s 超时（Promise.race + setTimeout）
  - [x] SubTask 5.3: 补全结果合并到角色卡 dialogueExamples；超时/失败时保留空值，标记"对话示例缺失"，记 WARN 日志，不阻断蒸馏流程
  - 验证：蒸馏结果 dialogueExamples < 2 时触发补全；补全失败时其他角色卡正常返回

- [x] Task 6: P0-03 续写竞态（确认项）
  - [x] SubTask 6.1: 确认 continueWriting 已有 `if (isGenerating.value) return` 保护（writing.ts:596）
  - [x] SubTask 6.2: 确认 generateBranches 同样有保护（writing.ts:728）
  - [x] SubTask 6.3: 确认 isGenerating 在 finally 块中重置（writing.ts:685/820）
  - [x] SubTask 6.4: 确认 UI 续写/分支按钮 disabled 绑定 isGenerating
  - 验证：Grep 确认保护点齐全；若齐全则无需改动，标记完成

- [x] Task 7: P0-04 项目切换竞态（请求版本号机制）
  - [x] SubTask 7.1: character.ts 新增 loadRequestId 模块级变量，loadCharacters 入口 `const reqId = ++loadRequestId`，请求返回后 `if (reqId !== loadRequestId) return` 丢弃过期结果
  - [x] SubTask 7.2: worldbook.ts loadEntries 同样实现请求版本号机制
  - [x] SubTask 7.3: style.ts loadStyleCards 同样实现（保持一致性）
  - 验证：快速切换项目 5 次，最终 UI 显示的是最后一次切换项目的数据

- [x] Task 8: P0-07 移除 API Key 加密（架构反转）
  - [x] SubTask 8.1: ConfigStore.ts 移除 safeStorage 导入和调用，set/setApiKey 直接明文存储
  - [x] SubTask 8.2: 应用启动时（app.whenReady）检测 config.json 中 apiKey 是否为 base64 加密格式，若是则 safeStorage.decryptString 解密后以明文重新存储（一次性迁移）
  - [x] SubTask 8.3: get/getApiKey 移除解密逻辑，直接返回明文
  - [x] SubTask 8.4: 确保 P1-14 日志过滤先于此任务或同步实施，防止明文 Key 写入日志
  - 验证：新装应用 API Key 明文存储；旧加密数据启动后自动迁移为明文；日志无 Key 明文

## 阶段三：P1 级本版本应修复（可并行）

- [x] Task 9: P1-01 世界书映射差异化
  - [x] SubTask 9.1: main.ts syncWorldbookFromCharacter 生成条目时，按标题关键词匹配：含"秘密"→ injectionPosition='author_note', priority=9；含"风格"→ 'author_note', 7；其余→ 'system', 5
  - 验证：保存角色后查询 char-wb-* 条目，秘密类条目 injectPos=author_note/priority=9

- [x] Task 10: P1-02 世界书注入状态提示
  - [x] SubTask 10.1: ContextWeaver.ts 注入完成后返回 triggeredEntries（已有）确保暴露注入条目数和名称
  - [x] SubTask 10.2: worldbook.ts 新增 lastInjectionStatus ref（{ count, names }），continueWriting 后更新
  - [x] SubTask 10.3: WriterView 右侧面板或状态栏显示注入条目数，0 条时淡色提示"本次续写未注入世界书条目"
  - 验证：续写后右侧显示注入 N 条；无触发时显示淡色提示

- [x] Task 11: P1-03 深度分析取消按钮
  - [x] SubTask 11.1: DeepAnalysisPanel.vue 新增"取消"按钮，分析开始后可见，完成/取消后隐藏
  - [x] SubTask 11.2: 新增 AbortController，分析开始时创建，点击取消调用 abort()，丢弃已接收不完整结果
  - [x] SubTask 11.3: 主进程 ai:call-stream 等支持 abort 信号（已有 abortControllers 机制，复用）
  - 验证：分析中点击取消立即停止；已接收部分结果不展示

- [x] Task 12: P1-04 风格激活按项目持久化（补全）
  - [x] SubTask 12.1: 新增数据库迁移，projects 表增加 active_style_id TEXT 列
  - [x] SubTask 12.2: 主进程新增 `style:set-active-for-project(projectId, styleId)` IPC，UPDATE projects SET active_style_id = ? WHERE id = ?
  - [x] SubTask 12.3: 主进程 `style:get-active-for-project(projectId)` IPC，返回该项目的 active_style_id
  - [x] SubTask 12.4: style.ts loadStyleCards 时按当前 projectId 读取 active_style_id 恢复选中；watch currentStyleId 时调用 set-active-for-project 持久化
  - [x] SubTask 12.5: 移除旧的全局 style:apply/style:getActive 调用（或保留兼容）
  - 验证：项目 A 选风格卡 X，切到项目 B 选风格卡 Y，切回 A 仍为 X

- [x] Task 13: P1-05 仿写空文本校验
  - [x] SubTask 13.1: EditorSurface.vue / FloatingToolbar 中 polishText 调用前检查 selectedText.trim()，空则 message.warning("请先选中要仿写的文本") 并 return
  - 验证：不选中文本点仿写，弹出提示不发送 LLM 请求

- [x] Task 14: P1-06 导入同名角色冲突提示
  - [x] SubTask 14.1: DeepAnalysisPanel.vue 导入前遍历待导入角色，与当前项目角色列表按 name 匹配
  - [x] SubTask 14.2: 冲突时弹 Naive UI dialog 列出冲突项，提供"覆盖已有/跳过重复/创建副本（重命名）"选项
  - [x] SubTask 14.3: 按选择执行对应策略：覆盖→ UPDATE 同名角色；跳过→忽略；副本→ name 加后缀 _copy 新建
  - 验证：导入同名角色弹出三选项；选择后执行正确

- [x] Task 15: P1-07 API 错误类型细化
  - [x] SubTask 15.1: LLMService.ts callLLM catch 块按 HTTP 状态码映射中文提示：401→"API Key 无效，请检查设置"；429→"请求过于频繁，请稍后重试"；5xx→"服务器异常，请稍后重试或联系服务商"；网络错误→"网络连接失败，请检查网络或 API 地址"；404→"模型名称或 API 端点错误，请检查设置"
  - 验证：配置错误 Key 调用 LLM 显示"API Key 无效"

- [x] Task 16: P1-08 LLM 截断检测提示
  - [x] SubTask 16.1: LLMService.ts 流式和非流式响应处理中检查 choices[0].finish_reason === 'length'
  - [x] SubTask 16.2: 截断时通过事件/返回值通知前端，显示黄色警告"生成内容被截断，请缩短上下文或增加 max_tokens 后重试"
  - 验证：小 max_tokens 调用续写，显示截断黄色警告

- [x] Task 17: P1-09 统一 LLM 并发控制
  - [x] SubTask 17.1: 新建或扩展 apiService.ts，导出单例 globalSemaphore（maxConcurrency=6，本地模型时 10）
  - [x] SubTask 17.2: continueWriting/polishText/深度分析各段/剧场 sendMessage/蒸馏 Worker 的 requestLlm 路径，fetch 前 acquire，finally 中 release
  - 验证：Grep 确认所有 LLM fetch 路径含 acquire/release；并发 6 时不超限

- [x] Task 18: P1-10 磁盘空间不足友好提示
  - [x] SubTask 18.1: Logger.ts、main.ts DB 写入、fs.writeFile 捕获 ENOSPC 错误码
  - [x] SubTask 18.2: 转中文"磁盘空间不足，请清理磁盘后重试"，阻止后续写入
  - 验证：模拟 ENOSPC（或代码审查确认 catch 逻辑）

- [x] Task 19: P1-11 批量导入失败反馈
  - [x] SubTask 19.1: DeepAnalysisPanel.vue 导入逻辑改为逐项独立保存，收集 { success, name, error }
  - [x] SubTask 19.2: 完成后弹 Naive UI dialog 摘要："成功导入 X 项，失败 Y 项"，失败项列名称+原因
  - 验证：导入部分失败时弹摘要对话框

- [x] Task 20: P1-13 发布版禁用 DevTools
  - [x] SubTask 20.1: main.ts BrowserWindow 创建配置中，`webPreferences.devTools = !app.isPackaged`
  - [x] SubTask 20.2: 禁用相应菜单项（如有）
  - 验证：打包版 F12/Ctrl+Shift+I 无法打开 DevTools；开发版正常

- [x] Task 21: P1-14 日志过滤敏感信息
  - [x] SubTask 21.1: Logger.ts 各方法增加 sanitize 函数：正则替换 sk-[A-Za-z0-9]+ → ***；超 500 字符截断加 ...[truncated]
  - [x] SubTask 21.2: 应用到 info/warn/error/debug 所有日志输出路径
  - 验证：日志含 sk-xxx 时显示 ***；长消息截断

- [x] Task 22: P1-15 IPC 错误处理中间件
  - [x] SubTask 22.1: 新建 electron-main/ipc-utils.ts，导出 withErrorHandler(handler) 高阶函数，自动 try-catch，记日志，返回 { success: false, error: '中文提示', code: 'ERROR_CODE' }
  - [x] SubTask 22.2: 逐步包裹现有 IPC handler（优先包裹有 throw 风险的；本任务包裹至少 10 个核心 handler，不要求一次性全量）
  - 验证：包裹的 handler 异常时返回标准错误对象，前端展示 error 字段

- [x] Task 23: P1-16 关键数据转换单元测试
  - [x] SubTask 23.1: 安装 vitest（devDependency），package.json 新增 "test": "vitest run"
  - [x] SubTask 23.2: 创建 src/__tests__/characterCardToRow.test.ts，测试字段映射（含 7 深度字段），覆盖正常/旧数据/null/空字符串
  - [x] SubTask 23.3: 创建 src/__tests__/normalizeChar.test.ts，测试 DB 行→角色卡反序列化，新旧格式兼容
  - [x] SubTask 23.4: 创建 src/__tests__/parseCharacterJson.test.ts，测试 LLM JSON 解析容错（截断/嵌套/非法）
  - 验证：npm test 全部通过

## 阶段四：最终验证

- [x] Task 24: 构建验证（npm run build = vue-tsc + vite build）零错误
- [x] Task 25: 测试验证（npm test）全部通过
- [x] Task 26: 打包验证（npm run repack）成功 + 启动无错误
- [x] Task 27: 核心闭环测试：新建项目 → 蒸馏角色（验证对话示例补全）→ 保存（深度字段）→ 续写（风格激活/项目切换竞态）→ 剧场推演 → 插入正文 → 切换项目（数据隔离+未保存提示）→ 导出/导入项目
- [x] Task 28: 回归测试：确认本轮修复项均正常，且已完成的 P0-01、P0-05、P0-06、P1-12 无回归
- [x] Task 29: 更新 project_memory.md（反转"API Key must be encrypted"硬约束为明文存储）

# Task Dependencies
- [Task 8 P0-07] 应先于或同步于 [Task 21 P1-14] 实施（移除加密后需日志过滤防泄露）
- [Task 17 P1-09] 是 [Task 3 S-03] 本地模型并发放宽的前提
- [Task 22 P1-15] 可贯穿全程逐步包裹，不阻塞其他任务
- 阶段一（S 级）→ 阶段二（P0）→ 阶段三（P1 可并行）→ 阶段四（验证）顺序执行
- 阶段三内 Task 9-23 互不依赖，可并行
- [Task 23 P1-16] 测试目标函数若被 [Task 5/12] 修改，需在修改后编写测试
