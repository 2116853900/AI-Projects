# Tasks

## 阶段 1：依赖与脚本基础

- [x] Task 1: 安装 `ts-morph` devDependency
  - 文件：`package.json`
  - 命令：`npm i -D ts-morph`
  - 验证：`npm ls ts-morph` 输出版本号无 missing
  - 结果：ts-morph@28.0.0 已安装

- [x] Task 2: 在 `package.json` 添加 `update-index` 脚本
  - 文件：`package.json`
  - 修改：在 `scripts` 字段添加：
    - `"update-index": "npx ts-node scripts/generate-arch-summary.ts"`
    - `"postupdate-index": "echo 'Index updated: architecture-summary.json'"`
  - 验证：`npm run update-index --dry-run` 不报脚本未定义错误

## 阶段 2：符号表生成脚本

- [x] Task 3: 创建 `scripts/generate-arch-summary.ts` 扫描脚本
  - 文件：`scripts/generate-arch-summary.ts`（新建，155 行）
  - 依赖：`ts-morph`、`fs`、`path`
  - 功能：
    - 初始化 `Project` 实例，使用 compilerOptions + addSourceFilesAtPaths（跳过 references 模式的 tsconfig.json）
    - 遍历 `src/**/*.ts` 和 `electron-main/**/*.ts` 所有源文件
    - 提取：导出函数、导出接口/类型、import 路径、IPC 通道、IPC 暴露、Store 定义
    - 类型去重（同名接口只保留第一个）
    - 跳过无实际内容的文件
    - 输出到项目根目录 `architecture-summary.json`
  - 键名规范：严格 3 字符以内（v/ts/f/t/fn/e/im/ipc/p/r/l/pr）
  - 约束：紧凑 JSON 输出，无描述性文本，< 100KB
  - 结果：脚本语法无错误，成功生成 JSON

## 阶段 3：生成与验证符号表

- [x] Task 4: 运行脚本生成初始 `architecture-summary.json`
  - 命令：`npm run update-index`
  - 产出：`architecture-summary.json`（57.42 KB）
  - 验证：文件存在且大小 < 100KB ✅

- [x] Task 5: 验证 JSON 结构完整性
  - 检查项：
    - 根键包含 `v`、`ts`、`f`、`t` ✅
    - `f` 字段包含 89 个文件条目（≥ 20）✅
    - `t` 字段包含 77 个类型定义（≥ 10）✅
    - 所有键名长度 ≤ 3 字符 ✅
    - 无描述性文本、注释 ✅

## 阶段 4：链路查询模板

- [x] Task 6: 创建 `linkages.config.json` 链路配置
  - 文件：`linkages.config.json`（新建，项目根目录）
  - 内容：8 条核心链路定义
  - 更新：根据实际索引中的符号修正了链路配置
    - `handleAiCallStream` → `registerAiIpcHandlers`（匿名 IPC 回调改为注册函数）
    - `handleTheaterSend` → `registerTheaterIpcHandlers` + `TheaterMessage`(t)
    - `handleProjectExport/Import` → `registerProjectIpcHandlers`（合并为一条）
    - `startSnapshot` → `startCrashRecoverySnapshot`（实际函数名）
    - `checkCrashRecovery` → `getCrashRecoverySnapshot`（main.ts 无导出函数）
    - `processDistill` → `parseCharacterJson`（实际函数名）
    - `buildWeaverInput` → 移除（defineStore 嵌套函数，非顶层导出）
    - `weaveContext` 的 `w` 从 `context-weaver` 改为 `ContextWeaver`（匹配实际文件路径）
  - 验证：21/21 符号全部可查询 ✅

## 阶段 5：端到端验证

- [x] Task 7: 用测试任务验证索引可用性
  - 测试用例：查询 `buildSliderInstruction` 的位置
  - 期望结果：
    - 在 `architecture-summary.json` 的 `f` 字段中找到键名包含 `context-weaver` 的文件 ✅
    - 该文件的 `fn.buildSliderInstruction` 存在 ✅
    - `l` 字段为 56，与源代码 `slider-instructions.ts:56` 一致 ✅
  - 扩展验证：21 个链路符号全部可查询（100% 成功率）

- [x] Task 8: 验证符号表大小约束
  - 检查：`architecture-summary.json` 文件大小 = 57.42 KB < 100KB ✅
  - 无需优化

## 阶段 6（可选）：CI 自动更新

- [x] Task 9: 创建 GitHub Actions workflow
  - 文件：`.github/workflows/update-indexes.yml`（新建）
  - 触发：push 到 main 分支且 `src/**` 或 `electron-main/**` 有变更
  - 步骤：checkout + setup-node(20) + npm ci + npm run update-index + git commit/push（bot 身份）
  - 验证：YAML 语法正确

# Task Dependencies
- Task 2 依赖 Task 1（需要 ts-morph 已安装才能运行脚本）
- Task 3 依赖 Task 1（脚本依赖 ts-morph）
- Task 4 依赖 Task 2 + Task 3（需要脚本和 package.json 配置）
- Task 5 依赖 Task 4（需要生成的 JSON）
- Task 6 与 Task 3-5 独立，可并行
- Task 7 依赖 Task 4 + Task 6（需要符号表和链路配置）
- Task 8 依赖 Task 4
- Task 9 依赖 Task 2 + Task 3（需要脚本可运行）
