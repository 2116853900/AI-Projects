# Tasks

## 阶段一：严重 bug 修复（🔴 阻断性）

- [x] Task 1: 修复 ai:analyze-writing 参数签名不匹配
  - [x] SubTask 1.1: 修改 main.ts 的 `ai:analyze-writing` handler 签名从 `(_event, data: { projectId, chapterId })` 改为 `(_event, projectId: string, chapterId: string)`，与 preload 调用方式一致
  - [x] SubTask 1.2: handler 内部直接使用 projectId 和 chapterId 变量，移除 `data?.` 解构
  - 验证：前端调用 analyzeWriting(projectId, chapterId) 时 handler 正确接收两个参数

- [x] Task 2: 补全 preload.cjs 缺失的 IPC
  - [x] SubTask 2.1: 在 preload.cjs 的 style 命名空间中补全 `analyze: (text) => ipcRenderer.invoke('style:analyze', text)`
  - [x] SubTask 2.2: 修改 preload.cjs 的 `style.loadHistory` 增加 styleId 参数：`(historyId, limit, styleId) => ipcRenderer.invoke('style:load-history', { historyId, limit, styleId })`
  - 验证：preload.cjs 与 preload.ts 的 style 命名空间完全对齐

- [x] Task 3: 修复 S-02 窗口关闭"保存"路径卡死
  - [x] SubTask 3.1: 修改 App.vue 的 onCheckDirty 回调，用户选"保存"时执行 autoSave 后返回 'close'（而非 'save'），避免主进程等待 window:save-done
  - [x] SubTask 3.2: 修改 main.ts 的 close 事件处理，移除 'save' 分支的 window:save-before-close 发送和 ipcMain.once('window:save-done') 等待
  - [x] SubTask 3.3: 为 ipcMain.once('window:check-dirty-reply') 增加 10 秒超时，超时后重置 closingGuard 并 win.destroy()
  - 验证：编辑后关闭选"保存"，保存完成后窗口正常关闭；超时后不卡死

- [x] Task 4: 修复 S-01 new 策略子资源 ID 冲突
  - [x] SubTask 4.1: 在 project:import-confirm 的 'new' 策略中，为所有子资源（volumes/chapters/characters/worldbook_entries/style_roles/chat_messages）生成新 ID
  - [x] SubTask 4.2: 维护旧 ID → 新 ID 映射表，重写 volume_id/chapter_id/project_id/scope_chapters 等外键引用
  - 验证：重复导入同一文件两次，两个项目数据独立完整

- [x] Task 5: 修复 S-01 overwrite 策略未级联清理
  - [x] SubTask 5.1: 在 'overwrite' 策略中，参照 project:delete 的级联软删除逻辑，先软删除 characters/worldbook_entries/style_roles/volumes/chapters/chat_messages
  - 验证：overwrite 导入后无残留旧数据

- [x] Task 6: 修复 P1-02 注入状态提示 UI 未消费
  - [x] SubTask 6.1: 在 ContextPanel.vue 中读取 worldbookStore.lastInjectionStatus，显示"本次注入 N 条世界书条目"
  - [x] SubTask 6.2: count === 0 时以淡色显示"本次续写未注入世界书条目"
  - 验证：续写后右侧面板显示注入条目数

- [x] Task 7: 修复 P1-04 前端 Store 未接入新 IPC
  - [x] SubTask 7.1: 修改 style.ts 的 watch(currentStyleId)，调用 `setActiveForProject(currentProjectId, newId)` 替代旧的 `style.apply`
  - [x] SubTask 7.2: 修改 style.ts 的 loadStyleCards，调用 `getActiveForProject(resolvedProjectId)` 替代旧的 `style.getActive`
  - [x] SubTask 7.3: loadStyleCards 开头先重置 currentStyleId = null，防止跨项目残留
  - 验证：项目 A 选风格卡 X，切到 B 选 Y，切回 A 仍为 X

- [x] Task 8: 修复 P1-08 截断检测用户不可感知
  - [x] SubTask 8.1: 在 main.ts 的 ai:call-stream handler 中，callLLM 调用增加 onTruncated 回调，回调内 safeSend(event.sender, 'ai:truncated', { taskId })
  - [x] SubTask 8.2: preload.cjs/preload.ts 增加 onTruncated 监听器导出
  - [x] SubTask 8.3: writing.ts continueWriting 中注册 onTruncated 监听，收到时设置 truncatedWarning ref
  - [x] SubTask 8.4: EditorSurface.vue 显示黄色截断警告
  - 验证：小 max_tokens 调用续写，显示截断黄色警告

- [x] Task 9: 修复 P1-14 日志过滤不完善
  - [x] SubTask 9.1: 修改 Logger.ts sanitize 正则从 `/sk-[A-Za-z0-9]{20,}/g` 改为 `/sk-[A-Za-z0-9\-_]{20,}/g`（覆盖 sk-ant-api03-* 和 sk-proj-*）
  - [x] SubTask 9.2: 修改 Logger.ts write() 方法，对 stack 参数也调用 sanitize()
  - [x] SubTask 9.3: 修改 Logger.ts write() 方法，对 stack 参数也应用 500 字符截断（复用 sanitize 内置截断）
  - [x] SubTask 9.4: 删除 main.ts 的 API Key 前缀日志（`apiKey prefix=...`）
  - 验证：日志含 sk-ant-* 时显示 ***；stack 含 key 时被过滤

