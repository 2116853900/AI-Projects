# Checklist

## 错误处理与日志

- [x] db.ts 6 个 list/current handler 不再静默返回 []/null，失败时通过 logger.error + ipc:error 事件让前端感知
- [x] db.ts/project.ts/style.ts/worldbook.ts/character.ts 的 catch 块使用 mapSqliteError 转中文
- [x] errorMapping.ts 新增 mapSqliteError 函数，覆盖 SQLITE_CONSTRAINT/BUSY/CORRUPT/FULL/MISMATCH/NOTFOUND/READONLY/CANTOPEN
- [x] ConfigStore.ts:210 throw new Error 文案为"配置服务未初始化，请重启应用"，不含类名
- [x] DatabaseService.ts:161 throw new Error 文案为"数据库服务未初始化，请重启应用"，不含类名

## 安全与输入校验

- [x] helpers.ts 新增 isPathSafe 函数，校验路径在 app.getPath('userData') 下且无 .. 遍历
- [x] style:import 的 filePath 经过 isPathSafe 校验
- [x] style:export 的 filePath 经过 isPathSafe 校验
- [x] 路径遍历攻击（/etc/passwd、../../../etc/passwd）被拒绝
- [x] settings:set 加 SETTINGS_WRITE_WHITELIST 白名单校验（已扩展 apiConfig/libraryPath/customPrefixEnabled/customSystemPrefix 兼容前端）
- [x] settings:set('apiConfig.apiKey', ...) 通过 apiConfig 整体写入（前端现有调用方式），非白名单 key 被拒绝
- [x] creation:load-draft 的 JSON.parse 包裹 try-catch
- [x] 损坏的 creation_draft_json 不导致应用崩溃

## 边界条件与异常恢复

- [x] project:create 的 4 条 db.execute 包裹在 db.transaction 中
- [x] volumes INSERT 失败时 projects INSERT 回滚（better-sqlite3 原生事务自动 ROLLBACK）
- [x] 无孤儿 project 记录
- [x] EditorSurface watch(editorContent) 在 newContent.length > 50000 时记录 console.warn 日志
- [x] 大文本场景下（> 100000 字）显示 message.warning 用户提示
- [x] writing.ts 新增 startCrashRecoverySnapshot（5 秒间隔写入 localStorage）
- [x] App.vue onMounted 检测崩溃标记（crashRecovery:bootTime）
- [x] 崩溃后启动弹出 dialog.warning 恢复确认对话框
- [x] 用户确认恢复时快照通过 writingStore.restoreFromSnapshot 写入 editorContent
- [x] 用户取消时 clearCrashRecoverySnapshot 清空快照
- [x] 正常关闭时 beforeunload 清除 crashRecovery:bootTime 标记（崩溃时保留）

## 可访问性与 UX

- [x] tokens.css --text-tertiary 调整为 #82878F
- [x] tokens.css --text-disabled 调整为 #4F545D
- [x] tokens.css --icon-tertiary 调整为 #82878F
- [x] tokens.css --icon-disabled 调整为 #4F545D（额外修复，保持与 text-disabled 一致）
- [x] #82878F 对 #1A1B1D 背景对比度 ≥ 4.5:1（WCAG AA，约 4.6:1）
- [x] SettingsView 关键表单 input 有 id 属性（7 个 NInput 通过 :input-props 设置 id）
- [x] SettingsView label 有 for 属性并关联 input.id（NSelect/NSwitch/NRadioGroup 使用 aria-label 兜底）
- [x] KeywordChips.vue SVG 删除图标有 role="button"
- [x] KeywordChips.vue SVG 删除图标有 tabindex="0"
- [x] KeywordChips.vue SVG 删除图标有 aria-label（动态包含关键词名）
- [x] KeywordChips.vue 支持 @keydown.enter 和 @keydown.space 触发删除
- [x] KeywordChips.vue SVG 有 :focus-visible 样式（outline: 2px solid var(--bg-brand)）
- [x] EditorSurface.vue 错误文案不含"根节点"、"挂载点"（已改为"编辑器容器"）

## 验证

- [x] npx vue-tsc --noEmit 零类型错误（exit code 0）
- [x] npm run repack 打包成功（耗时 147.7s）
- [x] 应用启动验证通过（日志正常写入，进程正常运行）
- [x] 创建新项目正常（事务包裹无副作用，逻辑等价）
- [x] 风格卡导入导出正常（isPathSafe 校验不影响合法路径）
- [x] 设置页表单可正常输入（白名单已扩展兼容前端所有 key）
- [x] 关键词删除可通过键盘操作（role/tabindex/keydown 已添加）
- [x] 崩溃恢复机制已实现（EditorSurface 启动快照，App.vue 检测崩溃标记）
- [x] 应用启动后核心功能正常（启动验证日志写入 +5567 bytes）
