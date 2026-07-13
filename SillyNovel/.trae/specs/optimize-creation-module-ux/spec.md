# 创作模块用户体验优化 Spec

## Why
创作功能模块已实现基础架构（add-creation-module spec 已完成），但根据《创作模块审核报告》的深度审核，存在 6 个阻碍功能从"能用"跨越到"好用"的深层问题：控制项间缺乏冲突校验、角色行为意图/关系动态作用域不明确、生成过程反馈不足、缺少预设方案降低入门门槛、配置与内容撤销不同步、生成结果缺少评估闭环。本 spec 聚焦 P0（3 项）和 P1（3 项）优化，不包含 P2 项（创作历史/草稿/版本对比/快捷键等，留待后续迭代）。

## What Changes
- **P0-1 控制项冲突检测**：新增 `detectConflicts()` 函数实时检测控制项间语义冲突，在面板顶部显示冲突提示条；新增"冲突检测"按钮供用户手动触发；冲突项添加警告样式
- **P0-2 角色行为意图作用域明确化**：角色行为意图改为每个角色独立卡片（含启用开关 + 意图输入框），关闭开关时该角色不应用意图约束
- **P0-2 角色关系动态作用域明确化**：角色关系动态从单一全局下拉改为动态角色对列表（可选择两个角色 + 关系方向），支持多对关系，未指定的角色对按角色卡原始关系处理
- **P0-3 生成过程状态反馈**：生成中显示实时字数统计（`已生成 XXX 字`）；新增"取消"按钮（调用现有 `ai:cancel` IPC，取消后编辑器恢复到生成前状态）；暂停/继续暂不实现（流式 API 限制，留待后续）
- **P1-1 预设方案**：新增 5 个常见创作场景预设（快节奏情节推进/细腻心理描写/悬疑氛围渲染/对话密集场景/环境氛围渲染），一键应用整套配置，应用后用户可微调
- **P1-2 配置快照与撤销协同**：每次点击生成时自动保存当前控制项配置快照到内存栈（最多 10 个）；编辑器撤销生成内容时，控制项配置回退到对应快照
- **P1-3 生成结果评估与微调**：生成完成后在面板底部显示评估条（满意/一般/不满意）；点击"不满意"后基于启发式规则给出优化建议；提供"基于此结果微调"快捷操作（在当前结果上追加局部修改指令，非重新生成）

## Impact
- Affected specs: add-creation-module（创作模块基础架构，本 spec 为其优化层）
- Affected code:
  - `src/stores/creation.ts` — 新增 detectConflicts/presets/configSnapshots/evaluation 状态和 actions；扩展 characterIntentions 为带启用开关的结构；新增 characterRelationPairs 数组字段
  - `src/views/creation/ControlPanel.vue` — 新增冲突提示条/冲突检测按钮/预设选择器；角色行为意图改为卡片+开关；角色关系动态改为动态列表
  - `src/views/creation/WritingPanel.vue` / `ContinuePanel.vue` / `RewritePanel.vue` — 新增生成中字数统计显示/取消按钮/结果评估条/微调入口
  - `electron-main/types/index.ts` — TempCreationInstructions 扩展 characterIntentions 类型（从 Record<string,string> 改为 Record<string, {enabled: boolean, intention: string}>）；新增 characterRelationPairs 字段
  - `electron-main/services/ContextWeaver.ts` — buildTempInstructions 适配新的 characterIntentions 结构和 characterRelationPairs

## ADDED Requirements

### Requirement: 控制项冲突检测
系统 SHALL 在用户配置控制项时实时检测语义冲突，并在面板顶部显示冲突提示。冲突检测规则：
- 对话与叙述比例=10（纯对话）+ 剧情走向=场景描写/环境渲染 → 冲突
- 情节转折强度≥8 + 情绪基调=舒缓 → 冲突
- 信息释放密度=0 + 剧情走向=情节推进 → 冲突（低密度无法推进情节）

系统 SHALL 提供"冲突检测"按钮，点击后列出所有潜在冲突供用户参考。系统 SHALL NOT 自动修改用户配置，仅提示。

