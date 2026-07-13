// electron-main/services/transform/worldbookTransform.ts
//
// Task 4: 世界书条目 / 关系网络的 DB 行 <-> 业务对象 转换函数
// 从 main.ts 提取,保持实现完全不变。

import type { WorldbookEntry, WorldbookRelation, CharacterRelation } from '../../types'
import { safeParseArray } from './utils'

// 将角色关系对象转换为数据库行格式
function relationToRow(rel: any, characterId: string): any {
  return {
    id: rel.id,
    character_id: characterId,
    target_id: rel.targetId,
    target_name: rel.targetName,
    label: rel.label || '',
    target_role: rel.targetRole,
    created_at: rel.createdAt || Date.now(),
  }
}

// 将数据库行转换为角色关系对象
function relationRowToRel(row: any): CharacterRelation {
  return {
    id: row.id,
    characterId: row.character_id,
    targetId: row.target_id,
    targetName: row.target_name,
    label: row.label,
    targetRole: row.target_role,
    createdAt: row.created_at,
  }
}

// 将世界书条目对象转换为数据库行格式
function worldbookEntryToRow(entry: any): any {
  const now = Date.now()
  return {
    id: entry.id,
    project_id: entry.projectId,
    title: entry.title,
    priority: entry.priority || 'p2',
    inject_pos: entry.injectPos || 'system',
    scope: entry.scope || 'global',
    scope_chapters: entry.scopeChapters ? JSON.stringify(entry.scopeChapters) : null,
    keywords: JSON.stringify(entry.keywords || []),
    content: entry.content || '',
    triggered: entry.triggered ? 1 : 0,
    group_label: entry.groupLabel || null,
    // deep-style-engine: 深度世界书字段(纯文本,无需 JSON 序列化)
    atmosphere: entry.atmosphere || null,
    function: entry.function || null,
    metaphor: entry.metaphor || null,
    // 深度创作资产提取器: 文明逻辑(纯文本,仅异质文明设定填写)
    civilization_logic: entry.civilizationLogic || '',
    // 三级架构增强字段
    scene_tag: entry.sceneTag || null,
    trigger_behaviors: entry.triggerBehaviors ? JSON.stringify(entry.triggerBehaviors) : null,
    typical_behavior: entry.typicalBehavior || null,
    // 裁决链冲突标记(JSON 数组字符串)
    conflict_tags: entry.conflictTags ? JSON.stringify(entry.conflictTags) : null,
    created_at: entry.createdAt || now,
    updated_at: now,
  }
}

// 将数据库行转换为世界书条目对象
function worldbookRowToEntry(row: any): WorldbookEntry {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    // 防御性默认值:与 worldbookEntryToRow 保持一致(写入时 priority || 'p2')
    // DB 虽有 NOT NULL+CHECK 约束,但迁移异常/直接 SQL 操作可能导致 null,
    // 此时下游 ContextWeaver 的 P0 强制触发检查(entry.priority === 'p0')会失效
    priority: (row.priority === 'p0' || row.priority === 'p1' || row.priority === 'p2') ? row.priority : 'p2',
    // 防御性默认值:与 worldbookEntryToRow 保持一致(写入时 injectPos || 'system')
    // 若 injectPos 为空,ContextWeaver 的 systemEntries/authorNoteEntries 过滤均不匹配,条目会被丢弃
    injectPos: (row.inject_pos === 'system' || row.inject_pos === 'author_note') ? row.inject_pos : 'system',
    scope: row.scope,
    scopeChapters: row.scope_chapters ? safeParseArray(row.scope_chapters) : undefined,
    keywords: safeParseArray(row.keywords),
    content: row.content || '',
    triggered: row.triggered === 1,
    groupLabel: row.group_label || undefined,
    // deep-style-engine: 深度世界书字段(纯文本,空值回退为空字符串)
    atmosphere: row.atmosphere || '',
    function: row.function || '',
    metaphor: row.metaphor || '',
    // 深度创作资产提取器: 文明逻辑(纯文本,空值回退为空字符串)
    civilizationLogic: row.civilization_logic || '',
    // 三级架构增强字段
    sceneTag: row.scene_tag || undefined,
    triggerBehaviors: row.trigger_behaviors ? safeParseArray(row.trigger_behaviors) : undefined,
    typicalBehavior: row.typical_behavior || undefined,
    // 裁决链冲突标记
    conflictTags: row.conflict_tags ? safeParseArray(row.conflict_tags) : undefined,
    // Task 9 (DYN-0024): 注入统计(从 worldbook_inject_stats 表聚合的虚拟字段)
    // IPC handler 通过 SQL 子查询注入 inject_stats_json,transform 层负责解析
    injectStats: row.inject_stats_json ? safeParseArray(row.inject_stats_json) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

// 将数据库行转换为 P2 关系网络对象
function relationRowToObject(row: any): WorldbookRelation {
  return {
    id: row.id,
    projectId: row.project_id,
    charAId: row.char_a_id,
    charBId: row.char_b_id,
    charAName: row.char_a_name,
    charBName: row.char_b_name,
    publicPattern: row.public_pattern || '',
    privatePattern: row.private_pattern || '',
    inertiaAction: row.inertia_action || '',
    keywords: safeParseArray(row.keywords),
    // 裁决链冲突标记
    conflictTags: row.conflict_tags ? safeParseArray(row.conflict_tags) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export { worldbookEntryToRow, worldbookRowToEntry, relationToRow, relationRowToRel, relationRowToObject }
