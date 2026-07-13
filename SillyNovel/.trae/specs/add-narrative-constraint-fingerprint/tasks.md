# Tasks

- [x] Task 1: 数据结构 + DB 迁移 + 类型透传
  - [ ] SubTask 1.1: 新建迁移文件 `electron-main/db/migrations/011_add_narrative_constraint_fingerprint.sql`，为 `style_roles` 表添加 `narrative_constraint_json TEXT` 列
  - [ ] SubTask 1.2: 在 `electron-main/types/index.ts` 新增 `NarrativeConstraint` 接口（5 个 string 中文键字段：描写精度边界/情感呈现禁区/信息释放节制/对话沉默规则/高潮收束克制）；为 `StyleRole` 接口新增 `narrativeConstraintJson?: string` 字段；为 `StyleCard` 接口新增 `narrativeConstraint?: NarrativeConstraint` 字段
  - [ ] SubTask 1.3: 在 `src/stores/style.ts` 同步新增 `NarrativeConstraint` 接口与 `StyleCard.narrativeConstraint?` 字段
  - [ ] SubTask 1.4: 修改 `electron-main/main.ts` 的 `styleCardToRow`：新增 `narrative_constraint_json` 字段的 JSON 序列化（空值存 NULL，参考 `structural_style_json` 处理模式）
  - [ ] SubTask 1.5: 修改 `electron-main/main.ts` 的 `styleRowToCard`：新增 `narrative_constraint_json` 字段的 JSON 反序列化（NULL/解析失败返回 undefined）
  - [ ] SubTask 1.6: 修改 `electron-main/main.ts` 中所有 `INSERT INTO style_roles` 语句（含新建、保存、generateFromText、项目复制 4 处）：列清单与 VALUES 占位符与 ON CONFLICT 更新子句同步扩展 `narrative_constraint_json`
  - [ ] SubTask 1.7: 验证旧数据库加载不含新列数据时 `narrativeConstraint` 为 undefined，不影响原有三层指纹行为

- [x] Task 2: 深度分析 Prompt 扩展
  - [ ] SubTask 2.1: 在 `electron-main/prompts/deep-style-extract.ts` 末尾追加"第四层：narrativeConstraint 字段定义"章节，定义 5 个中文键 string 字段（描写精度边界/情感呈现禁区/信息释放节制/对话沉默规则/高潮收束克制），并嵌入用户提供的完整提取指令文本
  - [ ] SubTask 2.2: 在 Prompt 的黄金标准示例 JSON 中追加 `narrativeConstraint` 对象（刘慈欣《镜子》5 字段示例：心理描写被完全避免/日常动作禁止精确修饰/情感渲染被完全禁止/单句对白不超过50字/避免情感总结和道德升华）
  - [ ] SubTask 2.3: 在 Prompt 的输出格式 schema 中追加 `narrativeConstraint` 顶层对象及其 5 字段结构
  - [ ] SubTask 2.4: 在 Prompt 的强制要求清单中新增第 14 条："narrativeConstraint 的 5 个字段全部必填，字段值必须为具体可操作的规则描述或'不适用'，不可为空字符串或'无'/'没有'"
  - [ ] SubTask 2.5: 修改 `electron-main/services/StyleAnalyzer.ts`：解析 LLM 返回 JSON 中的 `narrativeConstraint` 对象；对空字符串/"无"/"没有"规范化为"不适用"；将 `narrativeConstraint` 一并随分析结果返回
  - [ ] SubTask 2.6: 修改 `src/stores/style.ts` 的 `analyzeStyle` action：写入 `currentStyle.value.narrativeConstraint = result.narrativeConstraint`（LLM 未返回时为 undefined，清空旧值），随后调用 `saveStyleCard` 持久化

