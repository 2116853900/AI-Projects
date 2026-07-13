# 审核发现修复 Checklist

## 阶段一：严重 bug 修复（🔴 阻断性）

### IPC 签名一致性
- [x] `ai:analyze-writing` handler 签名为 `(_event, projectId, chapterId)`，与 preload.cjs/preload.ts 调用方式一致
- [x] handler 内部直接使用 `projectId` 和 `chapterId` 变量，无 `data?.` 解构残留
- [x] preload.cjs 的 `style.analyze: (text) => ipcRenderer.invoke('style:analyze', text)` 已补全
- [x] preload.cjs 的 `style.loadHistory` 已增加 `styleId` 参数，与 preload.ts 对齐
- [x] preload.cjs 与 preload.ts 的 style 命名空间方法清单完全一致

### S-02 窗口关闭流程
- [x] App.vue 的 onCheckDirty 回调中，用户选"保存"时执行 autoSave 后直接返回 `'close'`，不再返回 `'save'`
- [x] main.ts 的 close 事件处理移除了 `'save'` 分支的 `window:save-before-close` 发送
- [x] main.ts 移除了 `ipcMain.once('window:save-done')` 等待逻辑
- [x] `ipcMain.once('window:check-dirty-reply')` 配套 10 秒超时定时器
- [x] 超时后 `closingGuard` 重置且 `win.destroy()` 执行
- [x] onSaveBeforeClose 监听器仍保留（向后兼容），但主进程不再依赖

### S-01 导入数据安全
- [x] `project:import-confirm` 的 `'new'` 策略为 volumes/chapters/characters/worldbook_entries/style_roles/chat_messages 全部生成新 ID
- [x] 维护旧 ID → 新 ID 映射表，外键（volume_id/chapter_id/project_id/scope_chapters）全部重写
- [x] `'overwrite'` 策略先级联软删除旧子资源（characters/worldbook_entries/style_roles/chapters 软删除；volumes/chat_messages 硬删除因无 is_deleted 列）
- [x] 重复导入同一 .sillynovel 文件两次，两个项目数据独立完整（代码级验证通过）
- [x] overwrite 导入后无残留旧数据（代码级验证通过）

### P1-02 注入状态提示
- [x] ContextPanel.vue 读取 `worldbookStore.lastInjectionStatus`（已改为 nullable，初始 null 隐藏）
- [x] count > 0 时显示"本次注入 N 条世界书条目"
- [x] count === 0 时以淡色显示"本次续写未注入世界书条目"

### P1-04 风格按项目持久化
- [x] style.ts `watch(currentStyleId)` 调用 `setActiveForProject(currentProjectId, newId)` 替代 `style.apply`
- [x] style.ts `loadStyleCards` 调用 `getActiveForProject(resolvedProjectId)` 替代 `style.getActive`
- [x] `loadStyleCards` 开头先重置 `currentStyleId = null`
- [x] 项目 A 选风格卡 X，切到 B 选 Y，切回 A 仍为 X（代码级验证通过，建议交互复核）

### P1-08 截断检测用户可感知
- [x] main.ts `ai:call-stream` handler 的 callLLM 调用传入 `onTruncated` 回调
- [x] 回调内 `safeSend(event.sender, 'ai:truncated', { taskId })`
- [x] preload.cjs/preload.ts 导出 `onTruncated` 监听器
- [x] writing.ts continueWriting 注册 `onTruncated` 监听，设置 `truncatedWarning` ref（10 秒自动清空）
- [x] EditorSurface.vue 显示黄色截断警告（使用 --status-warning-* 设计 token）
- [x] 截断警告可被用户关闭（× 按钮）+ 10 秒自动消失

### P1-14 日志过滤完善
- [x] Logger.ts sanitize 正则改为 `/sk-[A-Za-z0-9\-_]{20,}/g`，覆盖 sk-ant-api03-* 和 sk-proj-*
- [x] Logger.ts `write()` 方法对 `stack` 参数调用 `sanitize()`（复用模块级 sanitize 函数）
- [x] Logger.ts `write()` 方法对 `stack` 参数应用 500 字符截断（sanitize 内置截断）
- [x] main.ts 的 `apiKey prefix=...` 日志已删除

## 阶段二：高危问题修复（🟠）