#### Scenario: 实时冲突提示
- **WHEN** 用户将"对话与叙述比例"拖到 10，且"剧情走向"为"场景描写"
- **THEN** 面板顶部显示冲突提示条："纯对话模式下不建议选择场景描写"，冲突项添加警告边框

#### Scenario: 手动冲突检测
- **WHEN** 用户点击"冲突检测"按钮
- **THEN** 系统列出当前所有潜在冲突，每条冲突显示涉及的 controlItem 和建议

### Requirement: 角色行为意图作用域明确化
系统 SHALL 将"角色行为意图"改为每个参与角色独立卡片，每张卡片包含：角色名、启用开关（默认关闭）、意图输入框。仅当启用开关打开且意图非空时，该角色的意图约束才注入到 ContextWeaver。关闭开关的角色不应用任何额外意图约束。

#### Scenario: 启用单个角色意图
- **WHEN** 用户打开角色 A 的启用开关并输入"试图隐藏真相"，角色 B 的开关保持关闭
- **THEN** 仅角色 A 的意图注入 ContextWeaver，角色 B 按原始人设处理

#### Scenario: 关闭意图开关
- **WHEN** 用户关闭已填写的角色 A 启用开关
- **THEN** 角色 A 的意图不注入，即使输入框中有内容

### Requirement: 角色关系动态作用域明确化
系统 SHALL 将"角色关系动态"从单一全局下拉改为动态角色对列表。用户可添加多个关系条目，每条选择两个角色 + 关系方向（走向亲近/走向对立/保持现状）。未指定的角色对按角色卡原始关系（P2 层）处理。TempCreationInstructions 新增 `characterRelationPairs?: Array<{charA: string, charB: string, dynamic: string}>` 字段。

#### Scenario: 添加角色对关系
- **WHEN** 用户点击"添加关系"按钮，选择角色 A 和角色 B，关系方向为"走向对立"
- **THEN** 该关系对注入 ContextWeaver，AI 在生成内容中体现 A 和 B 的对立趋势

#### Scenario: 未指定关系对的处理
- **WHEN** 参与角色有 5 个，用户只定义了 A-B 的关系动态
- **THEN** 其余角色对（A-C、B-C 等）按角色卡原始关系处理，不注入额外关系指令

### Requirement: 生成过程状态反馈
系统 SHALL 在生成过程中提供实时状态反馈：
- 显示"正在生成…（已生成 XXX 字）"，字数实时更新（基于 onChunk 累计）
- 提供"取消"按钮，点击后调用 `ai:cancel` IPC 终止生成，编辑器恢复到生成前状态（保存生成前的 editorContent 快照）
- 生成完成后字数统计清空

系统 SHALL NOT 实现暂停/继续功能（流式 API 限制，留待后续迭代）。

#### Scenario: 实时字数反馈
- **WHEN** 生成进行中，onChunk 回调收到累计 800 字的文本
- **THEN** 面板显示"正在生成…（已生成 800 字）"

#### Scenario: 取消生成
- **WHEN** 用户在生成过程中点击"取消"按钮
- **THEN** 系统调用 ai:cancel 终止生成，编辑器恢复到生成前状态，isGenerating 重置为 false

### Requirement: 预设方案
系统 SHALL 提供 5 个常见创作场景预设，用户可一键应用：
1. **快节奏情节推进**：叙事节奏=8、信息释放密度=8、对话比例=6、剧情走向=情节推进、情节转折强度=7、段落偏好=短段落为主
2. **细腻心理描写**：叙事节奏=2、信息释放密度=3、对话比例=2、剧情走向=内心独白、段落偏好=长段落为主
3. **悬疑氛围渲染**：叙事节奏=4、情绪基调=悬疑、信息释放密度=6、剧情走向=悬念铺垫、悬念位置=结尾设悬念、情节转折强度=6
4. **对话密集场景**：叙事节奏=6、对话比例=9、剧情走向=对话展开、段落偏好=短段落为主
5. **环境氛围渲染**：叙事节奏=3、信息释放密度=4、对话比例=1、剧情走向=环境渲染、段落偏好=长段落为主

