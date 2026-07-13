# SillyNovel 最终加固轮 Checklist

## 阶段一：架构加固

### Task 1: preload 同步校验
- [x] scripts/check-preload-sync.mjs 已创建，能解析两文件导出方法集并 diff
- [x] package.json build 脚本前置 check-preload-sync.mjs
- [x] preload.ts 新增方法不同步 .cjs 时 build 失败

### Task 2: tsconfig.electron.json 构建链路验证
- [x] tsconfig.json references 含 ./tsconfig.electron.json
- [x] electron-main 类型错误能被 vue-tsc -b 捕获

### Task 3: LLM 调用路径并发控制审计
- [x] 蒸馏 Worker requestLlm 路径有 acquire/release
- [x] 续写 callStream 路径有 acquire/release
- [x] 仿写 polishText 路径有 acquire/release
- [x] 深度分析各段请求路径有 acquire/release
- [x] 剧场推演 sendMessage 路径有 acquire/release
- [x] AI 写作建议 ai:analyze-writing 路径有 acquire/release
- [x] 无裸 fetch（绕过信号量的 LLM 调用）

## 阶段二：数据完整性

### Task 4: 软删除一致性审计
- [x] 全部 DELETE FROM 已列出并分类
- [x] characters/worldbook_entries/projects/chapters/style_roles 表无硬删除
- [x] character_fields/character_relations/volumes/chat_messages 表硬删除合理
- [x] 违规硬删除已修复为软删除

### Task 5: 导入导出 e2e 测试
- [x] scripts/test-import-export.mjs 已创建
- [x] package.json 含 test:e2e 脚本
- [x] 测试覆盖：角色+字段组+关系+世界书+章节+风格卡全表比对
- [x] 测试运行 exit code 0

## 阶段三：长期运行稳定性

### Task 6: Logger 日志自动清理
- [x] Logger.cleanOldLogs() 方法已实现
- [x] 初始化时调用一次 cleanOldLogs()
- [x] 写入后按计数器节流调用 cleanOldLogs()
- [x] 超过 7 天的日志文件被删除
- [x] 总大小超过 50MB 时最旧文件被删除

### Task 7: 应用退出资源释放
- [x] before-quit/will-quit 钩子中调用 DatabaseService.close()
- [x] DatabaseService.close() 执行 wal_checkpoint(TRUNCATE) 后 db.close()
- [x] 关闭应用后无 WAL 残留锁文件

### Task 8: 项目切换在途请求中止
- [x] 续写 callStream 的 AbortController 在项目切换时被 abort
- [x] 深度分析请求在项目切换/卸载时被 abort
- [x] 蒸馏 Worker 在项目切换时被 terminate 或 abort
- [x] 剧场 sendMessage 和 polishText 有取消机制
- [x] 无旧项目结果污染新项目状态

## 阶段四：用户体验

### Task 9: IPC handler withErrorHandler 迁移
- [x] 全部 ipcMain.handle/on 已统计总数
- [x] project:* / chapter:* / character:* / worldbook:* 已迁移
- [x] style:* / theater:* / ai:* / db:* 已迁移
- [x] distill:* / deep:* / settings:* / log:* 已迁移
- [x] trash:* / search:* / shortcut:* / window:* / app:* 已迁移
- [x] withErrorHandler 覆盖率接近 100%
- [x] 迁移后 npm run build 无类型错误

### Task 10: 蒸馏分段进度反馈
- [x] DistillWorker.run() 各阶段推送 progress 消息
- [x] distill-worker-entry.ts 各阶段处理函数发送 progress
- [x] 主进程转发 distill:progress 事件到渲染进程
- [x] 前端 UI 监听 distill:progress 展示阶段名称和进度条
- [x] 蒸馏过程有明确的"正在处理中"状态

## 阶段五：可维护性

### Task 11: 核心业务逻辑单元测试
- [x] ContextWeaver.test.ts 覆盖消息组装顺序、token 截断、占位符替换、worldbook 注入
- [x] Semaphore.test.ts 覆盖 acquire/release 配对、并发上限、下界保护、setMax、abortSignal
- [x] LLMService.test.ts（mock fetch）覆盖成功/失败/重试/超时/SSE 解析
- [x] AiPolisher.test.ts（mock LLM）覆盖 try/catch 兜底、changed 判断、originalText 保留
- [x] npm test 全部通过

### Task 12: 死代码与未使用依赖扫描
- [x] ts-prune 扫描完成，未使用导出已人工确认
- [x] 未引用的 Vue 组件已扫描确认
- [x] depcheck 扫描完成，未使用依赖已人工确认
- [x] 确认的死代码已删除
- [x] npm run build 通过无新增警告

## 阶段六：最终验证

### Task 13: 构建验证
- [x] npm run build 零错误（vue-tsc -b + vite build）
- [x] 全部类型错误已修复

### Task 14: 测试验证
- [x] npm test 全部通过
- [x] npm run test:e2e 全部通过

### Task 15: 打包验证
- [x] npm run repack 成功
- [x] 启动打包后应用无运行时错误

## 加固覆盖检查
- [ ] 12 项后续修复方向全部覆盖
- [ ] 架构加固（preload 同步 / tsconfig 链路 / 并发控制）完成
- [ ] 数据完整性（软删除一致 / 导入导出 e2e）完成
- [ ] 长期运行稳定性（日志轮转 / 退出释放 / 请求中止）完成
- [ ] 用户体验（IPC 标准化 / 蒸馏进度）完成
- [ ] 可维护性（单元测试 / 死代码清理）完成
- [ ] 无新增 bug 引入
- [ ] 代码遵循 LLM Coding Best Practices（简单优先、外科手术般精准修改）
