# 世界书三级记忆架构升级 Spec

## Why
现有世界书的 P0/P1/P2 仅是注入排序优先级标签,无语义区分。用户需要将其升级为真正的三级记忆架构:P0 宪法层（固定强制携带）、P1 场景层（场景触发器,进入场景自动加载行为规则）、P2 关系层（角色关系网络,同框时注入互动模式）,并实现三层裁决链,彻底解决长篇小说设定前后矛盾问题。

## What Changes
- **重新定义 P0/P1/P2 语义**：从排序标签升级为三级记忆架构（P0 宪法 / P1 场景触发器 / P2 关系网络）
- P0 增强：新增"典型环境中的典型行为"字段（恩格斯式社会逻辑）
- P1 增强：新增"场景标签 + 自动触发行为列表"结构化字段,支持基于场景名自动触发
- P2 增强（**BREAKING**）：新增"关系连线"独立数据结构（节点A ↔ 节点B + 互动模式 + 公私切换）
- ContextWeaver 裁决链：P0 覆盖 P1,P2 覆盖 P1,实现三层仲裁
- P2 触发性检索：章节中出现角色 A 和 B 时,自动检索二者的关系连线注入上下文
- 世界书 UI 重构：P0/P1/P2 分区展示,P1 场景行为列表编辑器,P2 关系网络图编辑器

## Impact
- Affected specs: deep-style-engine-and-character-worldbook-enhancement, extend-context-binding-to-style-and-theater
- Affected code:
  - electron-main/types/index.ts（WorldbookEntry 扩展字段,新增 WorldbookRelation 接口）
  - electron-main/db/migrations/009_worldbook_three_tier.sql（新表 + 字段）
  - electron-main/services/ContextWeaver.ts（裁决链 + P2 触发性检索）
  - electron-main/main.ts（worldbook:relation-* IPC）
  - electron-main/preload.ts（关系网络 API）
  - src/stores/worldbook.ts（关系网络 store actions）
  - src/views/WorldbookView.vue（P0/P1/P2 分区 UI,P1 行为列表编辑器,P2 关系图编辑器）

## 4 万字场景考量
- P0 固定注入占比约 15% 上下文（4 万字场景约 5000 tokens）,不会导致超限
- P1 场景触发器仅注入当前场景（1-3 条）,占比 20-30%
- P2 关系网络仅注入同框角色连线（1-5 条）,按需调用
- 三层总 token 约 8000-12000,加上 system prompt + 角色卡 + history,在 32K 上下文限制内

## ADDED Requirements

### Requirement: P0 宪法层增强 — 典型环境典型行为
P0 条目 SHALL 新增 `typicalBehavior` 字段,存储"整个社会形态下人的普遍生存策略"（恩格斯式社会逻辑）,AI 续写涉及"求人/通关/晋升"情节时默认携带此逻辑。

#### Scenario: P0 典型行为注入
- **WHEN** P0 条目 `typicalBehavior` 非空（如"官本位稀缺社会,送礼求办事是标准生存本能"）
- **THEN** ContextWeaver 在 system 消息中注入：【P0 宪法·典型行为】{typicalBehavior}
- **AND** AI 续写涉及"求人/通关/晋升"情节时默认采用此行为逻辑,无需额外提醒

### Requirement: P1 场景触发器 — 场景标签 + 自动触发行为列表
P1 条目 SHALL 新增 `sceneTag`（场景标签：强制形容词+地点,如"腐败的医院"）和 `triggerBehaviors`（自动触发行为列表,字符串数组）字段。当章节场景或编辑器文本包含 `sceneTag` 时,自动触发该 P1 条目。

#### Scenario: 进入腐败医院场景
- **WHEN** 章节场景 `location` 字段为"腐败的医院",或编辑器文本包含"腐败的医院"
- **THEN** 该 P1 条目自动触发,`triggerBehaviors` 三条行为铁律注入 author_note
- **AND** AI 续写时默认开启这些行为逻辑（挂号塞红包、暗示加急费、床位紧缺）

#### Scenario: 场景标签关键词触发
- **WHEN** `sceneTag` 为"腐败的医院",用户输入或历史文本出现"医院"
- **THEN** 走现有 keywords 触发机制（若 `keywords` 包含"医院"）或 `sceneTag` 模糊匹配触发

### Requirement: P2 关系网络 — 节点连线结构
系统 SHALL 新增 `worldbook_relations` 表,存储角色间关系连线：节点A ID、节点B ID、互动模式（公私两种场景）、历史惯性动作。

#### Scenario: 将军与副官的公私切换
- **WHEN** P2 关系连线记录：将军 ↔ 副官,公众场合"苛刻罚站当众羞辱",无人角落"低声问吃饭了吗"
- **THEN** AI 生成二人对手戏时,根据当前场景（公众/私人）自动调用对应的互动模式
- **AND** 注入格式：【P2 关系·{A}↔{B}】公：{publicPattern}；私：{privatePattern}；惯性：{inertiaAction}

