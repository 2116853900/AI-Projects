# Tasks

- [x] Task 1: 数据库迁移与类型扩展
  - [x] SubTask 1.1: 创建 `electron-main/db/migrations/005_add_deep_style_fields.sql`，使用 ALTER TABLE 为 characters/worldbook_entries/style_roles 添加新字段
  - [x] SubTask 1.2: 在 `electron-main/types/index.ts` 中新增 `StyleFingerprint`、`Secret`、`SceneSlice` 接口，并扩展 `CharacterCard`、`WorldbookEntry`、`StyleRole` 接口
  - [x] SubTask 1.3: 确保迁移文件幂等（使用 ALTER TABLE ADD COLUMN，SQLite 不支持 IF NOT EXISTS，需在 MigrationService 中捕获"duplicate column"错误或前置检查）

- [x] Task 2: 风格分析模块
  - [x] SubTask 2.1: 新建 `electron-main/services/StyleAnalyzer.ts`，定义风格分析系统 Prompt（要求 LLM 以文学评论家身份输出 5 维度 JSON）与解析逻辑
  - [x] SubTask 2.2: 在 `main.ts` 中注册 `style:analyze` IPC 处理器，调用 StyleAnalyzer 并返回 StyleFingerprint
  - [x] SubTask 2.3: 在 `preload.ts` 中暴露 `style.analyze(text)` 方法，在 `src/types/electron.d.ts` 中声明类型

- [x] Task 3: ContextWeaver 风格指纹注入
  - [x] SubTask 3.1: 在 `ContextWeaver.ts` 的 `weaveContext` 中，于风格卡描述之后、system 世界书之前，注入风格指纹精准指令
  - [x] SubTask 3.2: 仅当 `styleFingerprint` 至少一个字段非空时注入；全部为空时回退到现有 L1 指令
  - [x] SubTask 3.3: 转化规则：每个字段前缀加"句式节奏要求："/"结尾要求："等

- [x] Task 4: ContextWeaver 角色卡深度集成
  - [x] SubTask 4.1: 修改 `buildCharacterInfo`，注入 `secrets`（按暴露程度分级：revealed 全注入、hinted 暗示性注入、hidden 仅提示存在）
  - [x] SubTask 4.2: 注入 `sceneSlices` 中与当前场景匹配的切片（基于 scene.location / presentCharacters 模糊匹配 trigger）
  - [x] SubTask 4.3: 注入 `ambiguities` 作为角色描述补充说明

- [x] Task 5: ContextWeaver 世界书深度集成
  - [x] SubTask 5.1: 修改世界书条目注入格式，追加"氛围：[atmosphere]"和"叙事功能：[function]"
  - [x] SubTask 5.2: `metaphor` 字段不注入 LLM 上下文

- [x] Task 6: 蒸馏与世界书提取 Prompt 增强
  - [x] SubTask 6.1: 修改 `main.ts` 中 `distill:run` 和 `character:distill` 的系统 Prompt，增加多重秘密/情境切片/不确定性的提取指令与返回字段
  - [x] SubTask 6.2: 修改 `main.ts` 中 `worldbook:extract-from-text` 的系统 Prompt，增加氛围/功能/隐喻的提取指令与返回字段
  - [x] SubTask 6.3: 修改 IPC 处理器，将新字段持久化到数据库（secrets_json/scene_slices_json/ambiguities_json/atmosphere/function/metaphor）

- [x] Task 7: 前端编辑面板扩展
  - [x] SubTask 7.1: 在风格实验室 StyleLabView.vue 中新增"分析风格"按钮和 5 个 textarea 编辑区域
  - [x] SubTask 7.2: 在角色工坊 DetailPanel.vue / FieldGroup.vue 中新增 secrets/sceneSlices/ambiguities 表单区域
  - [x] SubTask 7.3: 在世界书编辑面板中新增 atmosphere/function/metaphor textarea
  - [x] SubTask 7.4: 所有新增 UI 使用 design-token CSS 变量，不硬编码颜色；IPC 调用包裹 try-catch，中文错误提示

- [x] Task 8: 数据库读写与 store 集成
  - [x] SubTask 8.1: 修改 character/worldbook/style store 的 load/save 方法，读写新字段（JSON.parse/JSON.stringify 处理 _json 列）
  - [x] SubTask 8.2: 修改 `db:character:save`、`db:character:load`、`db:worldbook:save`、`db:worldbook:load`、`style:*` IPC 处理器，持久化新字段
  - [x] SubTask 8.3: 旧数据读取时，NULL 字段返回默认空值（空数组/空字符串）

- [x] Task 9: 验证
  - [x] SubTask 9.1: 运行 `vue-tsc --noEmit` 确认零类型错误
  - [x] SubTask 9.2: 运行 `npm.cmd run build` 确认构建通过
  - [x] SubTask 9.3: 运行 `npm.cmd run repack` 重新打包

# Task Dependencies
- Task 2 依赖 Task 1（类型定义先行）
- Task 3/4/5 依赖 Task 1（类型扩展）
- Task 6 依赖 Task 1（新字段需先存在于 schema）
- Task 7 依赖 Task 1/2/8（UI 需调用新 IPC 和 store 方法）
- Task 8 依赖 Task 1（数据库字段先行）
- Task 9 依赖所有前置任务完成
- Task 2/3/4/5/6 可部分并行（都依赖 Task 1，但彼此独立）
