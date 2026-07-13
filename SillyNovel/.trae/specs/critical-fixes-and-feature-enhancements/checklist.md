# Checklist

> **实现前必读**：P0-01、P0-05、P0-06、P1-12 已完成（用户确认），本 checklist 不再列入新实现验证，仅在阶段四"回归测试"中验证无回归。P0-03 为确认项（已有 isGenerating 保护），仅确认保护充分。

## 阶段一：S 级新功能验证

### S-01 项目备份与恢复
- [x] project:export IPC handler 存在，打包 6 文件（manuscript.md + characters.json + worldbook.json + styles.json + theater.json + project_meta.json）为 .sillynovel（ZIP）
- [x] project:import IPC handler 存在，解压校验完整性（6 文件齐全），检查项目 ID 冲突返回冲突状态
- [x] SettingsView（或项目管理界面）有"导出项目"/"导入项目"按钮
- [x] 导入 ID 冲突时弹 Naive UI dialog 选择"覆盖已有项目"/"作为新项目导入"
- [x] 导出/导入有进度提示和中文错误提示
- [x] 导入逻辑事务化（db.transaction），失败回滚所有更改
- [x] 验证：导出解压后 6 文件齐全；导入新项目后角色/世界书/风格/剧场数据完整

### S-02 切换/关闭前提示（补全）
- [x] 主进程 main.ts 监听主窗口 `close` 事件，event.preventDefault() 后通过 IPC（如 `window:check-dirty`）向渲染进程查询 isDirty
- [x] 渲染进程 App.vue 注册 IPC 监听，收到查询后检查 writingStore.isDirty，若 true 弹 Naive UI dialog 三选项（保存/不保存/取消）
- [x] 用户选择通过 IPC 返回主进程："保存"→ 通知渲染进程 saveCurrentChapter() 成功后销毁窗口；"不保存"→ 直接销毁窗口；"取消"→ 不销毁（已 preventDefault）
- [x] writing.ts 自动保存防抖间隔调整为 3000ms（从当前 5s）
- [x] 验证：编辑后关闭窗口弹出三选项；选"取消"窗口不关闭；选"保存"后内容持久化

### S-03 本地 LLM 推理接口（Ollama）
- [x] settings store 新增 localEndpoint（默认 http://localhost:11434）、localModelName、modelProvider（'cloud'|'local'）字段
- [x] SettingsView 有"本地模型"配置区（端点+模型名输入框）
- [x] LLMService.callLLM 有 provider 判断分支，'local' 时使用 localEndpoint + localModelName 走 OpenAI 兼容端点（/v1/chat/completions），不发 Authorization header
- [x] 本地模型连接失败时显示中文"无法连接到本地模型，请检查Ollama是否启动"
- [x] 本地模型时 globalSemaphore maxConcurrency 放宽至 10（配合 P1-09）
- [x] "模型选择"下拉菜单含本地模型选项
- [x] 验证：切换本地模型后调用走本地端点；Ollama 未启动时显示中文错误

### S-04 AI 写作建议
- [x] ai:analyze-writing IPC handler 存在，提取章节文本 + 激活角色卡（含人设和对话示例）+ 世界书条目，组装分析 Prompt
- [x] Prompt 要求 LLM 返回结构化 JSON：conflicts（description+location）+ deviations（characterName+expected+actual+location）
- [x] WritingSuggestionsPanel.vue 组件存在，含"分析当前章节"按钮 + 结果列表
- [x] WriterView 右侧面板集成 WritingSuggestionsPanel
- [x] 返回 JSON 正确解析渲染（复用 extractCompleteJsonObjects）
- [x] 每条建议下显示引用原文片段（引用块）
- [x] 分析失败时显示"分析暂时不可用"，不阻断主写作流程
- [x] 验证：点击分析返回结构化建议列表；LLM 失败时面板显示降级提示

## 阶段二：P0 级修复验证

### P0-02 对话示例补全
- [x] distill-worker-entry.ts 解析角色卡后检查 dialogueExamples.length < 2
- [x] 不足时通过 distill:llm-request 消息请求主进程代理发起补全请求（Worker 不直接调 LLM）
- [x] 主进程 distill:run handler 增加补全请求分支，使用专门 Prompt 生成至少 3 组对话
- [x] 补全请求 15s 超时保护（Promise.race + setTimeout）
- [x] 补全结果合并到角色卡 dialogueExamples
- [x] 超时/失败时不阻断蒸馏流程，保留空值，标记"对话示例缺失"，记 WARN 日志
- [x] 验证：dialogueExamples < 2 触发补全；补全失败时其他角色卡正常返回

### P0-03 续写竞态（确认项，已有保护）
- [x] 确认 continueWriting 入口有 `if (isGenerating.value) return` 保护（writing.ts:596）
- [x] 确认 generateBranches 同样有保护（writing.ts:728）
- [x] 确认 isGenerating 在 finally 块中正确重置（writing.ts:685/820）
- [x] 确认 UI 续写/分支按钮 disabled 绑定 isGenerating
- [x] 验证：Grep 确认保护点齐全；若齐全则无需改动，标记完成