### Requirement: P2 触发性检索
当章节中同时出现角色 A 和角色 B 时,ContextWeaver SHALL 自动检索 `worldbook_relations` 表中二者的连线,将关系描述注入下一句生成。

#### Scenario: 李四与张三同框
- **WHEN** 续写时 `activeCharacters` 包含李四和张三,且 `worldbook_relations` 存在二者连线
- **THEN** 自动检索连线,注入"李四说话从上往下压,张三低头找墙角攥拳头"的互动模式
- **AND** 用完后退出上下文（按需调用,非常驻）

### Requirement: 三层裁决链
ContextWeaver SHALL 实现三层仲裁：P0（宪法）> P2（关系）> P1（场景）。冲突时高层覆盖低层。

#### Scenario: P0 覆盖 P1
- **WHEN** P1（腐败医院）让院长贪污,但 P0 设定"世界有神明实时审判"
- **THEN** 注入 P1 时附加 P0 裁决提示：【P0 裁决】本世界有神明实时审判,P1 场景行为必须改写为"院长躲在密室偷偷收钱,时刻伴随恐惧"
- **AND** AI 续写时遵循 P0 约束改写 P1 行为

#### Scenario: P2 覆盖 P1
- **WHEN** P1（腐败医院）规定"所有人都要送礼",但 P2 显示当前角色是"院长的亲生父亲"
- **THEN** 注入 P2 时附加裁决提示：【P2 裁决】{A}是{B}的亲生父亲,P1 普遍规则被覆盖,改为"院长亲自小跑出来迎接"
- **AND** AI 续写时遵循 P2 关系覆盖 P1 场景规则

## MODIFIED Requirements

### Requirement: P0/P1/P2 语义重定义
现有 P0/P1/P2 仅用于 `sortWorldbook` 排序。升级后：
- **P0（宪法层）**：固定在 system 消息根提示词,每轮强制携带,占比约 15%。存储六维度：核心法则、社会权力结构、文化集体心理、历史纵深感、异常缺口、典型环境典型行为。
- **P1（场景层）**：随章节动态挂载,进入场景时自动触发,占比 20-30%。存储场景标签 + 自动触发行为列表。
- **P2（关系层）**：按需调用,角色同框时检索连线注入。独立 `worldbook_relations` 表,不再作为 `worldbook_entries` 的 priority。

#### Scenario: P0 条目注入
- **WHEN** P0 条目被触发（P0 默认 always-triggered,或 keywords 匹配）
- **THEN** 注入 system 消息,格式：【P0 宪法·{title}】{六维度字段}
- **AND** 排序仍在 system 世界书最前（已有 `sortWorldbook` p0→p1→p2）

#### Scenario: P1 条目注入
- **WHEN** P1 条目被场景标签或 keywords 触发
- **THEN** 注入 author_note,格式：【P1 场景·{sceneTag}】触发行为：{triggerBehaviors.join('；')}
- **AND** 用完后按场景替换（新场景触发新 P1,旧 P1 退出）

### Requirement: ContextWeaver 三层注入顺序
ContextWeaver 的 system 消息注入顺序 SHALL 调整为：全局指令 → L1指令 → 风格指纹 → **P0 宪法层世界书** → 角色卡。author_note 注入顺序：场景状态 → **P1 场景层世界书 + P2 关系裁决** → 用户输入。

#### Scenario: system 消息中 P0 集中注入
- **WHEN** 多个 P0 条目被触发
- **THEN** 集中在 system 消息的"P0 宪法层"区块,统一标注【P0 宪法层】前缀
- **AND** P1/P2 的 system 位置条目（若存在）在 P0 之后

#### Scenario: author_note 中 P1 + P2 裁决注入
- **WHEN** P1 场景触发 + P2 关系同框
- **THEN** author_note 先注入 P1 场景行为,再注入 P2 关系裁决（若与 P1 冲突则附加裁决提示）

### Requirement: 世界书 UI 三级分区
WorldbookView SHALL 将左侧树分为三个分区：P0 宪法层、P1 场景层、P2 关系网络。P2 分区展示关系连线列表（A ↔ B 标签）,点击进入关系编辑器。

#### Scenario: P2 关系编辑器
- **WHEN** 用户在 P2 分区点击"新建关系"
- **THEN** 弹出关系编辑器：选择角色 A（下拉）、选择角色 B（下拉）、填写公众互动模式、私人互动模式、历史惯性动作
- **AND** 保存后存入 `worldbook_relations` 表,左侧树显示"A ↔ B"标签

#### Scenario: P1 场景行为列表编辑器
- **WHEN** 用户编辑 P1 条目
- **THEN** 右侧详情区显示"场景标签"输入框 + "自动触发行为"列表编辑器（增删改条目）
- **AND** 保存后 `sceneTag` 和 `triggerBehaviors` 存入 `worldbook_entries` 新字段
