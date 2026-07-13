// electron-main/services/transform/characterFieldTransform.ts
//
// Task 4: 角色字段组 / 关系的 DB 行 <-> 业务对象 转换函数
// 从 main.ts 提取,保持实现完全不变。

import type { CharacterFieldGroup } from '../../types'
import { safeParseArray } from './utils'

// 将角色字段组对象转换为数据库行格式
function fieldGroupToRow(fg: any, characterId: string): any {
  const now = Date.now()
  return {
    id: fg.id,
    character_id: characterId,
    field_key: fg.fieldKey,
    label: fg.label || '',
    preview: fg.preview || '',
    content: fg.content || '',
    type: fg.type || 'text',
    dialogues: fg.dialogues ? JSON.stringify(fg.dialogues) : null,
    created_at: fg.createdAt || now,
    updated_at: now,
  }
}

// 将数据库行转换为角色字段组对象
function fieldRowToGroup(row: any): CharacterFieldGroup {
  return {
    id: row.id,
    characterId: row.character_id,
    fieldKey: row.field_key,
    label: row.label,
    preview: row.preview || '',
    content: row.content || '',
    type: row.type,
    dialogues: row.dialogues ? safeParseArray(row.dialogues) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export { fieldGroupToRow, fieldRowToGroup }
