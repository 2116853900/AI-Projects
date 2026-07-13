# Tasks

## 错误处理与日志

- [x] Task 1: db.ts 6 个 list/current handler 错误处理改造
  - 修改 `electron-main/ipc/db.ts` 第 246、354、456、579、655、687 行附近的 6 个 handler
  - 移除内层 `try { ... } catch (err) { return [] }` / `return null` 模式
  - 改为直接抛出错误，让 withErrorHandler 统一捕获并返回 `{ success: false, error, code? }`
  - 同时修复第 267、408、422、538、741、206 行的 SQLite 英文错误消息：在 catch 中调用 `mapSqliteError(err)` 转中文
  - 注意：前端调用方需同步更新，从 `const cards = await window.silly.db.character.list()` 改为 `const result = await ...; if (!result.success) { ... } else { const cards = result.data }` — 但这会破坏向后兼容。**折中方案**：保留返回数组的契约，但通过 `logger.error` 记录失败，并在 mainWindow.webContents.send('ipc:error', ...) 推送错误事件让前端 toast 提示
  - 验证：手动制造 DB 错误（如重命名表），list handler 不再静默返回空数组，前端能看到错误提示

- [x] Task 2: SQLite 错误消息中文化
  - 在 `electron-main/services/errorMapping.ts` 新增 `mapSqliteError(err: unknown): string | null` 函数
  - 覆盖常见 SQLite 错误码：SQLITE_CONSTRAINT → "数据约束冲突（可能存在重复或必填字段缺失）"、SQLITE_BUSY → "数据库繁忙，请稍后重试"、SQLITE_CORRUPT → "数据库文件损坏"、SQLITE_FULL → "磁盘空间不足"、SQLITE_MISMATCH → "数据类型不匹配"、SQLITE_NOTFOUND → "数据不存在"
  - 在 db.ts、project.ts、style.ts、worldbook.ts、character.ts 的 catch 块中应用 `mapSqliteError(err) || msg`
  - 验证：触发 SQLITE_CONSTRAINT 错误时，前端 message.error 显示中文提示而非 "UNIQUE constraint failed: ..."

- [x] Task 3: ConfigStore/DatabaseService 英文 throw 中文化
  - 修改 `electron-main/services/ConfigStore.ts:210` `throw new Error('ConfigStore not initialized...')` → `throw new Error('配置服务未初始化，请重启应用')`
  - 修改 `electron-main/services/DatabaseService.ts:161` `throw new Error('DatabaseService not initialized...')` → `throw new Error('数据库服务未初始化，请重启应用')`
  - 验证：grep 搜索 `throw new Error` 不再包含 ConfigStore/DatabaseService 类名

## 安全与输入校验

- [x] Task 4: style.ts 路径遍历防护
  - 修改 `electron-main/ipc/style.ts` 第 411-417 行 `style:import` handler
  - 修改第 456-474 行 `style:export` handler
  - 新增 `isPathSafe(filePath: string): boolean` 辅助函数（建议放在 `electron-main/ipc/helpers.ts`）：
    - 使用 `path.resolve(filePath)` 规范化路径
    - 检查解析后路径是否以 `app.getPath('userData')` 开头
    - 拒绝包含 `..` 遍历的输入
  - 在 style:import/export 入口处校验 `isPathSafe(payload.filePath)`，不通过则返回 `{ success: false, error: '文件路径不在允许范围内' }`
  - 验证：调用 `style:import` 传入 `/etc/passwd` 或 `../../../etc/passwd` 时被拒绝

- [x] Task 5: settings.ts 配置白名单（已扩展：apiConfig/libraryPath/customPrefixEnabled/customSystemPrefix）
  - 修改 `electron-main/ipc/settings.ts` 第 29-36 行 `settings:set` handler
  - 新增 `SETTINGS_WRITE_WHITELIST` 常量：`['logPath', 'theme', 'editorFontSize', 'editorFontFamily', 'autoSaveInterval', 'language', 'lastOpenedProjectId', 'activeStyleId']`
  - 在 handler 入口校验 `key` 是否在白名单内，不在则返回 `{ success: false, error: '不允许通过 settings:set 修改此配置项' }`
  - 注意：`apiConfig.*` 等敏感配置通过专用 IPC（如 `settings:set-api-config`）修改，不在白名单内
  - 验证：调用 `settings:set('apiConfig.apiKey', 'sk-xxx')` 返回失败

- [x] Task 6: creation.ts JSON.parse 容错
  - 修改 `electron-main/ipc/creation.ts` 第 43 行 `JSON.parse(row.creation_draft_json)`
  - 包裹 try-catch：解析失败时记录 `logger.error` 并返回 `{ success: false, draft: null, error: '创作草稿数据损坏，已重置' }`
  - 同时检查 `project:load` 等 IPC 中类似的 JSON.parse 调用是否已包裹（如已包裹则跳过）
  - 验证：在 DB 中将 creation_draft_json 改为无效 JSON，调用 `creation:load-draft` 不崩溃，返回友好错误

## 边界条件与异常恢复

- [x] Task 7: project:create 事务包裹
  - 修改 `electron-main/ipc/project.ts` 第 64-86 行
  - 将 4 条 db.execute（projects INSERT、volumes INSERT、chapters INSERT、projects UPDATE）包裹在 `db.transaction(() => { ... })` 中
  - 任一语句失败时自动回滚，外层 catch 返回错误
  - 验证：模拟 volumes INSERT 失败（如插入重复 id），projects 表无新增记录

