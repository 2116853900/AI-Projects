// electron-main/types/character.ts
// 角色类型:角色卡、角色行、字段组、关系、秘密、场景切片、外貌

import type { Dialogue } from './ai'

// 角色定位
export type Role = 'protagonist' | 'supporting' | 'antagonist' | 'group'

// 角色标签
export type TagKind = 'distilled' | 'worldbook'

// 角色字段组的 fieldKey(与 character_fields.field_key CHECK 约束一致)
export type CharacterFieldKey = 'coreSetting' | 'dialogueExample' | 'narrativeStyle' | 'appearance' | 'background' | 'secret' | 'formOfAddress'

// 秘密曝光度(与 Secret.exposure 字段对应)
export type SecretExposure = 'hidden' | 'hinted' | 'revealed'

// 角色字段组(与 character_fields 表对应)
export interface CharacterFieldGroup {
  id: string
  characterId: string
  fieldKey: CharacterFieldKey
  label: string
  preview: string
  content: string
  type: 'text' | 'dialogue'
  dialogues?: Dialogue[]
  createdAt: number
  updatedAt: number
}

// 角色关系(与 character_relations 表对应)
export interface CharacterRelation {
  id: string
  characterId: string
  targetId: string
  targetName: string
  label: string
  targetRole: Role
  createdAt: number
}

// 角色秘密(与 characters.secrets_json 数组元素对应)
export interface Secret {
  content: string
  exposure: SecretExposure
  impact: string
}

// 角色场景切片(与 characters.scene_slices_json 数组元素对应)
export interface SceneSlice {
  trigger: string
  behavior: string
  language: string
}

// 深度角色卡:结构化外貌对象
export interface AppearanceDetail {
  age: string        // 年龄范围
  face: string       // 面容特征(脸型、五官、肤色)
  hair: string       // 发型发色
  clothing: string   // 衣着(款式、颜色、质感、层次)
  shoes: string      // 鞋子
  accessories: string // 常随身携带的物品
  posture: string    // 体态与身高
}

// 角色卡(与 characters 表对应)
export interface CharacterCard {
  id: string
  projectId: string
  name: string
  avatarText: string
  role: Role
  keywords: string[]
  tags: TagKind[]
  fieldGroups: CharacterFieldGroup[]
  relations: CharacterRelation[]
  sourceText?: string
  // deep-style-engine: 深度角色塑造字段(可选,与 characters 表 *_json 列对应)
  secrets?: Secret[]
  sceneSlices?: SceneSlice[]
  ambiguities?: string[]
  // 深度创作资产提取器: 角色深度字段(可选)
  alias?: string                    // 别称/昵称/头衔
  corePersona?: string              // 核心人设(含内在矛盾)
  hiddenPersona?: string            // 隐藏人设
  realPersona?: string              // 真实人设
  thoughtFragment?: string          // 思想碎片
  reactionPattern?: string          // 反应模式
  appearanceJson?: AppearanceDetail // 结构化外貌对象
  // Task 5: 对话示例虚拟字段(从 fieldGroups 中 dialogueExample 类型提取,方便前端直接访问)
  dialogueExamples?: Dialogue[]
  createdAt: number
  updatedAt: number
}

// 角色卡数据库行格式(snake_case + JSON 字段,与 characters 表对应)
// characterCardToRow 返回此类型,characterRowToCard 接受此类型
// 注:深度字段列由 migration 005/006 添加,旧数据库行可能缺列,故深度字段设为可选
export interface CharacterRow {
  id: string
  project_id: string
  name: string
  avatar_text?: string | null
  role: Role
  keywords?: string | null
  tags?: string | null
  source_text?: string | null
  // deep-style-engine: 深度角色塑造字段(序列化为 JSON 字符串,旧数据可能缺列)
  secrets_json?: string | null
  scene_slices_json?: string | null
  ambiguities_json?: string | null
  // 深度创作资产提取器: 角色深度字段(纯文本 + 结构化外貌 JSON,旧数据可能缺列)
  alias?: string | null
  core_persona?: string | null
  hidden_persona?: string | null
  real_persona?: string | null
  thought_fragment?: string | null
  reaction_pattern?: string | null
  appearance_json?: string | null
  created_at: number
  updated_at: number
}

// 角色字段组数据库行(与 character_fields 表对应,snake_case)
export interface CharacterFieldRow {
  id: string
  character_id: string
  field_key: string
  label: string
  preview: string
  content: string
  type: string
  dialogues: string | null
  created_at: number
  updated_at: number
}

// 角色关系数据库行(与 character_relations 表对应,snake_case)
export interface CharacterRelationRow {
  id: string
  character_id: string
  target_id: string
  target_name: string
  label: string
  target_role: string
  created_at: number
}
