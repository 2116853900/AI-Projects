# 地毯式全面 Bug 审核 Checklist

## 阶段一：分区并行审核

### Task 1: 主进程核心
- [x] main.ts 全部 IPC handler 已审查（签名、try-catch、中文提示、软删除、is_deleted 过滤、并发控制）
- [x] preload.cjs vs preload.ts vs electron.d.ts 三方一致性已验证
- [x] ipc-utils.ts、S-01 导入/导出、S-02 窗口关闭、project/chapter CRUD 已审查
- [x] ai:call-stream / ai:call / ai:analyze-writing / ai:truncated 全链路已审查
- [x] 问题清单已输出（文件:行号 + 严重度 + 描述 + 修复建议）

### Task 2: 服务层 A
- [x] LLMService.ts callCloudAPI/callLocalAPI/callAnthropicAPI 分支逻辑已审查
- [x] SSE 流式解析、maxTokens、onTruncated、超时、重试已审查
- [x] ContextWeaver.ts 消息组装顺序、token 截断、worldbook 注入、{{char:XX}} 替换已审查
- [x] Semaphore.ts acquire/release 配对、并发上限、globalSemaphore 单例已审查
- [x] apiService.ts 与 LLMService 关系、重复逻辑已审查
- [x] Ollama 本地模型集成完整性已验证（modelProvider 切换、URL 构造、无 Authorization、并发上限）
- [x] 问题清单已输出

### Task 3: 服务层 B
- [x] Logger.ts sanitize 正则、stack 过滤、diskFull 探测、Proxy 延迟初始化已审查
- [x] ConfigStore.ts 明文存储、迁移逻辑、默认值已审查
- [x] DatabaseService.ts 连接管理、prepared statements、事务、PRAGMA 已审查
- [x] AiPolisher.ts L3 后处理、originalText 保留、humanityLevel 联动已审查
- [x] StyleAnalyzer.ts + characterTransform.ts + jsonUtils.ts 已审查
- [x] 问题清单已输出

### Task 4: Worker + DB migrations
- [x] DistillWorker.ts 消息类型、requestId、LLM 调用代理已审查
- [x] distill-worker-entry.ts requestId 生成与校验、globalSemaphore、超时已审查
- [x] 7 个 migration SQL schema 一致性、is_deleted 列、外键、CHECK 约束已审查
- [x] MigrationService.ts 迁移顺序、幂等性、回滚已审查
- [x] 问题清单已输出

### Task 5: 全部 Pinia Stores
- [x] writing.ts continueWriting、callStream、loadChapters loadRequestId、autoSave、isDirty、truncatedWarning 已审查
- [x] theater.ts loadHistory loadRequestId、sendMessage、insertToEditor 已审查
- [x] style.ts loadStyleCards loadRequestId、setActiveForProject/getActiveForProject、currentStyleId 重置已审查
- [x] character.ts + worldbook.ts loadRequestId catch 块守卫、软删除、跨项目隔离已审查
- [x] settings.ts 配置读写已审查
- [x] 问题清单已输出

### Task 6: writer 视图群
- [x] DeepAnalysisPanel.vue AbortController 生命周期、副本重命名、批量导入、进度推送、事件监听器配对已审查
- [x] EditorSurface.vue editorContent 更新、{{char:XX}} 清理、truncatedWarning 显示、仿写触发已审查
- [x] ChapterTree.vue 章节树操作、拖拽、软删除已审查
- [x] ContextPanel.vue lastInjectionStatus 消费、世界书条目展示已审查
- [x] WritingSuggestionsPanel + EditorTabs + FloatingToolbar + PolishComparePanel + BranchPanel + WriterView 已审查
- [x] 问题清单已输出

### Task 7: characters + style-lab + worldbook + theater 视图群
- [x] characters/ 目录（DetailPanel + CharacterCard + DistillStrip + RelationshipGraphSection 等 8 文件）已审查
- [x] style-lab/ 目录（ControlsWrapper + StyleListWrapper + EditorPane 等 22 文件）已审查
- [x] worldbook/ 目录（13 文件）+ WorldbookView.vue 已审查
- [x] theater/ 目录（61 文件）+ TheaterView.vue 已审查
- [x] CharacterWorkshop.vue + SettingsView.vue 已审查
- [x] 问题清单已输出

### Task 8: components + App.vue + 配置 + 类型
- [x] App.vue onCheckDirty/onSaveBeforeClose 注册、路由守卫、NaiveProvider 包裹已审查
- [x] components/ 15 个基础组件 props/emits/v-model 一致性已审查
- [x] electron.d.ts 与 preload.ts/preload.cjs/main.ts 类型一致性已审查
- [x] vite.config.ts + tsconfig + package.json build + vitest.config.ts 已审查
- [x] router/index.ts 路由守卫、懒加载已审查
- [x] 问题清单已输出

## 阶段二：交叉验证与汇总

### Task 9: IPC 四方一致性交叉验证
- [x] main.ts 所有 ipcMain.handle/on 通道清单已提取
- [x] preload.cjs 所有 ipcRenderer.invoke/on/send 通道清单已提取
- [x] preload.ts 通道清单已与 preload.cjs 对比
- [x] electron.d.ts 类型声明已与实际实现对比
- [x] 各 Store 中 window.silly.* 调用已验证通道名与参数匹配
- [x] 不一致清单已输出

### Task 10: 汇总问题清单并分级
- [x] 8 个审核任务的问题清单已合并
- [x] 问题已去重并按严重度排序（🔴→🟠→🟡→🔵）
- [x] 每个问题标注复现路径和修复建议
- [x] 最终审核报告已输出（audit-report.md），无遗漏

## 审核维度覆盖检查（每个文件都应检查）
- [x] 功能正确性（逻辑 bug、条件判断错误、返回值错误）
- [x] 类型安全（TypeScript 类型错误、any 滥用、类型断言不安全）
- [x] IPC 一致性（preload.cjs vs preload.ts vs main.ts vs electron.d.ts）
- [x] 错误处理（try-catch 完整性、中文提示、无技术栈泄露）
- [x] 资源泄漏（事件监听器、定时器、AbortController、数据库连接）
- [x] 竞态条件（async/await、loadRequestId、Promise 链）
- [x] 安全性（API Key 泄露、SQL 注入、XSS、路径遍历）
- [x] 性能（N+1 查询、不必要的响应式、大对象深拷贝）
- [x] 设计一致性（设计 token、软删除、并发控制、命名规范）
- [x] 边界条件（空数组、null/undefined、空字符串、超大输入）
