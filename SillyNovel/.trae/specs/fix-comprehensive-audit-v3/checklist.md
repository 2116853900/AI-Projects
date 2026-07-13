# 全面修复排查 v3 Checklist

## 阶段一：HIGH 优先级修复

### Task 1: ConfigStore API Key 加密存储
- [x] ConfigStore.set() 在 key='apiConfig' 时对 apiKey 字段加密
- [x] 加密失败时降级为明文并记录 warn 日志
- [x] 通过 settings.set('apiConfig', {...}) 设置后 config.json 中 apiKey 为加密字符串

### Task 2: 蒸馏流程项目 ID 来源与跨项目污染
- [x] distill:run 和 character:distill IPC handler 接收 projectId 参数
- [x] executeDistill 使用传入的 projectId 替代 ConfigStore 读取
- [x] 蒸馏结果返回前由主进程填充 projectId
- [x] saveDistillResults 不再从 store 补全 projectId
- [x] 前端蒸馏调用传入 writingStore.currentProjectId
- [x] 蒸馏中切换项目时结果写入原项目

### Task 3: WorldbookView `!` 非空断言修复
- [x] onAddKeyword 的 dialog.create 回调内重新检查 store.currentEntry null
- [x] 4 处 `store.currentEntry!` 替换为安全访问
- [x] 对话框打开期间切换条目无运行时崩溃

### Task 4: 导入大文件内存与重复读取
- [x] project:import 读取前检查文件大小，超 50MB 返回警告
- [x] import 校验通过后缓存 meta 到内存 Map
- [x] import-confirm 优先从缓存读取
- [x] 缓存项在 confirm 或 5 分钟后自动清理
- [x] 导入流程不重复读取 ZIP 文件

## 阶段二：类型安全修复

### Task 5: 补全类型定义消除 `as any`
- [x] WorldbookEntry 接口补充 atmosphere/narrativeFunction/metaphor/civilizationLogic/injectStats 字段
- [x] CharacterCard 接口补充 dialogueExamples 字段（含 DialogueExample 类型）
- [x] LLMConfig 接口补充 maxTokens 字段
- [x] fieldKey 联合类型包含 'dialogueExample'
- [x] WorldbookView.vue 10 处 `as any` 移除
- [x] main.ts 2 处 `as any` 移除（dialogueExamples + maxConcurrency）
- [x] distill-worker-entry.ts 1 处 `as any` 移除
- [x] LLMService.ts 1 处 `as any` 移除
- [x] ConfigStore.ts 3 处 `as any` 移除（apiConfig 兼容层统一）
- [x] npm run build 通过，5 处高严重度 as any 全部消除

### Task 6: tsconfig.electron.json 严格选项对齐
- [x] tsconfig.electron.json 启用 noUnusedLocals
- [x] tsconfig.electron.json 启用 noUnusedParameters
- [x] tsconfig.electron.json 启用 noFallthroughCasesInSwitch
- [x] 修复因严格选项暴露的未使用变量/参数
- [x] npm run build 通过

## 阶段三：错误处理与一致性修复

### Task 7: LLM 5xx 错误重试
- [x] callLocalAPI 重试条件含 5xx
- [x] callAPISync 重试条件含 5xx
- [x] callAPIStream 重试条件含 5xx
- [x] callAnthropicAPI 重试条件含 5xx
- [x] 5xx 使用更长退避时间（5 秒 vs 429 的 1 秒）

### Task 8: saveStyleCard 未处理 rejection
- [x] saveStyleCard catch 中不 re-throw
- [x] 失败时显示 message.error 用户提示
- [x] ControlsWrapper.vue / EditorPane.vue 调用处无 unhandled rejection

### Task 9: IPC 错误返回格式统一
- [x] 保留内部 try-catch 的 handler 返回含 code 字段
- [x] 冗余 try-catch 已移除
- [x] 所有 IPC 错误返回均含 { success, error, code } 三字段

## 阶段四：前端质量修复

### Task 10: v-for index 作 key 修复
- [x] FieldGroup.vue 使用稳定 key
- [x] ControlsWrapper.vue history 列表使用稳定 key
- [x] AppStatusBar.vue 使用稳定 key

### Task 11: style.ts watch 首次加载冗余写入
- [x] isInitialLoad 标志已添加
- [x] loadStyleCards 完成后才启用 watch 持久化
- [x] 首次加载不触发 setActiveForProject IPC

### Task 12: distill-worker-entry 定时器清理
- [x] pendingTimers 集合追踪活跃定时器
- [x] process.exit 前清理所有 pending 定时器
- [x] 请求完成后从集合移除

## 阶段五：LOW 优先级修复

### Task 13: sandbox 与 fire-and-forget catch
- [x] webPreferences 显式 sandbox: true
- [x] App.vue fire-and-forget Promise 补充 .catch()
- [x] WorldbookView.vue fire-and-forget Promise 补充 .catch()
- [x] StyleLabView.vue fire-and-forget Promise 补充 .catch()
- [x] 控制台无 unhandled rejection 警告

## 阶段六：最终验证

### Task 14: 构建与测试验证
- [x] npm run build 零错误零新增警告
- [x] npm test 全部通过
- [x] npm run test:e2e 全部通过

### Task 15: 打包验证
- [x] npm run repack 成功
- [x] 启动打包后应用无 [ERROR] 级别日志

## 审计覆盖检查
- [x] 8 个 HIGH 问题全部修复
- [x] 11 个 MEDIUM 问题全部修复
- [x] 9 个 LOW 问题全部修复（或明确标记为"可接受风险"）
- [x] 无新增 bug 引入
- [x] 代码遵循 LLM Coding Best Practices（简单优先、外科手术般精准修改）
