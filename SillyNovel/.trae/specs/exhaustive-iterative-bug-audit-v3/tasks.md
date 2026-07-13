# Tasks

本审计采用迭代式执行：每个 Task 完成后立即运行回归验证（vue-tsc + vite build + vitest），全部 Task 完成后进入第二轮迭代验证。

## 第一轮：13 维度穷尽审计

- [x] Task 1: 类型系统一致性审计（通过 vue-tsc -b --force 零错误验证）
  - [x] SubTask 1.1: 检查 NarrativeConstraint / StructuralStyle / AuthorFingerprint / StyleRole / StyleCard 接口定义与实际使用点
  - [x] SubTask 1.2: 验证 DB Row ↔ IPC ↔ Store ↔ UI 全链路类型一致
  - [x] SubTask 1.3: 扫描关键路径的 any 类型绕过（worker 入口、IPC handler 返回值除外）
  - [x] SubTask 1.4: 运行 vue-tsc -b --force 验证零错误

- [x] Task 2: LLM 交互路径完整性审计
  - [x] SubTask 2.1: 验证 continueWriting 的 styleRole 传递 narrativeConstraint（src/stores/writing.ts）
  - [x] SubTask 2.2: 验证 theater.send 的 styleRole 传递四层指纹（src/stores/theater.ts）
  - [x] SubTask 2.3: 验证 polishText 的 styleCard 深拷贝包含 narrativeConstraint
  - [x] SubTask 2.4: 验证 generateBranches / formatText 的 styleRole: undefined 设计意图
  - [x] SubTask 2.5: 验证 distill worker 不直接调用 LLM
  - [x] SubTask 2.6: 验证 style:analyze / style:generate-from-text IPC 返回 narrativeConstraint

- [x] Task 3: ContextWeaver 注入逻辑审计
  - [x] SubTask 3.1: 验证注入顺序（全局指令→L1→L2→L3→L4→世界书→角色卡）
  - [x] SubTask 3.2: 验证 getNarrativeConstraint 兼容两种形式
  - [x] SubTask 3.3: 验证 buildNarrativeConstraintSection 五字段全"不适用"返回空串
  - [x] SubTask 3.4: 验证 totalTokens > 32000 截断逻辑（project_memory 硬约束）
  - [x] SubTask 3.5: 验证 {{char:XX}} 占位符替换（project_memory 硬约束）

- [x] Task 4: 数据库读写一致性审计
  - [x] SubTask 4.1: 验证 migration 011 创建 narrative_constraint_json 列
  - [x] SubTask 4.2: 验证 4 处 INSERT INTO style_roles 包含 narrative_constraint_json
  - [x] SubTask 4.3: 验证 styleCardToRow 序列化逻辑
  - [x] SubTask 4.4: 验证 styleRowToCard 反序列化逻辑
  - [x] SubTask 4.5: 验证软删除一致性（characters/worldbook/projects/chapters/style_cards）
  - [x] SubTask 4.6: 验证 volumes 表 INSERT 不含 is_deleted

- [x] Task 5: IPC 处理完整性审计
  - [x] SubTask 5.1: 验证 style:* / theater:* / ai:* / chapter:* / character:* / worldbook:* IPC handler 全部含 try-catch
  - [x] SubTask 5.2: 验证 catch 块记录 logger 日志
  - [x] SubTask 5.3: 验证错误返回使用中文提示
  - [x] SubTask 5.4: 验证 preload.ts 与 preload.cjs 的 IPC 暴露一致

- [x] Task 6: 前端 UI 与 design tokens 合规审计
  - [x] SubTask 6.1: 扫描所有 .vue 文件 `<style>` 块的硬编码颜色值
  - [x] SubTask 6.2: 扫描遗留的 max-height: 40vh
  - [x] SubTask 6.3: 验证 2K 分辨率媒体查询存在且字号调整合规
  - [x] SubTask 6.4: 验证 titlebar 背景使用 --bg-base-default

- [x] Task 7: 错误处理与日志审计
  - [x] SubTask 7.1: 验证所有 IPC handler 含 try-catch
  - [x] SubTask 7.2: 验证 API 调用含 try-catch
  - [x] SubTask 7.3: 验证数据库操作含 try-catch
  - [x] SubTask 7.4: 验证错误提示中文，不暴露技术栈

- [x] Task 8: 事件监听器泄漏审计
  - [x] SubTask 8.1: 扫描所有 onMounted 注册的事件监听器
  - [x] SubTask 8.2: 验证 onUnmounted 中对应的 removeEventListener
  - [x] SubTask 8.3: 验证防抖/节流定时器在 onUnmounted 中清理

- [x] Task 9: 并发竞态保护审计
  - [x] SubTask 9.1: 验证 writing.ts 的 loadRequestId / continueWritingToken / polishToken / formatToken / generateBranchesToken
  - [x] SubTask 9.2: 验证 theater.ts 的 loadRequestId / sendMessageToken / loadSceneToken / sceneWatchToken
  - [x] SubTask 9.3: 验证过期请求回调静默丢弃
  - [x] SubTask 9.4: 验证 finally 块检查 token 一致性后重置 isGenerating

- [x] Task 10: Vue 响应式与 IPC 序列化审计
  - [x] SubTask 10.1: 扫描所有跨 IPC 传递的 Vue reactive 对象
  - [x] SubTask 10.2: 验证使用 JSON.parse(JSON.stringify()) 深拷贝
  - [x] SubTask 10.3: 重点验证 styleRole / styleCard / sendParams / input 参数

