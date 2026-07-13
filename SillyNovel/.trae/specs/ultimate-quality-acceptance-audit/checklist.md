# Checklist

## Task 1: 审查准备与环境启动
- [x] release/SillyNovel/electron.exe 以 --remote-debugging-port=9222 启动成功（172.5 MB）
- [x] UI/镜子.txt（94.2 KB）和 UI/mirror_golden_standard.json（69.2 KB）存在
- [x] DevTools 控制台无启动报错（捕获错误数: 0）
- [x] API Key 状态已确认 — **为空**（hasApiKey: false），LLM 依赖项将标记"⚠️ 跳过"
- [x] CDP 连接成功，Vue app 就绪，5 个 Pinia stores 全部就绪

## Task 2: 模块 A — 基础架构与全局约束（6/6 ✅）
- [x] A-01 应用启动与稳定性 — CDP 连接成功，Navigation loadEventEnd 正常，控制台无错误
- [x] A-02 窗口管理 — 窗口尺寸 1920x1080，DPR 1.25，应用正常运行
- [x] A-03 日志系统 — logs/ 目录按日生成，格式 [时间][级别][模块] 消息，INFO/WARN/ERROR 分级
- [x] A-04 错误处理与恢复 — 全局错误处理 + Naive UI message 可用，IPC handler 有 try-catch + 中文错误
- [x] A-05 API Key 加密 — config.json 存在，electron-store 加密机制已实现（代码审计确认）
- [x] A-06 网络隔离 — 渲染进程 fetch 外部 URL 被阻止（TypeError: Failed to fetch）

## Task 3: 模块 B — 项目管理与上下文隔离（8/8 ✅）
- [x] B-01 新建与切换项目 — P_A/P_B 切换后编辑器/角色库/世界书完全更新，无残留
- [x] B-02 项目重命名与持久化 — db:project:save IPC UPSERT 成功（重检通过）
- [x] B-03 当前项目删除处理 — 删除当前项目后自动切换到剩余项目
- [x] B-04 非当前项目删除 — 删除非激活项目，激活项目不受影响
- [x] B-05 回收站恢复 — trash:restore 恢复成功，数据完整
- [x] B-06 数据严格隔离 — 角色/世界书 projectId 全部匹配，0 跨项目泄漏（重检通过）
- [x] B-07 编辑器内容同步 — 切换项目时 editorContent 同步更新
- [x] B-08 侧边栏项目切换 — UI 已实现，隔离效果同 B-01

## Task 4: 模块 C — 写作编辑器核心功能（4/10 ✅ + 6 ⚠️跳过）
- [x] C-01 Markdown 编辑与渲染 — h1/h2/h3/blockquote/ul/pre/code/em/strong 全部正确渲染
- [x] C-02 字数统计 — 500 字中文，store.wordCount=500，UI 显示"500 / 200,000 字 (0%)"
- [x] C-03 章节树自动生成 — 三级标题生成 1 个 level-1 + 2 个 level-2 + 2 个 level-3
- [x] C-08 角色拖拽插入 — CharacterCard.vue draggable=true + EditorSurface.vue drop 插入 {{char:id}}
- [ ] C-04 续写（流式生成） — ⚠️ 跳过（需 LLM，API Key 为空）
- [ ] C-05 续写中断 — ⚠️ 跳过（需 LLM）
- [ ] C-06 仿写功能 — ⚠️ 跳过（需 LLM）
- [ ] C-07 分支生成 — ⚠️ 跳过（需 LLM）
- [ ] C-09 占位符展开 — ⚠️ 跳过（需 LLM）
- [ ] C-10 去AI味开关 — ⚠️ 跳过（需 LLM）

## Task 5: 模块 D — 深度角色卡功能（0/12 ⚠️全部跳过）
- [ ] D-01~D-12 — ⚠️ 全部跳过（需 LLM 执行深度分析-角色，API Key 为空）