### P0-04 项目切换竞态（请求版本号机制）
- [x] character.ts 有 loadRequestId 模块级变量，loadCharacters 入口 `const reqId = ++loadRequestId`，请求返回后比较丢弃过期结果
- [x] worldbook.ts loadEntries 同样实现请求版本号机制
- [x] style.ts loadStyleCards 同样实现（保持一致性）
- [x] 验证：快速切换项目 5 次，最终 UI 显示的是最后一次切换项目的数据

### P0-07 移除 API Key 加密（架构反转）
- [x] ConfigStore.ts 移除 safeStorage 导入和调用，set/setApiKey 直接明文存储
- [x] 应用启动时（app.whenReady）检测 config.json 中 apiKey 是否为旧版加密格式，若是则 safeStorage.decryptString 解密后以明文重新存储（一次性迁移）
- [x] get/getApiKey 移除解密逻辑，直接返回明文
- [x] 确保 P1-14 日志过滤已生效，防止明文 Key 写入日志
- [x] 验证：新装应用 API Key 明文存储；旧加密数据启动后自动迁移为明文；日志无 Key 明文

## 阶段三：P1 级修复验证

### P1-01 世界书映射差异化
- [x] syncWorldbookFromCharacter 生成条目时按标题关键词差异化：含"秘密"→ injectionPosition='author_note'/priority=9；含"风格"→ 'author_note'/7；其余→ 'system'/5
- [x] 验证：保存角色后查询 char-wb-* 条目，秘密类条目 injectPos=author_note/priority=9

### P1-02 世界书注入状态提示
- [x] ContextWeaver.ts 注入完成后返回 triggeredEntries（含注入条目数和名称列表）
- [x] worldbook store 新增 lastInjectionStatus ref（{ count, names }），continueWriting 后更新
- [x] 右侧面板或状态栏显示本次续写注入条目数，0 条时淡色提示"本次续写未注入世界书条目"
- [x] 验证：续写后右侧显示注入 N 条；无触发时显示淡色提示

### P1-03 深度分析取消按钮
- [x] DeepAnalysisPanel.vue 新增"取消"按钮，分析开始后可见，完成/取消后隐藏
- [x] 新增 AbortController，分析开始时创建，点击取消调用 abort()
- [x] 主进程 ai:call-stream 等支持 abort 信号（复用现有 abortControllers 机制）
- [x] 已接收不完整结果被丢弃
- [x] 验证：分析中点击取消立即停止；已接收部分结果不展示

### P1-04 风格激活按项目持久化（补全）
- [x] 新增数据库迁移，projects 表增加 active_style_id TEXT 列
- [x] 主进程新增 style:set-active-for-project(projectId, styleId) IPC
- [x] 主进程新增 style:get-active-for-project(projectId) IPC
- [x] style.ts loadStyleCards 时按当前 projectId 读取 active_style_id 恢复选中
- [x] watch currentStyleId 时调用 set-active-for-project 持久化
- [x] 验证：项目 A 选风格卡 X，切到项目 B 选 Y，切回 A 仍为 X

### P1-05 仿写空文本前端校验
- [x] polishText 调用前检查 selectedText.trim() 非空（右键菜单和工具栏按钮两处）
- [x] 空时 message.warning("请先选中要仿写的文本") 并 return，不发送 LLM 请求
- [x] 验证：不选中文本点仿写，弹出提示不发送 LLM 请求

### P1-06 导入同名角色冲突提示
- [x] DeepAnalysisPanel.vue 导入前遍历待导入角色，与当前项目角色列表按 name 匹配
- [x] 冲突时弹 Naive UI dialog 列出冲突项，提供"覆盖已有"/"跳过重复"/"创建副本（重命名）"三选项
- [x] 各策略执行正确：覆盖→ UPDATE 同名角色；跳过→忽略；副本→ name 加后缀 _copy 新建
- [x] 验证：导入同名角色弹出三选项；选择后执行正确

### P1-07 API 错误类型细化
- [x] LLMService.ts callLLM catch 块按 HTTP 状态码映射中文提示
- [x] 401→"API Key 无效，请检查设置"
- [x] 429→"请求过于频繁，请稍后重试"
- [x] 5xx→"服务器异常，请稍后重试或联系服务商"
- [x] 网络错误→"网络连接失败，请检查网络或 API 地址"
- [x] 404→"模型名称或 API 端点错误，请检查设置"
- [x] 验证：配置错误 Key 调用 LLM 显示"API Key 无效"

### P1-08 LLM 截断检测提示
- [x] LLMService.ts 流式和非流式响应处理中检查 choices[0].finish_reason === 'length'
- [x] 截断时通过事件/返回值通知前端，显示黄色警告"生成内容被截断，请缩短上下文或增加 max_tokens 后重试"
- [x] 记录日志
- [x] 验证：小 max_tokens 调用续写，显示截断黄色警告

