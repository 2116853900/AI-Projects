# Tasks

## 阶段一：架构加固（验证 + 修复，可并行）

- [x] Task 1: preload.cjs ↔ preload.ts 构建时同步校验
  - [x] SubTask 1.1: 创建 `scripts/check-preload-sync.mjs` 脚本，解析 preload.ts 和 preload.cjs 的导出方法名集合，diff 比对，不一致时 exit(1) 并输出差异
  - [x] SubTask 1.2: 在 `package.json` 的 `build` 脚本前插入 `node scripts/check-preload-sync.mjs &&` 前置校验
  - 验证：在 preload.ts 临时新增方法不同步 .cjs → `npm run build` 失败；同步后通过

- [x] Task 2: 验证 tsconfig.electron.json 接入构建链路
  - [x] SubTask 2.1: 确认 `tsconfig.json` 的 references 含 `./tsconfig.electron.json`
  - [x] SubTask 2.2: 在 electron-main/ 临时插入类型错误 → `npm run build` 报错 → 移除临时错误
  - 验证：electron-main 类型错误能被 vue-tsc -b 捕获

- [x] Task 3: 审计全部 LLM 调用路径并发控制完整性
  - [x] SubTask 3.1: Grep 搜索全部 `fetch(` 调用，确认 LLM 相关 fetch 均在 `acquire()/release()` 包裹内
  - [x] SubTask 3.2: 审计 6 条路径：蒸馏 Worker（distill-worker-entry requestLlm）、续写（writing.ts callStream）、仿写（polishText）、深度分析（DeepAnalysisPanel 各段请求）、剧场推演（theater.ts sendMessage）、AI 写作建议（ai:analyze-writing handler）
  - [x] SubTask 3.3: 修复发现的绕过信号量的路径（补充 acquire/release）
  - 验证：6 条路径均有 acquire/release 配对，无裸 fetch

## 阶段二：数据完整性（审计 + e2e 测试，可并行）

- [x] Task 4: 全局软删除一致性审计
  - [x] SubTask 4.1: Grep 搜索全部 `DELETE FROM`，列出每一处及其操作的表
  - [x] SubTask 4.2: 对照表清单：有 is_deleted 列的表（characters/worldbook_entries/projects/chapters/style_roles）必须软删除；无 is_deleted 列的表（character_fields/character_relations/volumes/chat_messages）可硬删除
  - [x] SubTask 4.3: 修复违规硬删除（将有 is_deleted 的表改为 UPDATE ... SET is_deleted = 1, deleted_at = datetime('now')）
  - 验证：所有 DELETE FROM 仅作用于无 is_deleted 的表

- [x] Task 5: 导入导出端到端测试脚本
  - [x] SubTask 5.1: 创建 `scripts/test-import-export.mjs`，调用 IPC 或直接操作 DB：创建测试项目（含角色+字段组+关系+世界书+章节+风格卡）→ 导出 .sillynovel → 清空 DB → 导入 → 逐表 SELECT 比对
  - [x] SubTask 5.2: 在 package.json 增加 `"test:e2e": "node scripts/test-import-export.mjs"` 脚本
  - 验证：脚本运行后输出"全部表数据一致"，exit code 0

## 阶段三：长期运行稳定性（可并行）

- [x] Task 6: Logger 日志自动清理
  - [x] SubTask 6.1: 修改 `electron-main/services/Logger.ts`，新增 `cleanOldLogs()` 方法：扫描日志目录，删除超过 7 天的文件，若总大小超 50MB 则按最旧优先删除至阈值以下
  - [x] SubTask 6.2: 在 Logger 初始化时调用一次 cleanOldLogs()，在每次写入文件后按计数器节流（每 100 次写检查一次）调用
  - 验证：模拟创建 8 天前日志 → 初始化 Logger → 旧文件被删除

- [x] Task 7: 应用退出资源释放审计
  - [x] SubTask 7.1: Grep 搜索 `app.on('before-quit')` / `app.on('will-quit')` / `app.on('window-all-closed')`，确认 DatabaseService.close() 被调用
  - [x] SubTask 7.2: 确认 DatabaseService.close() 执行 `db.pragma('wal_checkpoint(TRUNCATE)')` 后 `db.close()`，防止 WAL 残留
  - [x] SubTask 7.3: 修复缺失的 close 调用路径
  - 验证：关闭应用后 logs 无错误，DB 文件无 .wal/.shm 残留（或残留为空）

- [x] Task 8: 项目切换在途请求中止审计
  - [x] SubTask 8.1: 审计 `src/stores/writing.ts` 的项目切换逻辑，确认续写 callStream 的 AbortController 被 abort
  - [x] SubTask 8.2: 审计 DeepAnalysisPanel 的项目切换/卸载钩子，确认分析请求被 abort
  - [x] SubTask 8.3: 审计 DistillWorker 在项目切换时是否 terminate 或 abort（前轮已有 rejectPending，确认触发路径）
  - [x] SubTask 8.4: 审计 theater.ts sendMessage 和 polishText 的取消机制
  - [x] SubTask 8.5: 修复未中止的路径（补充 AbortController.abort 或 terminate 调用）
  - 验证：蒸馏中切换项目 → UI 显示"已取消"，无旧结果写入新项目

