# SillyNovel 代码符号索引系统 Spec

## Why

SillyNovel 项目已积累 90+ TypeScript 源文件，智能体在 256K 上下文限制下处理任务时，需要加载完整文件来定位符号（如 `creation.ts` 800 行 ≈ 6000 tokens、`writing.ts` 1400 行 ≈ 10000 tokens），多任务累积易耗尽上下文。

建立纯机器可读的代码符号索引系统后，智能体通过查询索引定位目标符号，只加载必要的代码片段（10-50 行），将单次任务上下文消耗从 ~28000 tokens 降至 < 1000 tokens。

## What Changes

- 新增 `scripts/generate-arch-summary.ts` 扫描脚本，基于 `ts-morph` 提取全项目符号表
- 新增 `architecture-summary.json`（项目根目录，机器可读符号表，< 100KB）
- 新增 `linkages.config.json`（项目根目录，8 条核心链路查询模板，手动维护）
- 修改 `package.json`：添加 `ts-morph` devDependency + `update-index`/`postupdate-index` 脚本
- 新增 `.github/workflows/update-indexes.yml`（可选，CI 自动更新索引）

## Impact

- **Affected specs**: 无（全新独立工具系统，不影响现有功能）
- **Affected code**:
  - 新增：`scripts/generate-arch-summary.ts`
  - 新增：`architecture-summary.json`（生成产物，加入 .gitignore 或提交由团队决定）
  - 新增：`linkages.config.json`
  - 修改：`package.json`（scripts + devDependencies）
  - 可选新增：`.github/workflows/update-indexes.yml`
- **扫描范围**：`src/**/*.ts` + `electron-main/**/*.ts`（共 90 个文件，**不包含 `.vue` 文件**）
- **运行时影响**：零（索引系统为开发时工具，不进入运行时 bundle）

## ADDED Requirements

### Requirement: 符号表生成脚本

系统 SHALL 提供 `scripts/generate-arch-summary.ts` 脚本，使用 `ts-morph` 扫描 `src/` 和 `electron-main/` 下所有 `.ts` 文件，提取导出函数、类型定义、IPC 通道、import 路径，输出为 `architecture-summary.json`。

#### Scenario: 正常生成
- **WHEN** 开发者执行 `npm run update-index`
- **THEN** 脚本扫描所有 `.ts` 源文件
- **AND** 生成 `architecture-summary.json` 到项目根目录
- **AND** 文件大小 < 100KB
- **AND** 控制台输出 `Index updated: architecture-summary.json`

#### Scenario: 空文件跳过
- **WHEN** 某个 `.ts` 文件无导出函数、无类型定义、无 IPC 注册、无 store 定义
- **THEN** 该文件不出现在 `architecture-summary.json` 的 `f` 字段中

#### Scenario: 类型去重
- **WHEN** 同名接口在多个文件中定义
- **THEN** 只保留第一个定义的位置（`f` + `l`）

### Requirement: 符号表 JSON 格式

`architecture-summary.json` SHALL 使用极简键名（≤3 字符缩写），SHALL NOT 包含任何描述性文本、注释、推测。

#### Scenario: 键名规范
- **GIVEN** 根键 `v`/`ts`/`f`/`t`
- **AND** 文件条目键 `fn`/`e`/`im`/`ipc`/`t`
- **AND** 函数键 `p`/`r`/`l`
- **AND** 类型键 `f`/`l`/`pr`
- **THEN** 所有键名长度 ≤ 3 字符

#### Scenario: 函数签名提取
- **WHEN** 扫描到导出函数 `buildWeaverInput(cursorContext?: string): ContextWeaverInput` 位于第 278 行
- **THEN** JSON 输出为 `"buildWeaverInput": {"p": ["cursorContext?:string"], "r": "ContextWeaverInput", "l": 278}`

#### Scenario: IPC 通道提取
- **WHEN** 扫描到 `ipcMain.handle('ai:call-stream', ...)`
- **THEN** 该文件的 `ipc` 数组包含 `"ai:call-stream"`

### Requirement: 链路查询模板

系统 SHALL 提供 `linkages.config.json`，包含 8 条核心链路的查询模板，由开发者手动维护。

#### Scenario: 链路定义
- **GIVEN** 8 条核心链路：`creation-continue`、`character-injection`、`worldbook-injection`、`style-injection`、`theater`、`distill`、`import-export`、`crash-recovery`
- **THEN** 每条链路包含 `q`（查询指令数组）和 `flow`（数据流方向描述）
- **AND** 每条查询指令包含 `s`（符号名）、`a`（类型：`t`/`fn`）、可选 `w`（文件关键词）

### Requirement: package.json 集成

`package.json` SHALL 添加 `update-index` 脚本和 `ts-morph` devDependency。

#### Scenario: 脚本执行
- **WHEN** 开发者执行 `npm run update-index`
- **THEN** 执行 `npx ts-node scripts/generate-arch-summary.ts`
- **AND** 执行后触发 `postupdate-index` 输出 `Index updated: architecture-summary.json`

### Requirement: 智能体查询流程

系统 SHALL 支持智能体通过以下流程查询代码符号。

#### Scenario: 查询流程
- **GIVEN** 任务描述"修复续写 bug"
- **WHEN** 智能体查询 `linkages.config.json`
- **THEN** 匹配到 `creation-continue` 链路
- **AND** 提取 `q` 数组中的查询指令
- **AND** 在 `architecture-summary.json` 中定位每个符号的文件和行号
- **AND** 只加载目标行范围（10-50 行）
- **AND** 单次任务上下文消耗 < 1000 tokens

## MODIFIED Requirements

无（全新系统，不修改现有功能）

## REMOVED Requirements

无

## 设计决策

### 决策 1：仅扫描 `.ts` 文件，不扫描 `.vue` 文件

**原因**：
1. 技术方案文档明确要求"扫描 `src/` 和 `electron-main/` 下所有 `.ts` 文件"
2. `ts-morph` 原生不支持 `.vue` 文件解析（需要额外 vue-tsc 或 vue/compiler-sfc 集成）
3. 项目核心逻辑（Store、IPC、Services、Types）均在 `.ts` 文件中
4. Vue 组件的 TypeScript 代码通常是对 Store 和 IPC 的调用，通过 Store/IPC 符号即可定位

**影响**：Vue 组件内的函数不会被索引，但智能体可通过 Store action/IPC handler 反向定位到调用方。

### 决策 2：使用 `ts-morph` 而非正则表达式

**原因**：
1. 技术方案文档明确要求使用 `ts-morph`
2. `ts-morph` 提供 AST 级别的精确符号提取（参数类型、返回类型、行号）
3. 正则表达式无法可靠处理嵌套类型、泛型、多行签名

### 决策 3：`architecture-summary.json` 作为生成产物提交到仓库

**原因**：
1. 智能体需要随时查询，不应依赖本地生成
2. CI 自动更新保证索引与代码同步
3. 文件大小 < 100KB，对仓库体积影响可忽略

### 决策 4：`linkages.config.json` 手动维护

**原因**：
1. 链路定义包含业务语义（数据流方向），无法自动生成
2. 新增核心功能时开发者手动添加一条链路配置
3. 8 条初始链路覆盖项目核心场景