- [x] Task 11: project_memory 硬约束逐项合规审计
  - [x] SubTask 11.1: 验证 ContextWeaver 处理顺序
  - [x] SubTask 11.2: 验证 {{char:XX}} 替换
  - [x] SubTask 11.3: 验证 totalTokens > 32000 截断
  - [x] SubTask 11.4: 验证 OpenAI 兼容端点 /v1/chat/completions SSE 流式
  - [x] SubTask 11.5: 验证信号量并发 maxConcurrency=3
  - [x] SubTask 11.6: 验证 AiTaskType / theater 模式 / ChatMessage.role 统一
  - [x] SubTask 11.7: 验证 IPC 实现完整性（style:*/theater:*/character:*/chapter:*/search:*/shortcut:*/worldbook:*/log:*/project:*/trash:*）

- [x] Task 12: Prompt 完整性审计
  - [x] SubTask 12.1: 验证 deep-style-extract.ts 第四层字段定义与 NarrativeConstraint 接口中文键一致
  - [x] SubTask 12.2: 验证黄金标准示例 5 字段值具体可操作
  - [x] SubTask 12.3: 验证强制要求清单包含"narrativeConstraint 5 字段全部必填"
  - [x] SubTask 12.4: 验证 StyleAnalyzer 解析逻辑与 Prompt 输出 schema 一致

- [x] Task 13: 跨功能交互验证
  - [x] SubTask 13.1: 验证续写流程注入叙事约束
  - [x] SubTask 13.2: 验证剧场模式注入三层+四层指纹
  - [x] SubTask 13.3: 验证仿写保留叙事约束
  - [x] SubTask 13.4: 验证风格检测与编辑器联动（防抖/忽略状态/滚动/选中）
  - [x] SubTask 13.5: 验证深度分析与风格检测协同
  - [x] SubTask 13.6: 验证 callStream taskId 过滤逻辑（async preload）

## 第二轮：迭代回归验证

- [x] Task 14: 第一轮修复回归验证
  - [x] SubTask 14.1: 运行 vue-tsc -b --force 零错误 ✓
  - [x] SubTask 14.2: 运行 vite build 零错误 ✓
  - [x] SubTask 14.3: 运行 vitest 全部通过（59/59）✓
  - [x] SubTask 14.4: check-preload-sync 通过 ✓

- [x] Task 15: 第二轮穷尽审计（迭代验证）— 共迭代 5 轮，第 5 轮零新问题
  - [x] SubTask 15.1: 第二轮审计发现 2 个新问题（character:create role 校验 + project:import SELECT is_deleted）
  - [x] SubTask 15.2: 第三轮审计发现 1 个新问题（saveCharacter role 校验）
  - [x] SubTask 15.3: 第四轮审计发现 1 个新问题（project:import-confirm role 校验）
  - [x] SubTask 15.4: 第五轮审计零新问题，全项目 characters.role 写入路径校验闭环 ✅
  - [x] SubTask 15.5: 审计完成（5 轮迭代，修复 15 个问题，最终零新问题）

## 迭代修复补充清单（第二轮至第五轮）

- [x] Fix 13（R2）: main.ts character:create 添加 role 运行时白名单校验
- [x] Fix 14（R2）: main.ts project:import SELECT 添加 AND is_deleted = 0
- [x] Fix 15（R3）: main.ts saveCharacter 添加 role 白名单校验
- [x] Fix 16（R4）: main.ts project:import-confirm 添加 role 白名单校验
- [x] Fix 12（R1回归）: ContextWeaver.ts MIN_HISTORY_ITEMS 10→20

## 第一轮修复清单（11 项）

- [x] Fix 1: preload.cjs character.distill 添加第三参数 projectId
- [x] Fix 2: StyleLabView.vue 删除两处 max-height: 40vh
- [x] Fix 3: TreeEntry.vue rgba(184,59,59,*) → var(--bg-brand) + color-mix
- [x] Fix 4: writing.ts generateBranches 新增 generateBranchesToken 竞态保护
- [x] Fix 5: ContextWeaver.ts 注入顺序 L1→L2→L3→L4 + {{char:XX}} 正则 + totalTokens 截断校验
- [x] Fix 6: main.ts 2 处 INSERT 补 4 个 JSON 列 + style:get-active-for-project SELECT 加 is_deleted=0
- [x] Fix 7: LLMService.ts 3 处 OpenAI 路径 max_tokens 添加默认回退 4096
- [x] Fix 8: style.ts watch(currentStyleId) + analyzeStyle 新增 token 竞态保护
- [x] Fix 9: theater.ts watch(sceneContext) + loadScene 新增 token 竞态保护
- [x] Fix 10: WriterView.vue/App.vue/ChapterTree.vue 硬编码颜色 → design tokens
- [x] Fix 11: project_memory.md 更新 characters.role CHECK 约束条目
- [x] Fix 12（回归）: ContextWeaver.ts MIN_HISTORY_ITEMS 10→20（匹配 10 轮=20 条）

# Task Dependencies

- Task 1-13 可并行执行（各维度独立）
- Task 14 依赖 Task 1-13 全部完成
- Task 15 依赖 Task 14 完成
- 若 Task 15 发现新问题，回到 Task 14 循环