- [x] Task 3: ContextWeaver 叙事约束注入
  - [ ] SubTask 3.1: 在 `electron-main/services/ContextWeaver.ts` 新增 `getNarrativeConstraint(style: StyleRole | undefined): NarrativeConstraint | null` 辅助函数，兼容 `narrativeConstraintJson` JSON 字符串与 `narrativeConstraint` 对象两种形式（参考 `getAuthorFingerprint` 实现）
  - [ ] SubTask 3.2: 新增 `buildNarrativeConstraintSection(style: StyleRole | undefined): string` 函数：当 `narrativeConstraint` 为 null 或五字段全为"不适用"/空时返回空字符串；否则构建以"【叙事约束·你必须严格遵守的克制边界】"开头的段落，含说明段 + 5 字段 `- 字段名：值` 列表 + "如果某项规则标注'不适用'，则忽略该项，按常规方式处理。"结尾
  - [ ] SubTask 3.3: 在 `weaveContext` 函数中，于技术性风格指纹注入块（步骤 6）之后、system 位置世界书条目（步骤 7）之前，插入叙事约束块注入（步骤 7，原步骤 7-9 顺延为 8-10）
  - [ ] SubTask 3.4: 添加 `logger.debug` 日志：注入时记录字段数与 token 估算

- [x] Task 4: 风格卡编辑面板叙事约束折叠区
  - [ ] SubTask 4.1: 新建 `src/views/style-lab/NarrativeConstraintEditor.vue`，参考 `AuthorFingerprintEditor.vue` 结构（`<details>` 折叠 + `.substyle-section` + `.substyle-details` + `grid-template-rows: auto 0fr/1fr` 动画 + `.fingerprint-textarea` + `v-auto-resize`）
  - [ ] SubTask 4.2: 折叠标题为"叙事约束指纹（克制与留白规则）"，展开内容为 5 个 textarea（从上到下：描写精度边界/情感呈现禁区/信息释放节制/对话沉默规则/高潮收束克制）
  - [ ] SubTask 4.3: 每个 textarea 附占位符，显示字段定义与简短示例（参考用户原文中的占位符文案）
  - [ ] SubTask 4.4: 实现 5 个字段的 v-model computed（get 读 `styleStore.currentStyle?.narrativeConstraint?.['字段名']`，set 时若 `narrativeConstraint` 不存在则初始化为 5 字段空字符串对象）
  - [ ] SubTask 4.5: 实现防抖 600ms 自动保存（watch 5 字段变化，防抖后调用 `styleStore.saveStyleCard(style)`，与 `StructuralStyleEditor.vue` 节奏一致）
  - [ ] SubTask 4.6: 样式完全使用 design tokens，与 `AuthorFingerprintEditor.vue` 视觉风格一致；移除任何 `max-height: 40vh` 与内部 scrollbar 样式（避免内容遮挡，与项目历史 bug 修复保持一致）
  - [ ] SubTask 4.7: 修改 `src/views/StyleLabView.vue`：在 `<AuthorFingerprintEditor />` 之后引入 `<NarrativeConstraintEditor />`；在 `<script setup>` 中导入组件

- [x] Task 5: 风格检测工具 - 动态规则生成器
  - [ ] SubTask 5.1: 新建 `src/services/styleChecker.ts`，定义 `NarrativeConstraint` 类型与 `StyleIssue` 接口（字段：type/color/position/segment/rule/suggestion/ignored）
  - [ ] SubTask 5.2: 实现 `generateRules(nc: NarrativeConstraint | undefined): DetectionRule[]`：8 类检测项动态生成，每项含字段名、关键词正则、扫描函数、颜色、问题类型、建议模板；字段为"不适用"或空时对应检测项不生成
  - [ ] SubTask 5.3: 实现装饰性技术描写检测：扫描"走/拿/放/坐/站/喝/敲"等日常动词周围（前后 10 字符窗口）是否出现"分贝/频率/角度/秒数/赫兹/度"等物理量词
  - [ ] SubTask 5.4: 实现情感词侵入检测（内省动词：感到/意识到/觉得/心中/涌起/内心/似乎/仿佛）、情感直抒检测（愤怒/悲伤/恐惧/喜悦/绝望/痛苦）、情感呈现方式检测（无生理反应伴随的纯情感描述）
  - [ ] SubTask 5.5: 实现对白长度检测：从描述中正则提取数字（如"50 字"/"30 字"）作为阈值，默认 50 字；扫描单句对白长度超阈值的位置
  - [ ] SubTask 5.6: 实现对话无沉默检测：扫描连续 >5 轮对话无沉默/动作插入（沉默标识：省略号、破折号中断、动作描写插入）
  - [ ] SubTask 5.7: 实现结尾总结句检测（结尾段落含"从此/最终/这意味着/终于/永远/再也/一切"）、结尾宁静意象检测（夕阳/星空/钟声/晚风/夜色/晨曦）
  - [ ] SubTask 5.8: 实现 `scanText(text: string, rules: DetectionRule[]): StyleIssue[]`：遍历规则，对每条规则调用对应扫描函数，去重合并结果，按位置排序
  - [ ] SubTask 5.9: 单元验证：对一段含多种过度痕迹的测试文本运行扫描，确认 8 类问题项被正确识别；对《镜子》原文运行扫描，确认无误报

