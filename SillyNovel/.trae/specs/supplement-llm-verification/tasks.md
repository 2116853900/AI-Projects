# Tasks

- [x] Task 0: API 连通性预验证 — ✅ PASS（apiKey length=35, sk-b9baa98b9..., deepseek-v4-flash, 续写新增 523 字符）
  - [ ] SubTask 0.1: 确认 electron.exe 运行中，CDP 9222 可用
  - [ ] SubTask 0.2: 通过 CDP 读取 settings store，确认 apiKey 非空、endpoint、model 已配置
  - [ ] SubTask 0.3: 执行一次简单续写（输入"测试"后续写），确认流式生成返回内容，无错误提示
  - [ ] SubTask 0.4: 检查日志无 API 调用失败记录
  - **验证**：API 连接正常，可继续后续 LLM 依赖验证

- [x] Task 1: 模块 C — 写作编辑器 LLM 功能（6 项）— 6/6 ✅
  - [ ] SubTask 1.1: C-04 续写（流式生成） — 在《镜子》文末点击续写，验证编辑器锁定、逐 token 追加、解锁、风格一致
  - [ ] SubTask 1.2: C-05 续写中断 — 生成中途点击停止，验证内容保留、编辑器解锁、可重新续写
  - [ ] SubTask 1.3: C-06 仿写功能 — 选中约 500 字段落右击仿写，选已激活风格，验证对比面板弹出、右侧生成、替换原文
  - [ ] SubTask 1.4: C-07 分支生成 — 续写时选"生成 3 个分支"，验证侧边栏 3 张卡片、内容各异、点击插入光标处
  - [ ] SubTask 1.5: C-09 占位符展开 — 输入 `{{char:白冰}}` 后续写，验证生成内容自然展开、不保留占位符
  - [ ] SubTask 1.6: C-10 去 AI 味开关 — 分别用关闭/轻度/重度续写，验证重度模式句式长短错落、连接词减少、无万能结尾
  - **验证**：6 项均标注 ✅/❌/⚠️ + 证据

- [ ] Task 2: 模块 D — 深度角色卡功能（12 项）
  - [ ] SubTask 2.1: 【前提】新建项目"镜子测试_LLM"，粘贴《镜子》全文，执行"深度分析-角色"
  - [ ] SubTask 2.2: D-01 角色识别完整 — 至少含白冰、首长、宋诚、陈继峰、吕文明；次要角色至少 2 个
  - [ ] SubTask 2.3: D-02 corePersona — 白冰捕捉核心矛盾（疲惫工程师 vs 技术狂想者）
  - [ ] SubTask 2.4: D-03 hiddenPersona — 体现不为人知侧面，严禁与 corePersona 重复
  - [ ] SubTask 2.5: D-04 realPersona — 综合两面性，辩证立体
  - [ ] SubTask 2.6: D-05 dialogueExamples — 至少 3 组，白冰带技术细节和疲惫感，首长简练威严
  - [ ] SubTask 2.7: D-06 appearanceJson — 完整 7 子字段（age/face/hair/clothing/shoes/accessories/posture），对应原文
  - [ ] SubTask 2.8: D-07 secrets — 至少 2 条，每条含 content/exposure/impact
  - [ ] SubTask 2.9: D-08 sceneSlices — 至少 2 个切片
  - [ ] SubTask 2.10: D-09 ambiguities — 至少 1 条开放性描述
  - [ ] SubTask 2.11: D-10 thoughtFragment — 白冰有 1 条独特技术/哲学观点
  - [ ] SubTask 2.12: D-11 reactionPattern — 首长有 1 条反应模式
  - [ ] SubTask 2.13: D-12 编辑与持久化 — 修改白冰字段保存，重启应用，验证持久化与深度字段完整保留
  - [ ] SubTask 2.14: 与黄金标准比对 — 输出白冰角色卡字段完整率、语义相似度、主要差异
  - **验证**：12 项 + 比对报告，均标注 ✅/❌/⚠️ + 证据

