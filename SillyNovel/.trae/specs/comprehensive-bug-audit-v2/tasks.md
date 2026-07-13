# Tasks

## 阶段一：分区并行审核（8 个审核任务）

- [x] Task 1: 审核主进程核心（main.ts + preload + IPC 一致性）
  - [x] SubTask 1.1: 审核 electron-main/main.ts 全部 IPC handler（签名、try-catch、中文提示、软删除、is_deleted 过滤、并发控制）
  - [x] SubTask 1.2: 审核 preload.cjs vs preload.ts vs electron.d.ts 三方一致性（方法清单、参数、返回类型）
  - [x] SubTask 1.3: 审核 ipc-utils.ts、S-01 导入/导出、S-02 窗口关闭、project CRUD、chapter CRUD
  - [x] SubTask 1.4: 审核 ai:call-stream / ai:call / ai:analyze-writing / ai:truncated 全链路
  - 验证：输出问题清单（文件:行号 + 严重度 + 描述 + 修复建议）

- [x] Task 2: 审核服务层 A（LLMService + ContextWeaver + Semaphore + apiService）
  - [x] SubTask 2.1: 审核 LLMService.ts — callCloudAPI/callLocalAPI/callAnthropicAPI 分支逻辑、SSE 流式解析、maxTokens、onTruncated、超时、重试
  - [x] SubTask 2.2: 审核 ContextWeaver.ts — 消息组装顺序、token 截断、worldbook 注入、{{char:XX}} 替换
  - [x] SubTask 2.3: 审核 Semaphore.ts — acquire/release 配对、并发上限、globalSemaphore 单例
  - [x] SubTask 2.4: 审核 apiService.ts — 与 LLMService 的关系、是否有重复逻辑
  - [x] SubTask 2.5: 验证 Ollama 本地模型集成：modelProvider 切换、请求 URL 构造、无 Authorization、并发上限调整
  - 验证：输出问题清单

- [x] Task 3: 审核服务层 B（Logger + ConfigStore + DatabaseService + AiPolisher + StyleAnalyzer + characterTransform + jsonUtils）
  - [x] SubTask 3.1: 审核 Logger.ts — sanitize 正则、stack 过滤、diskFull 探测、Proxy 延迟初始化、日志轮转
  - [x] SubTask 3.2: 审核 ConfigStore.ts — 明文存储、迁移逻辑、默认值
  - [x] SubTask 3.3: 审核 DatabaseService.ts — 连接管理、prepared statements、事务、PRAGMA
  - [x] SubTask 3.4: 审核 AiPolisher.ts — L3 后处理、originalText 保留、humanityLevel 联动
  - [x] SubTask 3.5: 审核 StyleAnalyzer.ts + characterTransform.ts + jsonUtils.ts
  - 验证：输出问题清单

- [x] Task 4: 审核 Worker + DB migrations
  - [x] SubTask 4.1: 审核 DistillWorker.ts — 消息类型、requestId、LLM 调用代理（不直接调用 LLM）
  - [x] SubTask 4.2: 审核 distill-worker-entry.ts — requestLlm/requestDialogueCompletion 的 requestId 生成与校验、globalSemaphore、超时
  - [x] SubTask 4.3: 审核 7 个 migration SQL — schema 一致性、is_deleted 列存在性、外键约束、CHECK 约束
  - [x] SubTask 4.4: 审核 MigrationService.ts — 迁移执行顺序、幂等性、回滚
  - 验证：输出问题清单

- [x] Task 5: 审核全部 Pinia Stores
  - [x] SubTask 5.1: 审核 writing.ts — continueWriting、callStream、loadChapters loadRequestId、autoSave 防抖、isDirty、truncatedWarning、editorContent 更新
  - [x] SubTask 5.2: 审核 theater.ts — loadHistory loadRequestId、sendMessage、insertToEditor
  - [x] SubTask 5.3: 审核 style.ts — loadStyleCards loadRequestId、setActiveForProject/getActiveForProject、currentStyleId 重置、watch 持久化
  - [x] SubTask 5.4: 审核 character.ts + worldbook.ts — loadRequestId catch 块守卫、软删除、跨项目隔离
  - [x] SubTask 5.5: 审核 settings.ts — 配置读写、响应式
  - 验证：输出问题清单