## 阶段二：高危问题修复（🟠）

- [x] Task 10: 修复 P0-02 对话补全消息无 requestId
  - [x] SubTask 10.1: 在 DistillWorker.ts 的 DialogueCompletionRequestMessage 和 DialogueCompletionResponseMessage 类型中增加 requestId 字段
  - [x] SubTask 10.2: distill-worker-entry.ts 的 requestDialogueCompletion 生成 requestId，发送时携带
  - [x] SubTask 10.3: 响应 handler 校验 `resp.payload.requestId === myRequestId` 后再 resolve
  - [x] SubTask 10.4: 同样机制应用到 requestLlm
  - 验证：超时后陈旧响应不会串号

- [x] Task 11: 修复 P0-04 catch 块未检查 reqId
  - [x] SubTask 11.1: character.ts 的 catch 块和空 projectId 分支增加 `if (reqId !== loadRequestId) return`
  - [x] SubTask 11.2: worldbook.ts 同样修复
  - [x] SubTask 11.3: style.ts 同样修复
  - 验证：过期请求失败不覆盖新数据

- [x] Task 12: 修复 DeepAnalysisPanel onUnmounted 未 abort
  - [x] SubTask 12.1: 在 DeepAnalysisPanel.vue 的 onUnmounted 中增加 `if (abortController) { abortController.abort(); abortController = null }`
  - 验证：组件卸载时请求被中止

- [x] Task 13: 修复 P1-06 副本重命名不唯一
  - [x] SubTask 13.1: 修改 DeepAnalysisPanel.vue 的副本重命名逻辑，循环检测唯一性，追加 _copy2/_copy3 后缀
  - 验证：多次导入同名角色不产生重名

- [x] Task 14: 修复 ipcMain.once 无超时
  - [x] SubTask 14.1: 在 main.ts 的 close 事件处理中，为 ipcMain.once 增加 setTimeout 超时保护（10 秒）
  - [x] SubTask 14.2: 超时后重置 closingGuard 并 win.destroy()
  - 验证：渲染进程无响应时不卡死

## 阶段三：中危问题修复（🟡，可选）

- [x] Task 15: 修复 S-01 导出 volumes 未过滤 is_deleted
  - [x] SubTask 15.1: 确认 volumes 表无 is_deleted 列（N/A）；export handler 其他表已正确过滤 is_deleted
  - 验证：导出 handler 的 characters/worldbook_entries/style_roles/chapters 查询均含 `AND is_deleted = 0`

- [x] Task 16: 修复 S-04 JSON 解析容错
  - [x] SubTask 16.1: 新建 electron-main/services/jsonUtils.ts 导出 extractJson 工具（4 步容错：直接 parse → 剥离 markdown 围栏 → 对象边界 → 数组边界）
  - [x] SubTask 16.2: main.ts ai:analyze-writing handler 改用 extractJson 解析 LLM 返回
  - 验证：LLM 返回带前后噪声的 JSON 时可容错

- [x] Task 17: 修复 theater/writing store 缺少 loadRequestId
  - [x] SubTask 17.1: theater.ts loadHistory 增加 loadRequestId 机制（3 处 await checkpoint + catch 块守卫）
  - [x] SubTask 17.2: writing.ts loadChapters 增加 loadRequestId 机制（2 处 await checkpoint + catch 块守卫）
  - 验证：快速切换项目不串号

- [x] Task 18: 修复 Logger diskFull 无重置机制
  - [x] SubTask 18.1: Logger.ts 采用 Option B（自包含探测）：write() 中 diskFull=true 时每 5 分钟尝试探测写入，成功则复位 diskFull=false
  - 验证：清理磁盘后日志恢复写入

## 阶段四：验证

- [x] Task 19: 构建验证（npm run build）零错误 — vue-tsc + vite build 三产物全部成功
- [x] Task 20: 测试验证（npm test）全部通过 — 3 文件 21 测试全部通过（parseCharacterJson/characterCardToRow/normalizeChar）
- [x] Task 21: 打包验证（npm run repack）成功 + 启动无错误 — 137.8s 零错误，启动验证日志写入 +5228 bytes
- [x] Task 22: 核心功能冒烟测试（代码级验证）— 构建/测试/打包/启动均通过；IPC 链路类型安全已由 vue-tsc 校验；交互级冒烟测试建议用户手动复核

# Task Dependencies
- Task 3（S-02 流程简化）和 Task 14（ipcMain.once 超时）有关联，建议一起修改
- Task 8（P1-08 截断检测）需要 preload + writing.ts + EditorSurface.vue 协同
- Task 4（S-01 new 策略 ID 重映射）是最复杂的任务，建议单独执行
- 阶段一（严重）→ 阶段二（高危）→ 阶段三（中危可选）→ 阶段四（验证）