- [ ] Task 3: 模块 E — 深度世界书功能（8 项）
  - [ ] SubTask 3.1: 【前提】同一项目执行"深度分析-世界书"
  - [ ] SubTask 3.2: E-01 设定条目完整 — 至少含超弦计算机、1207号宇宙、蓝浪夜总会、镜像纪元、第二看守所、单程递归
  - [ ] SubTask 3.3: E-02 content — "超弦计算机"准确描述原理（终极容量、原子电路）和形态（烟盒大小、液氮）
  - [ ] SubTask 3.4: E-03 triggers — "超弦计算机"触发词含"超弦""镜像""终极容量"
  - [ ] SubTask 3.5: E-04 atmosphere — "蓝浪夜总会"描述"奢靡、颓废、欲望横流"
  - [ ] SubTask 3.6: E-05 function — "蓝浪夜总会"指出"信息交换灰色地带"
  - [ ] SubTask 3.7: E-06 metaphor — "蓝浪夜总会"揭示"腐败温床"
  - [ ] SubTask 3.8: E-07 动态注入（数量） — 含触发词段落续写，日志确认相关条目注入，无无关条目
  - [ ] SubTask 3.9: E-08 动态注入（质量） — 人工阅读续写结果，验证自然融入（液氮冷气/幽暗灯光），非生硬堆砌
  - **验证**：8 项均标注 ✅/❌/⚠️ + 证据

- [ ] Task 4: 模块 F — 深度风格指纹（7 项）
  - [ ] SubTask 4.1: 【前提】同一项目执行"深度分析-风格"
  - [ ] SubTask 4.2: F-01 风格指纹字段完整 — 全部 8 个字段
  - [ ] SubTask 4.3: F-02 narrativeTemperature — 0-10 范围，《镜子》应 1-4
  - [ ] SubTask 4.4: F-03 technicalMode — 应为 true
  - [ ] SubTask 4.5: F-04 关键规则具体性 — sentenceRhythm/endingRule 有具体可操作规则
  - [ ] SubTask 4.6: F-05 风格卡创建与激活 — 基于指纹创建并激活
  - [ ] SubTask 4.7: F-06 风格仿写验证 — 用此风格卡仿写《镜子》段落，体现冷硬、少修饰、对话简短
  - [ ] SubTask 4.8: F-07 风格续写一致性 — 续写保持风格一致
  - [ ] SubTask 4.9: 与黄金标准比对 — 输出 narrativeTemperature 偏差、规则描述语义相似度
  - **验证**：7 项 + 比对，均标注 ✅/❌/⚠️ + 证据

- [ ] Task 5: 模块 G — 交互剧场 LLM 功能（3 项）
  - [ ] SubTask 5.1: G-03 询问模式 — 选白冰问"你为什么要偷走超弦计算机？"，回复符合口吻（疲惫、自嘲、带技术细节）
  - [ ] SubTask 5.2: G-04 推演模式 — 勾选白冰、宋诚，输入"宋诚突然站起来，决定向中央举报"，生成旁白和多角色反应
  - [ ] SubTask 5.3: G-07 对话保存为示例 — 右键白冰回复保存为对话示例，角色工坊 dialogueExamples 新增，重启后仍存在
  - **验证**：3 项均标注 ✅/❌/⚠️ + 证据

- [ ] Task 6: 汇总补充验证报告
  - [ ] SubTask 6.1: 整合 36 项验证结果为 `scripts/llm_supplement_report.md`
  - [ ] SubTask 6.2: 输出深度分析比对报告（白冰角色卡 + 风格指纹 + 世界书抽查）
  - [ ] SubTask 6.3: 列出未通过项及修复建议，按严重程度排序
  - [ ] SubTask 6.4: 给出"LLM 功能可交付 / 有条件交付 / 不可交付"判定
  - [ ] SubTask 6.5: 更新 `ultimate_acceptance_report.md` 补充 LLM 验证结论
  - **验证**：报告完整，判定明确

# Task Dependencies

- Task 0 是所有 LLM 验证的基础，必须先完成（确认 API 连通）
- Task 1（模块 C）依赖 Task 0
- Task 2（模块 D）依赖 Task 0，需先新建项目并粘贴《镜子》
- Task 3（模块 E）依赖 Task 2（同一项目）
- Task 4（模块 F）依赖 Task 2（同一项目）
- Task 5（模块 G）依赖 Task 2（剧场角色来自角色工坊）
- Task 6 依赖 Task 1~Task 5 全部完成

# Parallelizable Work

- Task 1（模块 C）与 Task 2 的前提（新建项目+粘贴文本）可并行
- Task 3（模块 E）和 Task 4（模块 F）依赖同一项目，但深度分析需顺序执行（避免 LLM 并发限制）
- Task 5（模块 G）依赖 Task 2 完成，但可与 Task 3/4 并行（不同 IPC 通道）

# 执行策略

由于 LLM 调用耗时较长且需顺序执行深度分析，采用以下策略：
1. Task 0 + Task 1 并行（API 预验证 + 模块 C）
2. Task 2 顺序执行（深度分析-角色，约 5-10 分钟）
3. Task 3 + Task 4 顺序执行（深度分析-世界书 + 风格，各约 3-5 分钟）
4. Task 5 执行（剧场，约 2-3 分钟）
5. Task 6 汇总报告