- [x] Task 6: 风格检测工具 - UI 集成
  - [ ] SubTask 6.1: 在 `src/views/writer/FloatingToolbar.vue` 工具栏新增"风格检测"按钮（位于"排版"按钮之后），点击触发 `store.toggleStyleCheck()` 或 emit 事件
  - [ ] SubTask 6.2: 新建 `src/views/writer/StyleCheckPanel.vue`：右侧面板，显示问题列表，每条含问题类型/位置/违反规则/建议/修改按钮/忽略按钮；顶部"一键忽略全部"按钮；空状态显示"未发现问题"或"请先选择含叙事约束的风格卡"
  - [ ] SubTask 6.3: 修改 `src/views/WriterView.vue`：接入 `StyleCheckPanel`，监听"风格检测"按钮触发时调用 `styleChecker` 扫描 `editorContent`，将 issues 传入面板
  - [ ] SubTask 6.4: 编辑器高亮渲染：在 `EditorSurface.vue` 或编辑器渲染层根据 issues 的 position 区间应用 4 色 CSS 高亮（蓝/红/黄/橙），通过 design tokens 定义高亮色变量
  - [ ] SubTask 6.5: 点击问题项 → 编辑器自动滚动到对应位置（通过 position 计算偏移并 `scrollIntoView`）
  - [ ] SubTask 6.6: "修改"按钮 → 进入编辑模式（聚焦对应 textarea 区段）；"忽略"按钮 → 标记该项 ignored=true，高亮消失；"一键忽略全部" → 全部 ignored=true，清除所有高亮
  - [ ] SubTask 6.7: 当 `editorContent` 或激活风格卡变化时，自动重新扫描（防抖 500ms）；忽略状态在新一轮扫描中保留（按 position+type 键匹配）
  - [ ] SubTask 6.8: UI 风格与 writer 模块其他面板一致（使用 design tokens，2K 分辨率适配，深色模式兼容）

- [x] Task 7: 构建与验证
  - [ ] SubTask 7.1: 运行 `npm run build`（vue-tsc + vite build），确保零 TypeScript 错误、零构建错误
  - [ ] SubTask 7.2: 修复构建过程中暴露的类型不匹配、缺失导入等问题
  - [ ] SubTask 7.3: 端到端验证：新建风格卡 → 运行深度分析（粘贴《镜子》节选）→ 确认 `narrativeConstraint` 5 字段被自动填充到编辑面板
  - [ ] SubTask 7.4: 端到端验证：激活含叙事约束的风格卡 → 触发续写 → 检查 ContextWeaver 输出的 system 消息含"【叙事约束·你必须严格遵守的克制边界】"块且位置正确
  - [ ] SubTask 7.5: 端到端验证：写作编辑器粘贴含过度痕迹的文本 → 点击"风格检测"→ 确认 4 色高亮与右侧问题列表正确呈现
  - [ ] SubTask 7.6: 端到端验证：点击问题项跳转、忽略、一键忽略全部交互正常
  - [ ] SubTask 7.7: 端到端验证：对《镜子》原文运行检测器，无误报

# Task Dependencies
- Task 2 依赖 Task 1（类型定义先行，Prompt 改动引用 NarrativeConstraint 类型）
- Task 3 依赖 Task 1（ContextWeaver 引用 NarrativeConstraint 类型与 StyleRole 新字段）
- Task 4 依赖 Task 1（前端 StyleCard.narrativeConstraint 字段先行）
- Task 5 依赖 Task 1（前端 NarrativeConstraint 类型先行）
- Task 6 依赖 Task 5（UI 调用 styleChecker 服务）
- Task 7 依赖 Task 1-6 全部完成
- Task 1 内部 SubTask 1.1-1.3 可并行；1.4-1.6 依赖 1.2/1.3 类型定义；1.7 验证依赖 1.6 完成
- Task 2 内部 SubTask 2.1-2.4 可并行修改 Prompt；2.5 依赖 2.1-2.4；2.6 依赖 2.5
- Task 4 与 Task 5 可并行（不同模块）