### P1-09 统一 LLM 并发控制
- [x] apiService.ts 导出单例 globalSemaphore（maxConcurrency=6，本地模型时 10，可通过配置覆盖）
- [x] continueWriting 路径 fetch 前 acquire，finally 中 release
- [x] polishText 路径同样 acquire/release
- [x] 深度分析各段请求路径同样
- [x] 剧场 sendMessage 路径同样
- [x] 蒸馏 Worker requestLlm 路径同样
- [x] 验证：Grep 确认所有 LLM fetch 路径含 acquire/release；并发 6 时不超限

### P1-10 磁盘空间不足友好提示
- [x] Logger.ts 各方法捕获 ENOSPC 错误码
- [x] main.ts DB 写入操作捕获 ENOSPC
- [x] fs.writeFile 等文件保存操作捕获 ENOSPC
- [x] 转中文"磁盘空间不足，请清理磁盘后重试"，阻止后续写入避免数据损坏
- [x] 验证：代码审查确认 catch 逻辑（或模拟 ENOSPC）

### P1-11 批量导入失败反馈
- [x] DeepAnalysisPanel.vue 导入逻辑改为逐项独立保存，收集 { success, name, error }
- [x] 完成后弹 Naive UI dialog 摘要："成功导入 X 项，失败 Y 项"
- [x] 失败项列出名称和错误原因（如"缺少必填字段"/"ID 冲突"等）
- [x] 验证：导入部分失败时弹摘要对话框

### P1-13 发布版禁用 DevTools
- [x] main.ts BrowserWindow 创建配置中 `webPreferences.devTools = !app.isPackaged`
- [x] 禁用相应菜单项（如有）
- [x] 验证：打包版 F12/Ctrl+Shift+I 无法打开 DevTools；开发版正常

### P1-14 日志过滤敏感信息
- [x] Logger.ts 各方法（info/warn/error/debug）增加 sanitize 函数
- [x] sanitize 正则替换 sk-[A-Za-z0-9]+ → ***
- [x] sanitize 超 500 字符截断加 ...[truncated] 标记
- [x] 应用到所有日志输出路径
- [x] 验证：日志含 sk-xxx 时显示 ***；长消息截断

### P1-15 IPC 错误处理中间件
- [x] 新建 electron-main/ipc-utils.ts，导出 withErrorHandler(handler) 高阶函数
- [x] withErrorHandler 自动 try-catch，记日志，返回标准化 `{ success: false, error: '中文提示', code: 'ERROR_CODE' }`
- [x] 至少 10 个核心 IPC handler 被包裹（优先包裹有 throw 风险的）
- [x] 前端只需检查 success 字段并展示 error
- [x] 验证：包裹的 handler 异常时返回标准错误对象，前端展示 error 字段

### P1-16 关键数据转换单元测试
- [x] vitest 已安装（devDependency），package.json 有 "test": "vitest run"
- [x] src/__tests__/characterCardToRow.test.ts 存在，覆盖正常完整数据/缺少深度字段的旧数据/null/undefined/空字符串边界值
- [x] src/__tests__/normalizeChar.test.ts 存在，覆盖 DB 行→角色卡反序列化，新旧格式兼容
- [x] src/__tests__/parseCharacterJson.test.ts 存在，覆盖截断/嵌套/非法 JSON 容错
- [x] 每个测试包含：正常完整数据、缺少深度字段的旧数据、null/undefined/空字符串边界值
- [x] 验证：npm test 全部通过

## 阶段四：最终验证

### 构建/测试/打包
- [x] npm run build（vue-tsc + vite build）零错误通过
- [x] npm test 全部通过（关键数据转换函数正确性）
- [x] npm run repack 打包成功 + 启动无错误

### 核心闭环测试
- [x] 新建项目 → 蒸馏角色（验证对话示例自动补全）→ 保存（验证深度字段不丢失）→ 续写（验证风格卡激活状态、项目切换竞态已修复）→ 剧场推演 → 插入正文 → 切换项目（验证数据隔离和未保存提示）→ 导出/导入项目

### 回归测试（本轮修复项 + 已完成项无回归）
- [x] 本轮修复项均表现正常（风格卡删除后激活状态清理、回收站恢复角色同时恢复世界书条目、仿写空文本校验、API错误提示细化等 P1 修复项）
- [x] P0-01 深度字段保存无回归（saveCharacter INSERT 仍含 7 个深度字段）
- [x] P0-05 风格卡删除清理激活状态无回归（deleteStyleCard 删除激活项时 currentStyleId = null）
- [x] P0-06 恢复角色强制原 projectId 无回归（trash:restore 用原始 project_id）
- [x] P1-12 恢复角色同步恢复关联世界书条目无回归（trash:restore 含 char-wb-* 关联恢复）

### 架构约束更新
- [x] project_memory.md 已更新（反转"API Key must be encrypted"硬约束为明文存储，注明配合 P1-14 日志过滤）
