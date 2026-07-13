# Tasks

## 阶段一：代码质量审计

- [x] Task 1: TypeScript 类型安全终审
  - [x] SubTask 1.1: 统计 electron-main/ 和 src/ 中残留 any 数量，标注高优先级 any（关键 API 参数/返回值）
  - [x] SubTask 1.2: 审计 distill-worker-entry.ts 类型守卫（isCharacterResult/isWorldbookResult/isStyleResult）对 null/typeof 的检查完备性
  - [x] SubTask 1.3: 审计非空断言 `!.` 使用安全性，逐一评估是否可能为 null/undefined
  - [x] SubTask 1.4: 审计 IPC 三方契约一致性（preload.ts 暴露 API / electron.d.ts 类型声明 / main.ts handler 实现）

- [x] Task 2: 错误处理一致性终审
  - [x] SubTask 2.1: 审计所有 ipcMain.handle/on 是否有 try-catch 包裹
  - [x] SubTask 2.2: 审计 IPC handler 失败路径返回字段与成功路径的对称性（taskId/success/error 字段）
  - [x] SubTask 2.3: 审计前端 IPC 调用的错误处理三种模式（console.error / message.error / throw）分布合理性
  - [x] SubTask 2.4: 审计 Logger 中 API Key 过滤与日志截断是否完整

- [x] Task 3: 死代码与废弃逻辑清理
  - [x] SubTask 3.1: 搜索未被引用的 import、变量、函数（0 引用的导出）
  - [x] SubTask 3.2: 搜索标记为 @deprecated 的 IPC 或方法，确认是否有替代实现
  - [x] SubTask 3.3: 搜索 TODO/FIXME/HACK 注释，评估是否需要处理

## 阶段二：UI 交互审计

- [x] Task 4: 视觉一致性终审
  - [x] SubTask 4.1: 扫描所有 .vue 文件 style 块中的硬编码颜色值（#XXXXXX / rgb / rgba），全部替换为设计 token
  - [x] SubTask 4.2: 扫描所有 .vue 文件 style 块中的硬编码字号（px/rem），除 tokens.css 外全部替换
  - [x] SubTask 4.3: 扫描所有 .vue 文件 style 块中的硬编码间距（padding/margin/gap 的 px 值），全部替换为 var(--spacer-*)
  - [x] SubTask 4.4: 验证 ui-components.css 共享类（.ui-btn-*/.ui-input/.ui-textarea/.ui-select）在所有视图中的使用率

- [x] Task 5: 交互状态完整性终审
  - [x] SubTask 5.1: 审计六大视图的 loading 状态覆盖（数据加载时是否有 loading 指示器）
  - [x] SubTask 5.2: 审计六大视图的 empty 状态覆盖（无数据时是否有空状态提示）
  - [x] SubTask 5.3: 审计六大视图的 error 状态覆盖（操作失败时是否有错误提示）
  - [x] SubTask 5.4: 审计按钮 hover/focus/active 三态完整性

- [x] Task 6: 滚动行为与响应式终审
  - [x] SubTask 6.1: 逐一检查六大视图各内容面板的 overflow 设置，确保内容超出时可滚动
  - [x] SubTask 6.2: 验证 2K 分辨率媒体查询覆盖全部视图（字体/间距/图标缩放）
  - [x] SubTask 6.3: 验证小屏（< 1024px）下布局不崩溃（最小可用宽度）
  - [x] SubTask 6.4: 审计滚动条样式统一性（scroll-hover 类使用）

## 阶段三：多页面协同审计

- [x] Task 7: 项目上下文绑定终审
  - [x] SubTask 7.1: 审计 writing.ts 在 currentProjectId 变化时的 abortInFlightRequests / loadProject / 状态重置
  - [x] SubTask 7.2: 审计 character.ts 的 loadCharacters 竞态保护 / saveDistillResults projectId 补全
  - [x] SubTask 7.3: 审计 worldbook.ts 的 loadEntries projectId 强制要求与空值保护
  - [x] SubTask 7.4: 审计 style.ts 的 watch(currentStyleId) 副作用与首次加载写入风险
  - [x] SubTask 7.5: 审计 theater.ts 的 refreshForProject / sendMessage token / loadHistory reqId

- [x] Task 8: 跨视图数据流终审
  - [x] SubTask 8.1: 审计角色工坊修改角色卡后，写作视图上下文面板和剧场视图角色列表是否同步更新
  - [x] SubTask 8.2: 审计世界书条目修改后，写作视图上下文面板和 ContextWeaver 注入是否同步
  - [x] SubTask 8.3: 审计风格卡切换后，写作视图和剧场视图是否使用新的风格参数
  - [x] SubTask 8.4: 审计 settings 变更（apiConfig/humanityLevel/aiLevel）后，writing/theater store 是否正确响应