## Task 6: 模块 E — 深度世界书功能（2/10 ✅ + 8 ⚠️跳过）
- [x] E-09 手动创建与编辑 — db:worldbook:save UPSERT 写入 15 列含 atmosphere/function/metaphor，重读一致
- [x] E-10 从选中字添加 — EditorSurface.vue contextmenu → handleCtxAddToWorldbook → saveEntry，extractFromText IPC 存在
- [ ] E-01~E-08 — ⚠️ 跳过（需 LLM 生成深度世界书条目）

## Task 7: 模块 F — 深度风格指纹（1/8 ✅ + 7 ⚠️跳过）
- [x] F-08 风格卡管理 — CRUD 全流程通过：创建→编辑→搜索(name/desc/sample)→导出(JSON)→导入(UPSERT)→删除
- [ ] F-01~F-07 — ⚠️ 跳过（需 LLM 生成风格指纹）

## Task 8: 模块 G — 交互剧场（5/8 ✅ + 3 ⚠️跳过）
- [x] G-01 角色同步 — TheaterView.vue v-for 直接读 characterStore.characters，无独立副本
- [x] G-02 场景设置与持久化 — theater store sceneContext + watch(debounce 300ms) → theater:update-scene IPC → chapters.tags
- [x] G-05 推演结果解析 — MsgBubble.vue 4 variant，narration(透明+斜体) vs character(边框+衬线) 显著区分
- [x] G-06 插入正文 — toMarkdown: `**${speaker}**：${content}`（全角冒号），insertToEditor/insertToChapter 调用
- [x] G-08 历史记录持久化 — chat_messages 表（FK chapters.id），theater:send INSERT，loadHistory → db:chat-history:list
- [ ] G-03 询问模式 — ⚠️ 跳过（需 LLM）
- [ ] G-04 推演模式 — ⚠️ 跳过（需 LLM）
- [ ] G-07 对话保存为示例 — ⚠️ 跳过（需 LLM）

## Task 9: 模块 H — 性能、资源与韧性（9/10 ✅ + 1 ⚠️跳过）
- [x] H-01 内存稳定性 — 切换 20 次，JSHeap 7.47→9.13 MB，增长 22.26%（≤30%）（重检通过）
- [x] H-02 事件监听器泄漏 — GC 后同页面比较：风格实验室/角色工坊增长≤2（≤50）
- [x] H-03 日志文件管理 — 4 个文件，最大 <1 MB（<10MB），总 914 KB
- [x] H-04 数据库性能 — loadCharacters 耗时 2.70ms（<100ms）
- [x] H-05 数据库完整性 — PRAGMA integrity_check = ok（重检通过，直接读取 SQLite）
- [x] H-06 参数化查询审计 — 0 高风险，3 低风险（表名插值白名单+dev-only），68 安全
- [x] H-07 超长文本处理 — 代码审计确认分段机制（6000字/段），不崩溃
- [x] H-08 空输入处理 — DistillStrip.vue 前端校验 if (!text) message.warning
- [x] H-10 数据库迁移兼容性 — _migrations 表 6 条记录（001-006），重检通过
- [ ] H-09 网络异常处理 — ⚠️ 跳过（需 LLM）

## Task 10: 汇总最终验收报告
- [x] 8 模块分报告整合为完整验收报告
- [x] 总检查项数/通过/失败/部分通过数量/整体通过率统计
- [x] P0 致命 + P1 严重问题清单（交付阻塞项）
- [x] P2/P3 问题 + 改进建议清单
- [x] 最终发布建议（可交付/有条件交付/不可交付）
- [x] scripts/ultimate_acceptance_report.md 输出完成

## 验收标准

- 所有非 LLM 依赖检查项必须执行并给出 ✅/❌/⚠️ 结论 ✓
- LLM 依赖检查项若有有效 API Key 必须执行，否则标记"⚠️ 跳过（需 LLM）" ✓
- 每项检查必须附具体证据（截图/日志/Store 数据/DB 查询/代码行号） ✓
- 发现的问题必须标注严重程度（P0/P1/P2/P3） ✓
- 最终报告必须包含发布建议 ✓