## 阶段四：用户体验（可并行）

- [x] Task 9: IPC handler 迁移至 withErrorHandler
  - [x] SubTask 9.1: Grep 搜索全部 `ipcMain.handle(` 和 `ipcMain.on(`，统计总数和已用 withErrorHandler 包裹的数量
  - [x] SubTask 9.2: 按模块分批迁移：project:* / chapter:* / character:* / worldbook:* / style:* / theater:* / ai:* / db:* / distill:* / deep:* / settings:* / log:* / trash:* / search:* / shortcut:* / window:* / app:*
  - [x] SubTask 9.3: 每批迁移后运行 `npm run build` 确认无类型错误
  - 验证：withErrorHandler 覆盖率从 13% 提升至 100%（86/86 全部包裹，无 ipcMain.on 事件监听型）

- [x] Task 10: 蒸馏分段进度反馈
  - [x] SubTask 10.1: 修改 `electron-main/workers/DistillWorker.ts`，在 run() 各阶段（characters/worldbuilding/style）开始时通过 worker.postMessage 向主进程推送进度，主进程转发 `distill:progress` 事件到渲染进程
  - [x] SubTask 10.2: 修改 `distill-worker-entry.ts`，在各阶段处理函数入口发送 `{ type: 'progress', stage, percent, message }` 消息
  - [x] SubTask 10.3: 修改前端 DistillStrip.vue（或对应 UI），监听 `distill:progress` 事件，展示当前阶段名称和进度条
  - 验证：启动蒸馏 → UI 显示"正在提取角色... 33%" → 阶段切换 → "正在提取世界书... 66%" → "正在提取风格... 100%"

## 阶段五：可维护性（可并行）

- [x] Task 11: 核心业务逻辑单元测试
  - [x] SubTask 11.1: 创建 `src/__tests__/ContextWeaver.test.ts`，测试 weaveContext 的消息组装顺序、token 截断、{{char:XX}} 替换、worldbook 注入
  - [x] SubTask 11.2: 创建 `src/__tests__/Semaphore.test.ts`，测试 acquire/release 配对、并发上限、下界保护、setMax 动态调整、abortSignal 中断
  - [x] SubTask 11.3: 创建 `src/__tests__/LLMService.test.ts`，mock fetch 测试 callLLM 的成功/失败/重试/超时/SSE 解析
  - [x] SubTask 11.4: 创建 `src/__tests__/AiPolisher.test.ts`，mock LLM 调用测试 polish 的 try/catch 兜底、changed 判断、originalText 保留
  - 验证：`npm test` 全部通过，测试数量从 21 增至覆盖 4 个核心模块

- [x] Task 12: 死代码与未使用依赖扫描
  - [x] SubTask 12.1: 运行 `npx ts-prune`（或 grep 分析）扫描未使用的导出，人工确认后删除
  - [x] SubTask 12.2: 扫描 `src/components/` 和 `src/views/` 中未被任何路由或 import 引用的 Vue 组件
  - [x] SubTask 12.3: 运行 `npx depcheck` 扫描未使用的 npm 依赖，人工确认后从 package.json 移除
  - [x] SubTask 12.4: 修复因删除导致的构建错误（如有）
  - 验证：`npm run build` 通过，无新增警告

## 阶段六：最终验证

- [x] Task 13: 构建验证（npm run build）零错误
  - [x] SubTask 13.1: 运行 `npm.cmd run build`
  - [x] SubTask 13.2: 修复全部类型错误
  - 验证：构建三产物全部成功

- [x] Task 14: 测试验证（npm test + npm run test:e2e）全部通过
  - [x] SubTask 14.1: 运行 `npm.cmd test`
  - [x] SubTask 14.2: 运行 `npm.cmd run test:e2e`（导入导出 e2e）
  - 验证：全部测试通过

- [x] Task 15: 打包验证（npm run repack）成功 + 启动无错误
  - [x] SubTask 15.1: 运行 `npm.cmd run repack`
  - [x] SubTask 15.2: 启动打包后应用，验证无运行时错误
  - 验证：repack 零错误完成，启动日志正常

# Task Dependencies
- 阶段一/二/三/四/五可完全并行（按模块分区，互不依赖）
- 阶段六（Task 13-15）依赖阶段一至五全部完成
- Task 12（死代码扫描）建议在 Task 9（IPC 迁移）之后执行，避免删除中间状态代码
- Task 11（单元测试）建议在 Task 3/8（并发审计、中止审计）之后执行，测试基于最终代码