- [x] Task 6: 审核 writer 视图群（9 文件 4242 行）
  - [x] SubTask 6.1: 审核 DeepAnalysisPanel.vue(~1294行) — AbortController 生命周期、副本重命名、批量导入、进度推送、事件监听器配对
  - [x] SubTask 6.2: 审核 EditorSurface.vue(~663行) — editorContent 更新、{{char:XX}} 清理、truncatedWarning 显示、仿写触发
  - [x] SubTask 6.3: 审核 ChapterTree.vue(~631行) — 章节树操作、拖拽、软删除
  - [x] SubTask 6.4: 审核 ContextPanel.vue(~571行) — lastInjectionStatus 消费、世界书条目展示
  - [x] SubTask 6.5: 审核 WritingSuggestionsPanel.vue + EditorTabs.vue + FloatingToolbar.vue + PolishComparePanel.vue + BranchPanel.vue + WriterView.vue
  - 验证：输出问题清单

- [x] Task 7: 审核 characters + style-lab + worldbook + theater 视图群
  - [x] SubTask 7.1: 审核 characters/ 目录（8 文件，重点 DetailPanel.vue + CharacterCard.vue + DistillStrip.vue + RelationshipGraphSection.vue）
  - [x] SubTask 7.2: 审核 style-lab/ 目录（22 文件，重点 ControlsWrapper.vue + StyleListWrapper.vue + EditorPane.vue）
  - [x] SubTask 7.3: 审核 worldbook/ 目录（13 文件）+ WorldbookView.vue
  - [x] SubTask 7.4: 审核 theater/ 目录（61 文件）+ TheaterView.vue
  - [x] SubTask 7.5: 审核 CharacterWorkshop.vue + SettingsView.vue
  - 验证：输出问题清单

- [x] Task 8: 审核 components + App.vue + 配置 + 类型
  - [x] SubTask 8.1: 审核 App.vue(~735行) — onCheckDirty/onSaveBeforeClose 注册、路由守卫、NaiveProvider 包裹
  - [x] SubTask 8.2: 审核 components/ 15 个基础组件 — props/emits/v-model 一致性
  - [x] SubTask 8.3: 审核 src/types/electron.d.ts — 与 preload.ts/preload.cjs/main.ts 的类型一致性
  - [x] SubTask 8.4: 审核 vite.config.ts + tsconfig*.json + package.json build 配置 + vitest.config.ts
  - [x] SubTask 8.5: 审核 router/index.ts — 路由守卫、懒加载
  - 验证：输出问题清单

## 阶段二：交叉验证与汇总

- [x] Task 9: IPC 四方一致性交叉验证
  - [x] SubTask 9.1: 提取 main.ts 所有 ipcMain.handle/on 通道清单
  - [x] SubTask 9.2: 提取 preload.cjs 所有 ipcRenderer.invoke/on/send 通道清单
  - [x] SubTask 9.3: 提取 preload.ts 通道清单，与 preload.cjs 对比
  - [x] SubTask 9.4: 提取 electron.d.ts 类型声明，与实际实现对比
  - [x] SubTask 9.5: 提取各 Store 中 window.silly.* 调用，验证通道名与参数匹配
  - 验证：输出不一致清单

- [x] Task 10: 汇总问题清单并分级
  - [x] SubTask 10.1: 合并 8 个审核任务的问题清单
  - [x] SubTask 10.2: 去重、按严重度排序（🔴→🟠→🟡→🔵）
  - [x] SubTask 10.3: 标注每个问题的复现路径和修复建议
  - [x] SubTask 10.4: 输出最终审核报告（audit-report.md）
  - 验证：审核报告包含全部发现，无遗漏

# Task Dependencies
- Task 1-8 可完全并行（按模块分区，互不依赖）
- Task 9 依赖 Task 1-8 完成（需要各模块的 IPC 调用清单）
- Task 10 依赖 Task 1-9 全部完成
