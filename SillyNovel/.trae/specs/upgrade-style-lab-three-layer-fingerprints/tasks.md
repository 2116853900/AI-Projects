# Tasks

- [x] Task 1: 扩展风格卡数据结构（类型 + DB 迁移）
  - [x] SubTask 1.1: 在 `electron-main/types/index.ts` 的 `StyleRole` 接口新增 `structuralStyleJson?: string` 和 `authorFingerprintJson?: string` 字段
  - [x] SubTask 1.2: 在 `src/stores/style.ts` 的 `StyleCard` 接口新增 `structuralStyle?: StructuralStyle` 和 `authorFingerprint?: AuthorFingerprint` 字段，并定义 `StructuralStyle`（8 字段，中文键）和 `AuthorFingerprint`（4 字段，中文键）类型
  - [x] SubTask 1.3: 新增数据库迁移文件 `electron-main/db/migrations/008_add_structural_and_author_fingerprints.sql`，为 `style_roles` 表添加 `structural_style_json TEXT` 和 `author_fingerprint_json TEXT` 两列
  - [x] SubTask 1.4: 修改 `electron-main/main.ts` 中风格卡的 INSERT/UPDATE SQL 语句，包含新列；SELECT 时读取新列
  - [x] SubTask 1.5: 修改前后端 StyleCard ↔ StyleRow 转换函数，处理 `structuralStyle` ↔ `structuralStyleJson`、`authorFingerprint` ↔ `authorFingerprintJson` 的 JSON 序列化/反序列化（NULL → undefined）

- [x] Task 2: 修改 ContextWeaver 三层注入逻辑
  - [x] SubTask 2.1: 在 `electron-main/services/ContextWeaver.ts` 新增 `buildAuthorFingerprintSection(style)` 和 `buildStructuralStyleSection(style)` 两个纯函数，按 spec 中的模板将字段转化为"【创作哲学指导】"和"【文本结构指导】"段落文本
  - [x] SubTask 2.2: 修改 system 消息组装顺序：在现有技术性风格指纹注入之前，依次注入作者思想指纹段落、结构性子风格段落；任一层为空时跳过不产生空消息
  - [x] SubTask 2.3: 验证三层注入顺序：作者思想指纹 → 结构性子风格 → 技术性风格指纹

- [x] Task 3: 修改风格分析 Prompt 输出三层
  - [x] SubTask 3.1: 定位风格分析入口（`StyleAnalyzer.ts` + `deep-style-extract.ts` Prompt + `style:analyze`/`style:generate-from-text` IPC handler + distill-worker-entry）
  - [x] SubTask 3.2: 修改 System Prompt，要求 LLM 输出包含 `styleFingerprint`、`structuralStyle`、`authorFingerprint` 三个对象的 JSON，并给出字段 schema 与示例
  - [x] SubTask 3.3: 修改解析逻辑，将 LLM 返回的三层 JSON 写入风格卡的对应字段

- [x] Task 4: 风格实验室编辑面板新增折叠区
  - [x] SubTask 4.1: 新建 `StructuralStyleEditor.vue` 和 `AuthorFingerprintEditor.vue`，在 `StyleLabView.vue` 中引入并挂载在现有风格指纹编辑区下方
  - [x] SubTask 4.2: 每个折叠区展开后显示该层所有字段的子字段输入控件（n-input / n-input-number），双向绑定到 `styleStore.currentStyle.structuralStyle` / `authorFingerprint`
  - [x] SubTask 4.3: 修改后防抖 600ms 保存到 DB（复用现有 `styleStore.saveStyleCard`）

- [x] Task 5: 构建验证与交付
  - [x] SubTask 5.1: 运行 `npm run build` 确认零类型错误
  - [x] SubTask 5.2: 运行 `npm run repack` 重新打包 exe

# Task Dependencies
- Task 2、Task 3、Task 4 均依赖 Task 1（数据结构与 DB 迁移）
- Task 5 依赖 Task 1-4 全部完成
- Task 2、Task 3、Task 4 之间相互独立，可并行