## 阶段四：数据格式审计

- [x] Task 9: DB schema 完整性终审
  - [x] SubTask 9.1: 对比所有 migration SQL 与实际 INSERT/SELECT 语句的列对齐
  - [x] SubTask 9.2: 验证 characters 表全字段链路（DB → characterRowToCard → IPC → Store → DetailPanel）
  - [x] SubTask 9.3: 验证 worldbook_entries 表全字段链路（含 atmosphere/function/metaphor/civilizationLogic）
  - [x] SubTask 9.4: 验证 style_roles 表全字段链路（含 style_fingerprint_json 9 字段 + structuralStyle + authorFingerprint + narrativeConstraint）
  - [x] SubTask 9.5: 验证 chat_messages 表全字段链路（含 speaker_id/char_class/tokens）

- [x] Task 10: 软删除与序列化终审
  - [x] SubTask 10.1: 全局搜索所有 SELECT 语句，确认 characters/worldbook/projects/chapters/style_cards 表均含 WHERE is_deleted = 0
  - [x] SubTask 10.2: 全局搜索所有 DELETE 语句，确认均使用 UPDATE SET is_deleted = 1 软删除
  - [x] SubTask 10.3: 审计 Vue reactive proxy 对象在 IPC 序列化前是否通过 JSON.parse(JSON.stringify()) 深拷贝
  - [x] SubTask 10.4: 验证 volumes 表 INSERT 不含 is_deleted 列（该表无此列）

## 阶段五：应用逻辑审计

- [x] Task 11: ContextWeaver 消息编织终审
  - [x] SubTask 11.1: 审计 shouldInjectArbitrationFramework 对 narrativeTemperature/technicalMode/空对象的检测正确性
  - [x] SubTask 11.2: 审计 buildL3Block 对 emotionalResonance 空字符串的处理（trim() 非空才注入）
  - [x] SubTask 11.3: 审计 buildL3Block 对 additionalConstraints 数组/字符串两种类型的处理
  - [x] SubTask 11.4: 审计 token 截断逻辑（totalTokens > 32000 时移除最早历史保留最新 10 轮）
  - [x] SubTask 11.5: 审计 {{char:XX}} 占位符替换正则 /\{\{char:(.+?)\}\}/g 的正确性

- [x] Task 12: AiPolisher 与 LLM 调用链路终审
  - [x] SubTask 12.1: 审计 AiPolisher 四档强度触发条件（aiLevel 为 medium/heavy 时触发 L3）
  - [x] SubTask 12.2: 审计 AiPolisher 剧场豁免逻辑（剧场模式不改写对话）
  - [x] SubTask 12.3: 审计 LLMService OpenAI/Anthropic 路径对称性（重试/超时/截断检测/错误处理）
  - [x] SubTask 12.4: 审计 SSE 解析（data: 前缀、[DONE] 标记、空 chunk、JSON.parse try-catch）
  - [x] SubTask 12.5: 审计 callStream taskId 过滤逻辑（async preload 获取 taskId 后过滤）
  - [x] SubTask 12.6: 审计信号量并发控制（maxConcurrency=3, Semaphore max=3/2）

- [x] Task 13: 深度分析 Worker 终审
  - [x] SubTask 13.1: 审计 DistillWorker.ts 的 exit/error/message 事件处理
  - [x] SubTask 13.2: 审计 activeDistillWorker 单例防并发
  - [x] SubTask 13.3: 审计 executeDistill 从 lastOpenedProjectId 读取 vs 前端 currentProjectId 一致性
  - [x] SubTask 13.4: 审计 distill-worker-entry.ts 中 process.exit 与 pending 监听器清理
  - [x] SubTask 13.5: 审计蒸馏 maxTokens=8192 设置
  - [x] SubTask 13.6: 审计 extractCompleteJsonObjects 截断处理与 3 次重试

## 阶段六：回归验证

- [x] Task 14: 编译与测试回归
  - [x] SubTask 14.1: vue-tsc (tsconfig.electron.json) 零错误
  - [x] SubTask 14.2: vue-tsc (tsconfig.app.json) 零错误
  - [x] SubTask 14.3: vitest 全部通过
  - [x] SubTask 14.4: check-preload-sync 通过

- [x] Task 15: 打包与启动验证
  - [x] SubTask 15.1: repack 打包成功零错误
  - [x] SubTask 15.2: 启动验证通过（日志无 ERROR，进程正常启动）

# Task Dependencies
- Task 1-13 可并行执行（独立审计维度）
- Task 14 依赖 Task 1-13 全部完成（修复后再回归）
- Task 15 依赖 Task 14 通过
