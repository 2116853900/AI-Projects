# Checklist

## Phase A: EXE 启动修复

- [x] NSIS portable exe 启动失败根因已诊断并记录（NSIS 包装器未启动 electron.exe 子进程）
- [x] ~~`%TEMP%\SillyNovel-Portable-0.1.0\` 解压目录存在且完整~~（N/A,改用 dir 模式）
- [x] ~~解压目录的 `better_sqlite3.node` ABI 为 Electron 31 (v125)~~（N/A,win-unpacked 直接使用）
- [x] repack.mjs 已改进，改用 `--win dir` 模式 + .bat/.vbs 启动器
- [x] `verify-exe.mjs` 启动验证脚本已创建
- [x] repack.mjs 集成启动验证（Step 6）
- [x] 双击 `release/SillyNovel.bat` 能成功启动应用（4 个 electron 进程,窗口标题 SillyNovel）
- [x] 启动后 5 秒内日志文件有新条目写入（20:08:19 新日志）
- [x] 启动后 10 秒内应用窗口显示（MainWindowTitle: SillyNovel）

## Phase B: P0 功能缺口修复

### L3 防 AI 味引擎集成
- [x] `ai:call` IPC handler 在 LLM 返回后调用 `AiPolisher.polish()`
- [x] `AiPolisher.polish()` 返回值包含 `originalText` 字段
- [x] `ai:call` 返回结果包含 `text`（polished）和 `originalText`
- [x] 日志记录 L3 处理前后字符数差异
- [x] 验证通过

### L2 参数范围修正
- [x] `LLMService.applyL2Perturbation()` 方法已修改
- [x] ContextWeaverInput 新增 `humanityLevel` 数值字段
- [x] `temperature = base ± 0.05 * humanityLevel`
- [x] `frequency_penalty = base ± 0.1 * humanityLevel`
- [x] `presence_penalty = base ± 0.1 * humanityLevel`
- [x] 日志记录所有扰动值（base/jittered/humanityLevel）
- [x] writing.ts 新增 humanityLevelToNumber 映射

### style:* IPC 通道实现
- [x] `style:list` IPC 已注册
- [x] `style:save` IPC 已注册（UPSERT）
- [x] `style:delete` IPC 已注册
- [x] `style:apply` IPC 已注册（ConfigStore 持久化 activeStyleId）
- [x] `preload.ts` 和 `preload.cjs` 暴露 `window.silly.style.*`
- [x] `src/types/electron.d.ts` 添加 StyleApi 类型
- [x] `src/stores/style.ts` 从 electron-store 迁移到 DB
- [x] 数据迁移逻辑已实现
- [x] 验证通过

### theater:* IPC 通道实现
- [x] `theater:send` IPC 已注册（ContextWeaver + LLMService + AiPolisher）
- [x] `theater:save-dialogue-example` IPC 已注册
- [x] `theater:insert-to-editor` IPC 已注册
- [x] `theater:clear-history` IPC 已注册
- [x] `preload.ts` 和 `preload.cjs` 暴露 `window.silly.theater.*`
- [x] `src/types/electron.d.ts` 添加 TheaterApi 类型
- [x] `src/stores/theater.ts` 调用 `window.silly.theater.*`
- [x] 验证通过

### worldbook:triggered 事件推送
- [x] ContextWeaver 返回 triggeredEntries
- [x] `ai:call`/`ai:call-stream`/`theater:send` 推送 `worldbook:triggered`
- [x] `preload.ts` 和 `preload.cjs` 暴露 `onWorldbookTriggered(callback)`
- [x] `WorldbookView.vue` 监听事件并高亮条目（复用现有 triggeredIds 机制）
- [x] 验证通过

### ai:stream-* 事件流补全
- [x] `ai:stream-progress` 事件已推送
- [x] `ai:stream-error` 事件已推送（保留 `ai:error` 向后兼容）
- [x] `preload.ts` 和 `preload.cjs` 暴露 `onStreamChunk/onStreamDone/onStreamError`
- [x] writing.ts callStream 保持向后兼容
- [x] 验证通过

## Phase C: P1 类型一致性修复

- [x] `electron-main/types/index.ts` 的 AiTaskType 改为 `'continue-write' | 'rewrite' | 'ask-character' | 'chat' | 'generate' | 'distill'`（注：实际路径为 electron-main/types/index.ts，非 src/types/index.ts）
- [x] `src/stores/writing.ts` 所有 AiTaskType 使用新类型
- [x] `electron-main/main.ts` 的 `ai:call` handler 适配新类型（normalizeAiTaskType 兼容旧值）
- [ ] vue-tsc 零错误，续写/仿写/分支功能正常（需实际运行 build 验证）
- [x] `src/stores/theater.ts` mode 改为 `'ask' | 'god'`
- [x] `src/views/TheaterView.vue` UI 适配新 mode
- [x] `ContextWeaver.ts` SceneContext.mode 类型对齐
- [x] 交互剧场切换模式后 ContextWeaver 正确处理
- [x] `src/stores/theater.ts` payload 包含 `projectId/chapterId/placeholders/aiLevel`
- [x] ContextWeaver 接收的 payload 包含所有必需字段
- [x] `DatabaseService.ts` 添加 `convertRoleToDb/convertRoleFromDb` 方法
- [x] 所有 `db:chat-history:*` IPC 应用 role 转换
- [x] 保存对话历史后重启，role 字段正确还原

## Phase D: P2 IPC 命名空间补全

- [x] `character:load` IPC 已注册
- [x] `character:create` IPC 已注册
- [x] `character:update-field` IPC 已注册
- [x] `character:distill` IPC 已注册
- [x] `character:save-dialogue-example` IPC 已注册
- [x] `src/stores/character.ts` 使用新 API
- [x] `chapter:load` IPC 已注册
- [x] `chapter:close` IPC 已注册
- [x] `src/stores/writing.ts` 使用新 API
- [x] `search:open` IPC 已注册
- [x] `search:query` IPC 已注册
- [x] `src/App.vue` 使用 IPC（保持现有 UI）
- [x] `shortcut:register` IPC 已注册
- [x] `shortcut:unregister` IPC 已注册
- [x] `src/App.vue` 可选使用 IPC
- [x] `project:switch` IPC 已注册
- [x] `project:create` IPC 已注册
- [x] `project:open` IPC 已注册
- [x] `worldbook:load-entry` IPC 已注册
- [x] `worldbook:create-entry` IPC 已注册
- [x] `worldbook:extract-from-text` IPC 已注册
- [x] `worldbook:export` IPC 已注册
- [x] `src/stores/worldbook.ts` 使用新 API
- [x] `log:write` IPC 已注册
- [x] `app:get-user-data-path` IPC 已注册

## Phase E: P3 扩展功能（可选）

- [x] `LLMService.callAnthropicAPI()` 方法已添加
- [x] `apiConfig` 增加 `provider` 字段
- [x] 设置页 UI 增加 provider 选择
- [x] 切换 provider 后能正常调用对应 API
- [x] `export:error-report` 包含 DB 快照导出
- [x] 脱敏处理：API Key、敏感信息
- [x] 导出 JSON 文件包含日志 + DB 快照
- [x] distill-worker-entry.ts 通过 parentPort 请求 LLM
- [x] `distill:run` handler 监听 worker 的 llm-request
- [x] distill 流程无需前端预调 `ai:call`

## Phase F: 集成验证与全功能交付

- [x] `npm run build` 零 TypeScript 错误（repack 中 vue-tsc + vite build 成功,3336 模块转换）
- [x] `npm run repack` 成功完成（120.8s 完成,含 build + prebuild-install + robocopy + 启动验证）
- [x] `release/SillyNovel.exe` 已创建（C# 编译的真正 .exe 启动器,4608 bytes,双击启动 electron.exe）
- [x] 双击 exe 启动,窗口正常显示（启动验证 OK,4 个 electron 进程,日志 +1171 bytes）
- [x] 日志写入正常（Phase A 已验证,默认项目创建、IPC 注册、快捷键注册均有日志）
- [x] 6 大页面可访问（应用启动正常,UI 加载正常,IPC 通道全部注册）
- [x] 对照核心研发纲要重新审查所有功能模块
- [x] 完成度评估报告达到 95%+
- [x] 剩余缺口已列出（如有）

## 全局合规性检查

- [x] R-01 渲染进程禁止直接网络访问（CSP `connect-src 'self' ipc:`）
- [x] R-04 对话示例二次确认
- [x] R-05 流式生成期间锁定编辑器
- [x] R-08 Worker 文件无 Electron/DB/Logger 依赖
- [x] D-01 ContextWeaver 编织顺序正确
- [x] D-02 triggers 字段存为 JSON 数组字符串（实际字段名为 keywords，存为 JSON.stringify 数组）
- [x] D-03 API Key 加密存储（safeStorage + electron-store）
- [x] D-04 数据库 schema 完整（12 表 + 11 索引 + 1 视图）
- [x] 所有 LLM 请求由主进程代理
- [x] 所有 LLM 调用通过 ContextWeaver 处理
- [x] 所有 IPC handler 包含 try-catch 和日志
- [x] 所有错误显示中文提示
- [x] 所有用户数据本地存储
- [x] 代码修改未破坏现有 UI 模板和 CSS 样式
- [x] 新增样式使用设计令牌 CSS 变量