应用预设后，所有相关控制项自动调整，用户可在此基础上微调。预设仅设置控制项值，不覆盖自由创作指令和禁止元素列表。

#### Scenario: 应用预设
- **WHEN** 用户选择"悬疑氛围渲染"预设
- **THEN** 叙事节奏=4、情绪基调=悬疑、信息释放密度=6、剧情走向=悬念铺垫、悬念位置=结尾设悬念、情节转折强度=6，被修改的控制项显示高亮边框

### Requirement: 配置快照与撤销协同
系统 SHALL 在每次点击生成时自动保存当前控制项配置快照到内存栈（最多保留 10 个）。当用户在编辑器中撤销生成内容时，系统 SHALL 将控制项配置回退到对应快照。"重置全部"按钮为手动操作，不随撤销触发。

#### Scenario: 生成时保存快照
- **WHEN** 用户点击"生成"按钮
- **THEN** 系统保存当前控制项配置快照到内存栈，然后发起 LLM 调用

#### Scenario: 撤销时恢复配置
- **WHEN** 用户在编辑器中撤销（Ctrl+Z）刚生成的内容
- **THEN** 控制项配置回退到生成前的快照状态

### Requirement: 生成结果评估与微调
系统 SHALL 在生成完成后显示评估条，用户可选择"满意"/"一般"/"不满意"。点击"不满意"后，系统基于启发式规则给出优化建议（不调用 LLM）。系统 SHALL 提供"基于此结果微调"入口，用户输入微调指令后，AI 在当前结果基础上追加局部修改（非重新生成）。

启发式优化建议规则：
- 对话比例>7 且情绪基调=悬疑 → "对话过多可能削弱悬疑感，建议降低对话比例"
- 叙事节奏≥8 且段落偏好=长段落 → "快节奏与长段落冲突，建议改为短段落"
- 情节转折强度≥8 且情绪基调=舒缓 → "高强度转折与舒缓基调冲突，建议调整其一"

#### Scenario: 评估生成结果
- **WHEN** 生成完成后，用户点击"不满意"
- **THEN** 系统基于当前配置显示优化建议，如"对话过多可能削弱悬疑感，建议降低对话比例"

#### Scenario: 基于此结果微调
- **WHEN** 用户在微调输入框输入"增加更多环境描写细节"并点击"微调"
- **THEN** AI 在当前生成结果基础上追加局部修改，而非重新生成全文

## MODIFIED Requirements

### Requirement: TempCreationInstructions 接口
TempCreationInstructions 接口修改：
- `characterIntentions` 类型从 `Record<string, string>` 改为 `Record<string, { enabled: boolean, intention: string }>`
- 新增 `characterRelationPairs?: Array<{ charA: string, charB: string, dynamic: string }>` 字段
- 删除 `characterRelationDynamic?: string` 字段（被 characterRelationPairs 替代）

### Requirement: ContextWeaver.buildTempInstructions
buildTempInstructions 函数适配新的 characterIntentions 结构：仅注入 `enabled: true` 且 `intention` 非空的角色意图。适配 characterRelationPairs：注入格式为"角色A ↔ 角色B：关系方向"。

### Requirement: creation store
creation store 扩展：
- 新增 `conflicts` computed 属性（实时冲突检测结果）
- 新增 `detectConflicts()` 函数
- 新增 `presets` 常量和 `applyPreset(name)` action
- 新增 `configSnapshots` 栈和 `pushSnapshot()` / `popSnapshot()` 函数
- 新增 `generatedWordCount` ref（实时字数统计）
- 新增 `cancelGeneration()` action（调用 ai:cancel）
- 新增 `evaluationResult` ref 和 `evaluateResult(rating)` action
- 新增 `refineResult(instruction)` action（微调）
- `characterIntentions` 结构改为 `Record<string, { enabled: boolean, intention: string }>`
- `characterRelationDynamic` 字段替换为 `characterRelationPairs: Array<{ charA, charB, dynamic }>`
