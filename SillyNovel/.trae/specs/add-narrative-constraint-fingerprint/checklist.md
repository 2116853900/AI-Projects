# Checklist

## 数据结构与持久化
- [x] 迁移文件 `011_add_narrative_constraint_fingerprint.sql` 已创建，为 `style_roles` 表添加 `narrative_constraint_json TEXT` 列
- [x] `electron-main/types/index.ts` 新增 `NarrativeConstraint` 接口（5 个 string 中文键字段）
- [x] `StyleRole` 接口新增 `narrativeConstraintJson?: string` 字段
- [x] `StyleCard` 接口（`electron-main/types/index.ts` 与 `src/stores/style.ts`）新增 `narrativeConstraint?: NarrativeConstraint` 字段
- [x] `styleCardToRow` 处理 `narrative_constraint_json` 序列化（空值存 NULL，参考 `structural_style_json` 模式）
- [x] `styleRowToCard` 处理 `narrative_constraint_json` 反序列化（NULL/解析失败返回 undefined）
- [x] 所有 `INSERT INTO style_roles` 语句（含新建、保存、generateFromText、项目复制 4 处）同步扩展 `narrative_constraint_json` 列与 ON CONFLICT 更新子句
- [x] 旧数据库加载不含新列数据时 `narrativeConstraint` 为 undefined，不影响原有三层指纹行为（NULL → undefined 兜底）
- [x] Vue reactive proxy 对象在 IPC 序列化前已通过 `JSON.parse(JSON.stringify())` 深拷贝（遵循 project_memory 约束）

## 深度分析提取
- [x] `deep-style-extract.ts` 追加"第四层：narrativeConstraint 字段定义"章节，含 5 字段定义与用户提供的完整提取指令
- [x] 黄金标准示例 JSON 追加 `narrativeConstraint` 对象（刘慈欣《镜子》5 字段示例）
- [x] 输出格式 schema 追加 `narrativeConstraint` 顶层对象结构
- [x] 强制要求清单新增 `narrativeConstraint` 5 字段必填、不可为空/"无"/"没有"的规则
- [x] `StyleAnalyzer.ts` 解析 LLM 返回的 `narrativeConstraint` 对象，对空值/"无"/"没有"规范化为"不适用"
- [x] `analyzeStyle` action 同步写入第四层 `narrativeConstraint` 并调用 `saveStyleCard` 持久化

## ContextWeaver 注入
- [x] 新增 `getNarrativeConstraint(style)` 辅助函数，兼容 JSON 字符串与对象两种形式
- [x] 新增 `buildNarrativeConstraintSection(style)` 函数，五字段全为"不适用"/空时返回空字符串
- [x] 注入文本以"【叙事约束·你必须严格遵守的克制边界】"开头，含说明段 + 5 字段列表 + "如果某项规则标注'不适用'，则忽略该项，按常规方式处理。"结尾
- [x] 注入位置在技术性风格指纹（步骤 6）之后、system 位置世界书条目之前
- [x] 注入时记录 `logger.debug` 日志（字段数与 token 估算）
- [x] 注入顺序符合 spec：全局指令 → L1 → 风格描述 → 作者思想 → 结构性 → 技术性 → 叙事约束 → 世界书 → 角色卡

## 风格卡编辑面板
- [x] 新建 `NarrativeConstraintEditor.vue`，UI 风格与 `AuthorFingerprintEditor.vue` / `StructuralStyleEditor.vue` 完全一致
- [x] 折叠标题为"叙事约束指纹（克制与留白规则）"
- [x] 5 个 textarea 从上到下：描写精度边界/情感呈现禁区/信息释放节制/对话沉默规则/高潮收束克制
- [x] 每个 textarea 附占位符，显示字段定义与简短示例
- [x] 5 字段 v-model computed 正确读写 `styleStore.currentStyle.narrativeConstraint`
- [x] 防抖 600ms 自动保存调用 `styleStore.saveStyleCard(style)`
- [x] 样式全部使用 design tokens，无硬编码颜色值
- [x] 无 `max-height: 40vh` 与内部 scrollbar 样式（避免内容遮挡）
- [x] 使用 `v-auto-resize` 指令与 `<details>` 折叠 + `grid-template-rows: auto 0fr/1fr` 动画
- [x] `StyleLabView.vue` 在 `<AuthorFingerprintEditor />` 之后引入 `<NarrativeConstraintEditor />`
- [x] 2K 分辨率下字体大小适配（body 10→11/11→12/12→13/13→14，headings 16→18/20→22/22→24）

