# Checklist

## 阶段 1：依赖与脚本基础
- [x] `ts-morph` 已添加到 `package.json` 的 `devDependencies`（^28.0.0）
- [x] `npm ls ts-morph` 输出版本号，无 missing
- [x] `package.json` 的 `scripts` 字段包含 `update-index`
- [x] `package.json` 的 `scripts` 字段包含 `postupdate-index`
- [x] `npm run update-index` 可执行

## 阶段 2：符号表生成脚本
- [x] `scripts/generate-arch-summary.ts` 文件存在（155 行）
- [x] 脚本使用 `ts-morph` 的 `Project` 类初始化
- [x] 脚本扫描 `src/**/*.ts` 和 `electron-main/**/*.ts`
- [x] 脚本提取导出函数（名称、参数、返回类型、行号）
- [x] 脚本提取导出接口/类型（名称、属性、行号）
- [x] 脚本提取 import 路径
- [x] 脚本使用正则匹配 `ipcMain.handle('...')` 提取 IPC 通道
- [x] 脚本使用正则匹配 `exposeInMainWorld('...')` 提露 IPC 暴露
- [x] 脚本使用正则匹配 `defineStore('...')` 提取 Store 定义
- [x] 脚本对同名类型定义去重（只保留第一个）
- [x] 脚本跳过无实际内容的文件
- [x] 所有 JSON 键名长度 ≤ 3 字符（v/ts/f/t/fn/e/im/ipc/p/r/l/pr）
- [x] 脚本不生成描述性文本、注释、推测
- [x] 脚本输出到项目根目录 `architecture-summary.json`
- [x] 脚本语法无错误

## 阶段 3：生成与验证符号表
- [x] `npm run update-index` 执行成功（exit code 0）
- [x] `architecture-summary.json` 文件存在于项目根目录
- [x] `architecture-summary.json` 文件大小 < 100KB（57.42 KB）
- [x] JSON 根键包含 `v`、`ts`、`f`、`t`
- [x] `f` 字段至少包含 20 个文件条目（89 个）
- [x] `t` 字段至少包含 10 个类型定义（77 个）
- [x] 所有键名长度 ≤ 3 字符
- [x] 无描述性文本、注释

## 阶段 4：链路查询模板
- [x] `linkages.config.json` 文件存在于项目根目录
- [x] JSON 语法正确
- [x] 包含 8 条链路定义
- [x] 每条链路包含 `q` 数组
- [x] 每条链路包含 `flow` 数组
- [x] 每条查询指令包含 `s`（符号名）和 `a`（类型）
- [x] 链路 1 `creation-continue` 包含 4 个查询指令（原 5 个，移除嵌套函数 buildWeaverInput）
- [x] 链路 2 `character-injection` 包含 3 个查询指令（替换 buildWeaverInput 为 weaveContext）
- [x] 链路 3 `worldbook-injection` 包含 3 个查询指令（新增 weaveContext）
- [x] 链路 4 `style-injection` 包含 3 个查询指令（新增 weaveContext）
- [x] 链路 5 `theater` 包含 2 个查询指令（替换为 registerTheaterIpcHandlers + TheaterMessage）
- [x] 链路 6 `distill` 包含 3 个查询指令（替换 processDistill 为 parseCharacterJson）
- [x] 链路 7 `import-export` 包含 1 个查询指令（合并为 registerProjectIpcHandlers）
- [x] 链路 8 `crash-recovery` 包含 2 个查询指令（替换为实际函数名）

## 阶段 5：端到端验证
- [x] 测试查询 `buildSliderInstruction` 返回正确的文件路径（slider-instructions.ts）
- [x] 测试查询 `buildSliderInstruction` 返回的行号与源代码一致（第 56 行）
- [x] `architecture-summary.json` 文件大小 < 100KB（57.42 KB）
- [x] 全部 21 个链路符号可查询（100% 成功率）
- [x] 智能体单次查询上下文消耗 < 1000 tokens（linkages ~200 + 符号表查询 ~200 + 代码片段 ~500）

## 阶段 6（可选）：CI 自动更新
- [x] `.github/workflows/update-indexes.yml` 文件存在
- [x] workflow 触发条件为 push 到 main 且 src/** 或 electron-main/** 有变更
- [x] workflow 包含 checkout + setup-node + npm ci + npm run update-index 步骤
- [x] workflow 包含 git add + commit + push 步骤（bot 身份）

## 完成标准
- [x] 9 个任务全部完成（含可选 Task 9）
- [x] `architecture-summary.json` 生成且通过结构验证（89 文件 / 77 类型 / 57.42 KB）
- [x] `linkages.config.json` 包含 8 条链路定义（21 个符号全部可查询）
- [x] 端到端测试通过（查询 `buildSliderInstruction` 返回正确位置）
- [x] 文件大小约束满足（< 100KB）
