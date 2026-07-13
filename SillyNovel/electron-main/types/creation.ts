// electron-main/types/creation.ts
// 创作模块类型:上下文编织器、创作草稿、临时创作控制项、L2 扰动配置

import type { ChatMessage } from './ai'
import type { CharacterCard } from './character'
import type { SceneContext, WorldbookEntry, WorldbookRelation } from './worldbook'
import type { StyleRole } from './style'

// 创作模块:临时创作控制项(19 个高阶控制项中的 16 项,禁止元素列表与引用指定设定在 ContextWeaverInput 中单独处理)
export interface TempCreationInstructions {
  wordCount?: string                    // 字数目标,如"500-1000"
  narrativePace?: number                // 叙事节奏 档位值 0/2.5/5/7.5/10,默认5(档位3·中速·自然推进)
  characterPerspective?: string         // 视角角色,默认"自动"(当 perspectiveType 为第一人称/第三人称有限时选择具体角色)
  perspectiveType?: string              // 视角类型,默认"自动"(自动/第一人称/第三人称有限/第三人称全知/第二人称/多视角切换)
  perspectiveLimitation?: string        // 视角限制说明,如"不能看到反派内心"
  emotionalTone?: string                // 情绪基调,默认"自动"
  emotionalIntensity?: number           // 情绪强度 档位值 0/2.5/5/7.5/10,默认5(档位3·中等·适度渲染,与 emotionalTone 配合使用)
  infoDensity?: number                  // 信息释放密度 档位值 0/2.5/5/7.5/10,默认5(档位3·中等·适度揭示)
  dialogueRatio?: number                // 对话与叙述比例 档位值 0/2.5/5/7.5/10,默认5(档位3·均衡·各半)
  plotDirection?: string                // 剧情走向选择,默认"自动"
  plotTwistIntensity?: number           // 情节转折强度 档位值 0/2.5/5/7.5/10,默认5(档位3·中等·适度转折)
  characterIntentions?: Record<string, { enabled: boolean, intention: string }>  // 角色行为意图,key=角色ID,value={enabled,intention}
  characterRelationPairs?: Array<{ charA: string, charB: string, dynamic: string }>  // 角色关系动态(角色对)
  suspensePosition?: string             // 悬念设置位置,默认"自动"
  foreshadowing?: string                // 伏笔埋设
  paragraphLengthPreference?: string    // 段落长度偏好,默认"自动"
  cohesionDensity?: number              // 衔接紧密度 档位值 0/2.5/5/7.5/10,默认5(档位3·紧密·默认衔接,仅续写模式)
  timelineControl?: string              // 时间线控制,默认"自动"(仅续写模式)
  sceneSwitch?: string                  // 场景切换,默认"自动"(仅续写模式)
}

// 剧场模块:推演控制项(与创作模块 TempCreationInstructions 相似但精简,专注对话推演场景)
export interface TheaterControls {
  responseLength?: number               // 推演响应长度 0-10,默认5
  emotionalIntensity?: number           // 情绪强度 0-10,默认5
  dialogueDensity?: number              // 对话密度 0-10,默认7(剧场偏对话)
  narrationRatio?: number               // 旁白比例 0-10,默认3(剧场偏少)
  narrativeStyle?: string               // 推演风格,默认"自动"
  contextHint?: string                  // 前情提示(可选,补充章节前情)
  characterHints?: Record<string, string>  // 角色行为提示,key=角色ID,value=提示文本
}

// 上下文编织器输入
export interface ContextWeaverInput {
  projectId: string
  chapterId: string
  scene: SceneContext
  activeCharacters: CharacterCard[]
  worldbookEntries: WorldbookEntry[]
  styleRole?: StyleRole
  history: ChatMessage[]
  userInput: string
  placeholders?: Record<string, string>
  aiLevel: 'off' | 'light' | 'medium' | 'heavy'
  /**
   * L2 扰动数值强度(0-1),用于 LLMService.applyL2Perturbation
   * - 0 表示无扰动(完全使用基准值)
   * - 1 表示最大扰动
   *
   * A-10: 此字段现已由后端从 aiLevel 统一转换(humanityLevelToNumber),
   * 前端 IPC 层只需传 aiLevel 字符串,无需再传 humanityLevel 数值。
   * 字段保留为可选以兼容旧调用方,后端优先使用从 aiLevel 转换的值。
   */
  humanityLevel?: number
  /**
   * P2 关系网络条目(可选,用于触发性关系连线注入)
   * 当 activeCharacters 中两个角色均存在对应关系连线时,自动注入 P2 关系互动模式
   */
  worldbookRelations?: WorldbookRelation[]
  // 创作模块:创作模式(可选,现有调用方不传时默认 'writing';创作模块显式传递)
  creationMode?: 'writing' | 'continue' | 'rewrite'
  // 创作模块:临时创作控制项(可选,仅当次请求生效,不持久化)
  tempCreationInstructions?: TempCreationInstructions
  // 创作模块:自由创作指令(可选,注入 L2 指令块最前方,优先级最高)
  freeCreationInstruction?: string
  // 创作模块:禁止元素列表(可选,注入 L1 指令块作为叙事约束指纹临时补充约束)
  forbiddenElements?: string[]
  // 创作模块:强制引用的世界书条目 ID 列表(可选,无论触发词是否命中都强制注入)
  forcedWorldbookEntryIds?: string[]
  // 剧场模块:推演控制项(可选,仅剧场模式传递,注入系统提示指导推演风格)
  theaterControls?: TheaterControls
  // H0001 修复: 自定义系统前缀(由 IPC 层从 ConfigStore 读取后注入,ContextWeaver 不再直接访问 ConfigStore)
  customPrefixEnabled?: boolean
  customSystemPrefix?: string
}

// 创作模块:草稿持久化(保存到 projects.creation_draft_json,跨会话恢复创作状态)
export interface CreationDraft {
  currentMode: 'writing' | 'continue' | 'rewrite'
  controlItems: Record<string, unknown>
  writingInstruction: string
  rewriteSourceText: string
}

// 上下文编织器输出(SubTask 11.1: 返回 messages 数组,对齐 spec)
export interface ContextWeaverOutput {
  messages: ChatMessage[]              // 拼装后的消息数组(system + user)
  triggeredEntries: WorldbookEntry[]  // 触发的世界书条目
  estimatedTokens: number             // 预估 token 总数
  // 可选调试元数据(不影响主流程,仅用于日志/诊断)
  metadata?: {
    totalTokens: number
    systemTokens: number
    userTokens: number
    weaverDurationMs: number
  }
}

// L2 动态扰动后的配置
export interface L2PerturbedConfig {
  temperature: number
  frequency_penalty: number
  presence_penalty: number
  top_p: number
}
