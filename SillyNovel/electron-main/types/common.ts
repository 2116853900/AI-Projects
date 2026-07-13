// electron-main/types/common.ts
// 通用类型:不属于特定领域的类型

// 聊天消息类型(与 chat_messages 表 type 字段一致)
export type MessageType = 'system' | 'author' | 'character' | 'god'

// Task 98: 章节数据库行类型(与 src/types/electron.d.ts 中的 ChapterRow 保持一致)
// snake_case,与 chapters 表对应
// Task 136: 统一类型源,electron.d.ts 和 writing.ts 从此处导入,消除重复定义
export interface ChapterRow {
  id: string
  volume_id: string
  title: string
  content: string
  word_count: number
  order: number
  tags: string | null
  created_at: number
  updated_at: number
  is_deleted: number
  deleted_at: number | null
}

// Task 136: 项目信息(camelCase,前端使用;与 ProjectRow 的 snake_case 区分)
// 统一类型源,electron.d.ts 和 writing.ts 从此处导入,消除重复定义
export interface ProjectInfo {
  id: string
  name: string
  targetWordCount?: number
  createdAt?: number
  updatedAt?: number
}

// 项目数据库行(与 projects 表对应,snake_case)
export interface ProjectRow {
  id: string
  name: string
  path: string
  created_at: number
  updated_at: number
  word_count: number
  target_word_count: number
  current_chapter_id: string | null
  current_volume_id: string | null
  settings: string | null
  is_deleted: number
  deleted_at: number | null
}

// 聊天消息数据库行(与 chat_messages 表对应,snake_case)
export interface ChatMessageRow {
  id: string
  chapter_id: string
  type: string
  speaker: string | null
  speaker_id: string | null
  text: string
  timestamp: number
  insertable: number
  inserted: number
  char_class: string | null
  tokens: number | null
}

// 项目导入元数据(ZIP 中 project_meta.json 的结构)
export interface ProjectImportMeta {
  project: {
    id: string
    name: string
    path?: string
    created_at?: number
    updated_at?: number
    word_count?: number
    target_word_count?: number
    current_chapter_id?: string | null
    current_volume_id?: string | null
    settings?: string | null
    active_style_id?: string | null
    creation_draft_json?: string | null
  }
  volumes?: Array<{ id: string; project_id: string; title: string; order: number; created_at: number; updated_at: number }>
  chapters?: ChapterRow[]
  presets?: Array<{ id: string; project_id: string; name: string; description: string; control_items_json: string; source: string; created_at: number; updated_at: number }>
}
