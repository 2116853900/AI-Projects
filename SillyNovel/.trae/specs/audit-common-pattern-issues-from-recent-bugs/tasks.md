# Tasks

## 阶段一：审核排查（并行）

- [x] Task 1: 第三方库 CSS 覆盖审核
  - [x] SubTask 1.1: 扫描全项目所有 .vue 文件的 `<style scoped>` 块，找出所有对 `.ProseMirror`、`.milkdown-theme-nord`、`.n-xxx`（NaiveUI 组件类名）等第三方库 DOM 的 CSS 规则，确认是否使用了 `:deep()` 穿透
  - [x] SubTask 1.2: 扫描 EditorSurface.vue 中是否还有其他 nord 主题 CSS 变量（如 `--text-base`/`--text-sm`/`--text-xl`）覆盖项目 `--editor-*` 变量的情况（除已修复的 font-size 外，还有 line-height/heading 等）
  - [x] SubTask 1.3: 扫描全项目是否有 NaiveUI 组件的 scoped style 覆盖未使用 `:deep()`（如 `.n-input`/`.n-select`/`.n-popover` 等内部 DOM）
  - [x] SubTask 1.4: 验证 FontSettingsPopover 的字号设置是否确实通过 CSS 变量生效（确认 `--editor-font-size` 在 `.ProseMirror` 上实际应用，不被 nord 主题覆盖）

- [x] Task 2: 超时配置审核
  - [x] SubTask 2.1: 搜索全项目所有 `setTimeout` 调用，标注每个超时值是硬编码还是动态计算，列出所有硬编码超时点
  - [x] SubTask 2.2: 搜索全项目所有 `AbortSignal.timeout` 和 `config.timeout` 使用点，确认超时值来源（DEFAULT_TIMEOUT=180000 vs 动态计算）
  - [x] SubTask 2.3: 审核续写（continueWriting）/仿写（polishDocument）/排版（formatDocument）三个 LLM 调用链路的超时配置，确认是否传递了基于文本长度的动态超时
  - [x] SubTask 2.4: 审核 `computeDynamicTimeout` 公式系数是否足够宽泛：对 character/worldbuilding 模式（maxTokens=16384）单段 5000 字场景，130 秒是否足够；评估是否需要按 maxTokens 分档调整系数
  - [x] SubTask 2.5: 审核蒸馏任务整体超时（WORKER_TIMEOUT_MS）的上限 600 秒是否足够：对 10 万字文本，120 + 20*60 = 1320 秒 > 600 秒上限，确认是否需要提高上限
  - [x] SubTask 2.6: 审核对话补全（handleDialogueCompletionRequest）的超时是否合理

- [x] Task 3: 交互元素可发现性审核
  - [x] SubTask 3.1: 搜索全项目所有 `::-webkit-scrollbar-thumb` 规则，找出所有 `background: transparent` 或默认隐藏的滚动条 thumb
  - [x] SubTask 3.2: 搜索全项目所有 `opacity: 0`/`opacity:0`/`transparent` 初始状态，评估是否影响交互可发现性
  - [x] SubTask 3.3: 审核六大视图（写作/角色/世界书/剧场/风格/设置）的所有滚动容器的滚动条可见性
  - [x] SubTask 3.4: 验证编辑区滚动条修复是否生效（thumb 始终可见 + hover 加深 + min-height: 40px）

- [x] Task 4: 测试与实现一致性审核
  - [x] SubTask 4.1: 搜索所有测试文件中的硬编码数字常量（如 20/10/32000/180000 等），逐一与实现代码中的对应常量对比
  - [x] SubTask 4.2: 审核测试描述文字是否与测试逻辑一致（如测试描述写 MAX_HISTORY_ITEMS=20 但实际测试 minKeep=10）
  - [x] SubTask 4.3: 搜索是否有测试文件引用了已删除的常量（如 MAX_HISTORY_ITEMS 已从 ContextWeaver.ts 删除）

## 阶段二：统一修复（依赖 Task 1-4 完成）

- [x] Task 5: 修复第三方库 CSS 覆盖问题
  - [x] SubTask 5.1: 对 Task 1 发现的所有未使用 :deep() 的第三方库 CSS 覆盖规则，统一添加 :deep() 穿透
  - [x] SubTask 5.2: 修复 EditorSurface.vue 中 nord 主题其他 CSS 变量对 heading/line-height 的覆盖（如 h1-h6 的 font-size）

- [x] Task 6: 修复超时配置问题
  - [x] SubTask 6.1: 对 Task 2 发现的所有硬编码 LLM 超时，改为基于文本长度动态计算（使用 computeDynamicTimeout 或类似函数）
  - [x] SubTask 6.2: 评估并调整 computeDynamicTimeout 公式系数：character/worldbuilding 模式（maxTokens=16384）需要更宽泛的超时，考虑按 maxTokens 分档（8192→现有系数，16384→1.5 倍系数）
  - [x] SubTask 6.3: 评估蒸馏任务整体超时上限是否需要从 600 秒提高到 900 秒或更高（10 万字场景）
  - [x] SubTask 6.4: 确保续写/仿写/排版 LLM 调用传递动态超时

- [x] Task 7: 修复交互元素可发现问题
  - [x] SubTask 7.1: 对 Task 3 发现的所有默认隐藏滚动条 thumb，统一改为始终可见 + hover 加深
  - [x] SubTask 7.2: 对其他影响可发现性的透明初始状态，添加视觉线索

- [x] Task 8: 修复测试与实现漂移问题
  - [x] SubTask 8.1: 对 Task 4 发现的所有测试期望值与实现常量不一致的情况，同步更新测试（审核未发现漂移）

## 阶段三：回归验证

- [x] Task 9: 编译与测试回归
  - [x] SubTask 9.1: vue-tsc (tsconfig.electron.json) 零错误
  - [x] SubTask 9.2: vue-tsc (tsconfig.app.json) 零错误
  - [x] SubTask 9.3: vitest 全部通过
  - [x] SubTask 9.4: check-preload-sync 通过

- [x] Task 10: 打包与启动验证
  - [x] SubTask 10.1: repack 打包成功零错误
  - [x] SubTask 10.2: 启动验证通过（日志无 ERROR，进程正常启动）

# Task Dependencies
- Task 1-4 可并行执行（独立审核维度）
- Task 5-8 依赖 Task 1-4 完成（基于审核发现进行修复）
- Task 5-8 之间可并行（修复不同维度问题）
- Task 9-10 依赖 Task 5-8 全部完成
