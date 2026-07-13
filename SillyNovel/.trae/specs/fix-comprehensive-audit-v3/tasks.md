# Tasks

## 阶段一：HIGH 优先级修复（安全关键，可并行）

- [x] Task 1: 修复 ConfigStore API Key 明文存储
  - [x] SubTask 1.1: 修改 `electron-main/services/ConfigStore.ts` 的 `set()` 方法，当 key 为 `apiConfig` 时，对 value.apiKey 调用 `setApiKey()` 加密后再存储
  - [x] SubTask 1.2: 确保加密失败时降级为明文并记录 warn 日志（与现有 setApiKey 行为一致）
  - 验证：通过 settings.set('apiConfig', { apiKey: 'sk-test' }) 设置后，config.json 中 apiKey 为加密字符串

- [x] Task 2: 修复蒸馏流程项目 ID 来源与跨项目污染
  - [x] SubTask 2.1: 修改 `electron-main/main.ts` 的 `distill:run` 和 `character:distill` IPC handler，接收前端传入的 `projectId` 参数
  - [x] SubTask 2.2: 修改 `executeDistill` 函数签名，增加 `projectId` 参数，替代从 `getConfigStore().get('lastOpenedProjectId')` 读取
  - [x] SubTask 2.3: 在 `executeDistill` 返回蒸馏结果前，为每个角色和世界书条目填充 `projectId`（使用传入的 projectId）
  - [x] SubTask 2.4: 修改 `src/stores/character.ts` 的 `saveDistillResults`，移除 `if (!char.projectId && currentProjectId)` 补全逻辑，直接使用结果中的 projectId
  - [x] SubTask 2.5: 修改前端蒸馏调用处（character.ts 的 distill 调用、writing.ts 的 distill 调用），传入 `writingStore.currentProjectId`
  - 验证：蒸馏中切换项目 → 结果写入原项目而非新项目

- [x] Task 3: 修复 WorldbookView `!` 非空断言崩溃风险
  - [x] SubTask 3.1: 修改 `src/views/WorldbookView.vue` 的 `onAddKeyword` 函数，在 `dialog.create` 回调内重新检查 `if (!store.currentEntry) return`，替换 4 处 `store.currentEntry!` 为安全访问
  - 验证：在关键词添加对话框打开期间切换世界书条目 → 无运行时崩溃

- [x] Task 4: 修复导入大文件内存压力与重复读取
  - [x] SubTask 4.1: 修改 `electron-main/main.ts` 的 `project:import` handler，在读取 ZIP 前检查文件大小（`fs.statSync`），超过 50MB 时返回警告
  - [x] SubTask 4.2: 在 `project:import` 校验通过后，将解析的 meta 缓存到内存 Map（以 filePath 为 key），`project:import-confirm` 优先从缓存读取
  - [x] SubTask 4.3: 缓存项在 confirm 或 5 分钟后自动清理（防止内存泄漏）
  - 验证：导入 50MB+ 文件时返回警告；导入流程不重复读取 ZIP

## 阶段二：类型安全修复（可并行）

- [x] Task 5: 补全类型定义消除 `as any`
  - [x] SubTask 5.1: 在 `electron-main/types/index.ts`（或对应类型定义文件）的 `WorldbookEntry` 接口补充 `atmosphere?: string`、`narrativeFunction?: string`、`metaphor?: string`、`civilizationLogic?: string`、`injectStats?: string` 字段
  - [x] SubTask 5.2: 在 `CharacterCard` 接口补充 `dialogueExamples?: DialogueExample[]` 字段（含 DialogueExample 类型定义）
  - [x] SubTask 5.3: 在 `LLMConfig` 接口补充 `maxTokens?: number` 字段
  - [x] SubTask 5.4: 在 `fieldKey` 联合类型补充 `'dialogueExample'` 字面量
  - [x] SubTask 5.5: 移除 `src/views/WorldbookView.vue` 中 10 处 `(store.currentEntry as any)?.xxx` 断言，改为直接属性访问
  - [x] SubTask 5.6: 移除 `electron-main/main.ts:1069` 的 `(card as any).dialogueExamples` 断言
  - [x] SubTask 5.7: 移除 `electron-main/main.ts:4436` 的 `{ maxConcurrency: 3 } as any` 断言，修正默认值类型
  - [x] SubTask 5.8: 移除 `electron-main/workers/distill-worker-entry.ts:663` 的 `'dialogueExample' as any` 断言
  - [x] SubTask 5.9: 移除 `electron-main/services/LLMService.ts:764` 的 `(config as any).maxTokens` 断言
  - 验证：`npm run build` 通过，5 处高严重度 `as any` 全部消除

- [x] Task 6: 对齐 tsconfig.electron.json 严格选项
  - [x] SubTask 6.1: 在 `tsconfig.electron.json` 添加 `"noUnusedLocals": true`、`"noUnusedParameters": true`、`"noFallthroughCasesInSwitch": true`
  - [x] SubTask 6.2: 运行 `npm run build`，修复因启用严格选项暴露的未使用变量/参数
  - 验证：`npm run build` 通过，tsconfig 三端配置对齐

## 阶段三：错误处理与一致性修复（可并行）