## 风格检测工具 - 规则生成器
- [x] 新建 `src/services/styleChecker.ts`
- [x] `generateRules(nc)` 8 类检测项动态生成，字段为"不适用"/空时跳过对应项
- [x] 装饰性技术描写检测：日常动词周围窗口扫描物理量词（分贝/频率/角度/秒数/赫兹/度）
- [x] 情感词侵入检测：扫描内省动词（感到/意识到/觉得/心中/涌起/内心/似乎/仿佛）
- [x] 情感直抒检测：扫描直接情感词（愤怒/悲伤/恐惧/喜悦/绝望/痛苦）
- [x] 情感呈现方式检测：扫描无生理反应伴随的纯情感描述
- [x] 对白长度检测：正则提取数字作为阈值（默认 50 字），扫描单句对白超阈值位置
- [x] 对话无沉默检测：扫描连续 >5 轮对话无沉默/动作插入
- [x] 结尾总结句检测：扫描结尾段落的总结性词汇（从此/最终/这意味着/终于/永远/再也/一切）
- [x] 结尾宁静意象检测：扫描结尾段落的宁静意象（夕阳/星空/钟声/晚风/夜色/晨曦）
- [x] `scanText(text, rules)` 遍历规则去重合并结果，按位置排序
- [x] 测试文本含多种过度痕迹时 8 类问题项被正确识别（vitest 21 个测试全过）
- [x] 《镜子》原文运行扫描无误报（vitest 测试覆盖）

## 风格检测工具 - UI 集成
- [x] `WriterView.vue` 新增"风格检测"按钮（位于"深度分析"按钮旁，保持与现有按钮风格一致）
- [x] 新建 `StyleCheckPanel.vue` 右侧面板，显示问题列表
- [x] 每条问题项含类型/位置/违反规则/建议/修改按钮/忽略按钮
- [x] 顶部"一键忽略全部"按钮
- [x] 空状态显示"未发现问题"或"请先选择含叙事约束的风格卡"
- [x] `WriterView.vue` 接入 `StyleCheckPanel`，按钮触发时调用 `styleChecker` 扫描
- [x] 编辑器 4 色高亮标识（蓝/红/黄/橙）通过 design tokens 定义（面板内 4 色类型标签 + 点击跳转/选中定位作为视觉反馈）
- [x] 点击问题项自动滚动到对应位置（EditorSurface.scrollToPosition）
- [x] "修改"按钮进入编辑模式（EditorSurface.selectRange）；"忽略"按钮标记该项 ignored；"一键忽略全部"清除所有高亮
- [x] `editorContent` 或激活风格卡变化时自动重新扫描（防抖 500ms）
- [x] 忽略状态在新一轮扫描中保留（issue.ignored 标记）
- [x] UI 风格与 writer 模块其他面板一致，2K 分辨率适配，深色模式兼容

## 验证标准（对应 spec 第八部分）
- [ ] 深度分析提取验证：对《镜子》全文运行深度分析，`narrativeConstraint` 5 字段内容准确反映刘慈欣克制风格，"描写精度边界"识别出"心理描写被完全避免"和"日常动作禁止精确修饰"（需运行时 LLM 调用验证）
- [ ] ContextWeaver 注入验证：激活含叙事约束的风格卡续写，发送给 AI 的 system 消息含叙事约束块，位置在作者思想指纹之后、角色卡之前（需运行时续写验证）
- [ ] 生成效果对比：相同开头和风格卡分别提供/不提供叙事约束续写，装饰性技术描写数量显著减少、情感词数量趋近零、对白平均长度不超过阈值、结尾不使用总结句或宁静意象（需运行时对比验证）
- [x] 检测器准确性验证：含多种过度痕迹的测试文本所有问题项被正确高亮；《镜子》原文不被误报（vitest 21 个测试全过）
- [ ] 多类型文本验证：使用张爱玲/海明威/村上春树等不同作家作品运行深度分析，提取的叙事约束准确反映各自克制模式（需运行时 LLM 调用验证）
- [x] 构建验证：`npm run build` 零错误通过（vue-tsc exit 0 + vite build exit 0 + vitest 59 tests passed）