- [x] Task 8: EditorSurface 大文本处理优化
  - 修改 `src/views/writer/EditorSurface.vue` 第 274-288 行 watch(editorContent)
  - 新增阈值判断：当 `newContent.length > 50000` 时
    - 记录 `console.warn('[EditorSurface] 大文本全量替换, length=', newContent.length)`
    - 使用 `requestAnimationFrame` 分块更新（每帧替换 10000 字符）
    - 或简化方案：仅记录 warn 日志，保留 replaceAll（因为 Milkdown 内部已优化，实际卡顿可能不严重）
  - **推荐简化方案**：仅记录 warn 日志 + 在 editorContent > 100000 时显示 `message.warning('内容较长，替换可能需要 1-2 秒')`
  - 验证：10 万字内容续写追加时，控制台有 warn 日志，UI 无明显卡顿（< 500ms）

- [x] Task 9: 崩溃恢复机制
  - 在 `src/stores/writing.ts` 新增：
    - `scheduleCrashRecoverySnapshot()` — 每 5 秒将 `editorContent.value` 写入 `localStorage.setItem('crashRecovery:snapshot', JSON.stringify({ content, chapterId, timestamp }))`
    - `clearCrashRecoverySnapshot()` — 正常卸载或保存成功后调用 `localStorage.removeItem('crashRecovery:snapshot')`
  - 在 `src/App.vue` 的 onMounted 中检测崩溃标记：
    - 启动时设置 `localStorage.setItem('crashRecovery:bootTime', Date.now())`
    - 在 `beforeunload` 事件中清除该标记（正常关闭时清除）
    - 若启动时检测到 `crashRecovery:bootTime` 存在但上次启动时间 > 5 秒前，判定为崩溃
  - 崩溃检测后：读取 `crashRecovery:snapshot`，若非空则通过 `dialog.warning` 弹出恢复确认
  - 用户确认：将快照内容写入 `writingStore.editorContent` 并触发 `scheduleAutoSave`
  - 用户取消：清空快照
  - 验证：强制结束进程后重启应用，弹出恢复提示

## 可访问性与 UX

- [x] Task 10: tokens.css 对比度调整
  - 修改 `src/styles/tokens.css` 第 36 行
  - `--text-tertiary: #666B75` → `--text-tertiary: #82878F`
  - 同时修改第 37 行 `--text-disabled: #666B75` → `--text-disabled: #4F545D`（disabled 需要更低对比度，但保持可辨识）
  - 同时修改第 50 行 `--icon-tertiary: #666B75` → `--icon-tertiary: #82878F`（保持与 text-tertiary 一致）
  - 验证：使用对比度检查工具验证 #82878F 对 #1A1B1D 背景 ≥ 4.5:1

- [x] Task 11: SettingsView label 关联
  - 修改 `src/views/SettingsView.vue` 中所有 `<label>...<input>` 结构
  - 为每个 input 添加唯一 `id`（如 `id="settings-log-path"`）
  - 为对应 label 添加 `for="settings-log-path"`
  - 优先修复：API 配置区、日志路径、自动保存间隔、字体大小等关键表单
  - 验证：浏览器 DevTools 检查 label.for === input.id

- [x] Task 12: KeywordChips.vue a11y
  - 修改 `src/views/worldbook/KeywordChips.vue` 第 9-19 行的 SVG 删除图标
  - 在外层 `<span>` 或 `<svg>` 添加：
    - `role="button"`
    - `tabindex="0"`
    - `aria-label="删除关键词"`
    - `@keydown.enter.prevent="removeKeyword(index)"`
    - `@keydown.space.prevent="removeKeyword(index)"`
  - 添加 CSS `:focus-visible { outline: 2px solid var(--bg-brand); outline-offset: 2px; }`
  - 验证：Tab 键可聚焦到删除图标，Enter/Space 可触发删除

- [x] Task 13: EditorSurface 错误文案中文化
  - 修改 `src/views/writer/EditorSurface.vue` 第 111、116 行附近的错误提示
  - "根节点" → "编辑器容器"
  - "挂载点" → "编辑器容器"
  - 检查其他技术术语：如 "Milkdown"、"Crepe"、"listener" 等，改为用户友好文案
  - 验证：grep 搜索 EditorSurface.vue 不再包含 "根节点"、"挂载点" 等术语

## 验证

- [x] Task 14: vue-tsc + repack 验证
  - 运行 `npx vue-tsc --noEmit` 确保零类型错误
  - 运行 `npm run repack` 确保打包成功
  - 启动应用验证：
    - 创建新项目正常（事务无副作用）
    - 风格卡导入导出正常
    - 设置页表单可正常输入
    - 关键词删除可通过键盘操作
    - 强制关闭后重启出现恢复提示

# Task Dependencies

- Task 1 与 Task 2 可并行（都修改 db.ts，但 Task 1 改结构，Task 2 加映射函数）
- Task 3 独立
- Task 4、5、6 可并行
- Task 7 独立
- Task 8 独立
- Task 9 依赖 Task 8（同在 EditorSurface/writing.ts，但实际修改不同文件，可并行）
- Task 10、11、12、13 可并行
- Task 14 依赖所有前序 Task 完成