- [x] Task 7: 扩展 LLM 5xx 错误重试
  - [x] SubTask 7.1: 修改 `electron-main/services/LLMService.ts` 的 `callLocalAPI`/`callAPISync`/`callAPIStream`/`callAnthropicAPI` 四个方法，将重试条件从 `response.status === 429` 扩展为 `response.status === 429 || response.status >= 500`
  - [x] SubTask 7.2: 对 5xx 错误使用更长的退避时间（如 5 秒基础退避，429 保持现有 1 秒）
  - 验证：模拟 503 响应 → LLMService 自动重试

- [x] Task 8: 修复 saveStyleCard 未处理 Promise rejection
  - [x] SubTask 8.1: 修改 `src/stores/style.ts` 的 `saveStyleCard`，在 catch 中不 re-throw（改为 `console.error` + `message.error` 后 return false）
  - [x] SubTask 8.2: 检查 `ControlsWrapper.vue` 和 `EditorPane.vue` 的调用处，确认 `void saveStyleCard(...)` 不再泄漏 rejection
  - 验证：saveStyleCard 失败时显示错误提示，控制台无 unhandled rejection

- [x] Task 9: 统一 IPC 错误返回格式
  - [x] SubTask 9.1: 审计 `electron-main/main.ts` 中保留内部 try-catch 的 handler（project:export、project:import-confirm、trash:restore、theater:send、worldbook:extract-from-text、export:error-report）
  - [x] SubTask 9.2: 对保留内部 try-catch 的 handler（因有事务回滚/资源清理等特殊逻辑），在内部 catch 返回中补充 `code` 字段，与 withErrorHandler 格式一致
  - [x] SubTask 9.3: 对无特殊逻辑的冗余 try-catch，移除内部 try-catch，让异常由 withErrorHandler 统一捕获
  - 验证：所有 IPC 错误返回均含 `{ success: false, error, code }` 三字段

## 阶段四：前端质量修复（可并行）

- [x] Task 10: 修复 v-for index 作 key
  - [x] SubTask 10.1: 修改 `src/views/characters/FieldGroup.vue`，将 `:key="i"` 改为基于 fieldKey 的稳定 key（如 `:key="field.fieldKey || i"`）
  - [x] SubTask 10.2: 修改 `src/views/style-lab/ControlsWrapper.vue` 的 history 列表，将 `:key="i"` 改为基于 history 项 ID 的稳定 key
  - [x] SubTask 10.3: 修改 `src/components/AppStatusBar.vue`，将 `:key="idx"` 改为基于项内容的稳定 key
  - 验证：列表项重排/插入/删除时无 DOM 复用错误

- [x] Task 11: 修复 style.ts watch 首次加载冗余写入
  - [x] SubTask 11.1: 修改 `src/stores/style.ts`，增加 `isInitialLoad` 标志，在 `loadStyleCards` 完成后才启用 `watch(currentStyleId)` 的持久化逻辑
  - 验证：首次加载项目时不再触发 setActiveForProject IPC 调用

- [x] Task 12: 修复 distill-worker-entry process.exit 前定时器清理
  - [x] SubTask 12.1: 修改 `electron-main/workers/distill-worker-entry.ts`，在所有 `process.exit` 调用前，遍历并 `clearTimeout` 所有 pending 的 LLM 请求超时定时器
  - [x] SubTask 12.2: 使用 `pendingTimers: Set<NodeJS.Timeout>` 集合追踪活跃定时器，请求完成后从集合移除
  - 验证：Worker 正常退出和异常退出时无定时器残留日志

## 阶段五：LOW 优先级修复（可并行）

- [x] Task 13: 显式设置 sandbox 与 fire-and-forget catch
  - [x] SubTask 13.1: 在 `electron-main/main.ts` 的 `webPreferences` 中显式添加 `sandbox: true`
  - [x] SubTask 13.2: 为 `src/App.vue:520,629,717`、`src/views/WorldbookView.vue:540`、`src/views/StyleLabView.vue:418` 等处的 fire-and-forget Promise 调用补充 `.catch(e => console.error(...))`
  - 验证：webPreferences 显式 sandbox；控制台无 unhandled rejection 警告

## 阶段六：最终验证

- [x] Task 14: 构建与测试验证
  - [x] SubTask 14.1: 运行 `npm.cmd run build`，确认零错误零新增警告
  - [x] SubTask 14.2: 运行 `npm.cmd test`，确认全部测试通过
  - [x] SubTask 14.3: 运行 `npm.cmd run test:e2e`，确认导入导出 e2e 通过
  - 验证：构建、单元测试、e2e 测试三重验证全部通过

- [x] Task 15: 打包验证
  - [x] SubTask 15.1: 运行 `npm.cmd run repack`，确认零错误完成
  - [x] SubTask 15.2: 启动打包后应用，检查日志无 [ERROR] 级别错误
  - 验证：repack 成功，启动无运行时错误

# Task Dependencies
- 阶段一/二/三/四/五可完全并行（按模块分区，互不依赖）
- 阶段六（Task 14-15）依赖阶段一至五全部完成
- Task 5（类型定义补全）建议在 Task 3（WorldbookView 修复）之前或同时完成，避免类型修改冲突
- Task 6（tsconfig 严格选项）建议在 Task 5 之后执行，避免未使用变量被新选项暴露
- Task 9（IPC 错误格式统一）建议在 Task 7/8 之后执行，避免错误处理逻辑冲突
