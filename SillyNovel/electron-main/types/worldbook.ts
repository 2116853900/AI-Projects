// electron-main/types/worldbook.ts
// 世界书类型:条目、关系、注入统计、场景上下文

// 世界书优先级(与 worldbook_entries.priority CHECK 约束一致)
export type Priority = 'p0' | 'p1' | 'p2'

// 世界书注入位置(与 worldbook_entries.inject_pos CHECK 约束一致)
export type InjectPosition = 'system' | 'author_note'

// 世界书生效范围(与 worldbook_entries.scope CHECK 约束一致)
export type Scope = 'global' | 'chapters'

// 世界书条目(与 worldbook_entries 表对应,字段名为 keywords 非 triggers)
export interface WorldbookEntry {
  id: string
  projectId: string
  title: string
  priority: Priority
  injectPos: InjectPosition
  scope: Scope
  scopeChapters?: string[]
  keywords: string[]
  content: string
  // 运行时状态:标记是否被关键词触发(数据库不持久化,默认 false)
  triggered?: boolean
  groupLabel?: string
  // deep-style-engine: 深度世界书字段(可选,与 worldbook_entries 表对应列)
  atmosphere?: string
  function?: string
  metaphor?: string
  // 深度创作资产提取器: 文明逻辑(可选,仅异质文明设定填写)
  civilizationLogic?: string
  // 三级记忆架构增强字段
  sceneTag?: string  // P1 场景标签：强制形容词+地点(如"腐败的医院")
  triggerBehaviors?: string[]  // P1 自动触发行为列表
  typicalBehavior?: string  // P0 典型环境典型行为(恩格斯式社会逻辑)
  // 裁决链冲突标记:显式标注该条目涉及的冲突主题(如 ["诚实","收红包"])
  // 仅当不同层级条目(P0/P1/P2)存在共同 conflictTag 时,ContextWeaver 才注入对应裁决提示
  // 未标注时默认无冲突,不注入裁决提示(满足无冲突场景的负面验证)
  conflictTags?: string[]
  // Task 5: 注入统计(从 worldbook_inject_stats 表聚合的虚拟字段,前端展示用)
  injectStats?: Array<{ chapter: string | number; count: number }>
  createdAt: number
  updatedAt: number
}

// P2 关系网络条目(与 worldbook_relations 表对应)
export interface WorldbookRelation {
  id: string
  projectId: string
  charAId: string
  charBId: string
  charAName: string
  charBName: string
  publicPattern: string   // 公众场合互动模式
  privatePattern: string  // 私人场合互动模式
  inertiaAction: string   // 历史惯性动作(不可违背的连线惯性)
  keywords: string[]      // 触发关键词(可选,用于场景关键词匹配)
  // 裁决链冲突标记:显式标注该关系涉及的冲突主题
  // 仅当与 P0/P1 条目存在共同 conflictTag 时才注入对应裁决提示
  conflictTags?: string[]
  createdAt: number
  updatedAt: number
}

// 世界书注入统计(与 worldbook_inject_stats 表对应)
export interface InjectStat {
  id: string
  entryId: string
  chapterId: string
  chapterTitle: string
  count: number
  lastInjectedAt: number
}

// 场景上下文
export interface SceneContext {
  chapterId: string
  chapterTitle: string
  location: string
  presentCharacters: string[]
  mode: 'ask' | 'god'
  atmosphere?: string
}

// 世界书条目数据库行(与 worldbook_entries 表对应,snake_case)
export interface WorldbookRow {
  id: string
  project_id: string
  title: string
  priority: string
  inject_pos: string
  scope: string
  scope_chapters: string | null
  keywords: string
  content: string
  triggered: number
  group_label: string | null
  atmosphere: string | null
  function: string | null
  metaphor: string | null
  civilization_logic: string | null
  scene_tag: string | null
  trigger_behaviors: string | null
  typical_behavior: string | null
  conflict_tags: string | null
  created_at: number
  updated_at: number
  is_deleted: number
  deleted_at: number | null
}