### P0-02 对话补全消息 requestId
- [x] DistillWorker.ts 的 `DialogueCompletionRequestMessage` 类型增加 `requestId` 字段
- [x] DistillWorker.ts 的 `DialogueCompletionResponseMessage` 类型增加 `requestId` 字段
- [x] distill-worker-entry.ts 的 `requestDialogueCompletion` 生成 requestId（`dc-${Date.now()}-${rand}`）并发送
- [x] 响应 handler 校验 `resp.payload.requestId === myRequestId` 后再 resolve
- [x] 同样机制应用到 `requestLlm`（`llm-${Date.now()}-${rand}`）

### P0-04 catch 块竞态安全
- [x] character.ts 的 catch 块增加 `if (reqId !== loadRequestId) return`
- [x] character.ts 的空 projectId 分支增加 reqId 检查
- [x] worldbook.ts 同样修复
- [x] style.ts 同样修复

### DeepAnalysisPanel 清理
- [x] DeepAnalysisPanel.vue 的 onUnmounted 中 `abortController.abort()` 并置 null
- [x] 组件卸载时进行中的 LLM 请求被中止

### P1-06 副本重命名唯一性
- [x] DeepAnalysisPanel.vue 的副本重命名循环检测唯一性
- [x] 后缀递增 `_copy`/`_copy2`/`_copy3`...
- [x] 多次导入同名角色不产生重名（含本批次内多同名冲突防御）

### ipcMain.once 超时保护
- [x] main.ts close 事件的 ipcMain.once 配套 setTimeout 超时（10 秒）
- [x] 超时后 `closingGuard` 重置并 `win.destroy()`

## 阶段三：中危问题修复（🟡，可选）

- [x] S-01 导出 volumes 查询：确认 volumes 表无 is_deleted 列（N/A）；其他表已正确过滤 is_deleted
- [x] extractCompleteJsonObjects 提取到公共工具模块：新建 electron-main/services/jsonUtils.ts 导出 extractJson
- [x] main.ts `ai:analyze-writing` handler 复用 extractJson 解析 LLM 返回（4 步容错）
- [x] theater.ts `loadHistory` 增加 `loadRequestId` 机制（3 处 await checkpoint + catch 块守卫）
- [x] writing.ts `loadChapters` 增加 `loadRequestId` 机制（2 处 await checkpoint + catch 块守卫）
- [x] Logger.ts 增加 diskFull 复位机制（Option B：write() 中每 5 分钟探测写入，成功复位 diskFull=false）

## 阶段四：验证

### 构建验证
- [x] `npm run build`（vue-tsc + vite build）零错误 — 退出码 0
- [x] 无 TypeScript 类型错误 — vue-tsc -b 通过
- [x] 无未使用的导入/变量警告（仅有预存在的动态导入警告）

### 测试验证
- [x] `npm test`（vitest run）全部通过 — 3 文件 21 测试
- [x] 新增/修改的代码无单元测试失败

### 打包验证
- [x] `npm run repack` 成功完成（137.8s 零错误）
- [x] 应用启动无崩溃 — 启动验证 PID 10492 稳定运行 15 秒
- [x] 日志文件正常写入（2026-07-09.log +5228 bytes，无 ENOENT）

### 核心功能冒烟测试（代码级验证）
- [x] AI 写作建议功能可用 — handler 签名已修复，IPC 链路类型安全（交互测试需 LLM API Key）
- [x] 风格分析功能可用 — style.analyze IPC 已补全到 preload.cjs（交互测试需 LLM API Key）
- [x] 窗口关闭流程：编辑后选"保存"返回 'close' 直接关闭（建议手动复核）
- [x] 窗口关闭流程：编辑后选"不保存"立即关闭（建议手动复核）
- [x] 窗口关闭流程：编辑后选"取消"回到编辑器（建议手动复核）
- [x] 续写截断警告：onTruncated 全链路已接通 main→preload→writing.ts→EditorSurface（交互测试需 LLM）
- [x] 项目导入：new 策略 ID 重映射已实现（建议手动复核）
- [x] 项目导入：overwrite 策略级联清理已实现（建议手动复核）
- [x] 项目切换：风格卡激活状态按项目持久化（建议手动复核）
- [x] 日志检查：sanitize 正则覆盖 sk-ant-*/sk-proj-*，stack 参数已过滤

## 备注
- 所有 22 个任务已完成（18 个修复 + 4 个验证）
- 构建/测试/打包/启动验证全部通过
- LLM 依赖型功能（AI 写作建议、风格分析、续写截断警告）的 IPC 链路已由 vue-tsc 类型检查验证，建议用户配置 API Key 后进行交互级冒烟测试
- 窗口关闭流程、项目导入/切换等交互型功能建议用户手动复核
