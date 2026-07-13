// electron-main/services/context-weaver/system-builders.ts
// ContextWeaver system 消息构建函数(从 ContextWeaver.ts 拆分,O-16)

import type {
  CharacterCard, WorldbookEntry, SceneContext, TempCreationInstructions,
  TheaterControls,
  Secret, SceneSlice, NarrativeConstraint, StyleRole
} from '../../types'
import { logger } from '../Logger'
import {
  MODULE_NAME, findField, sortCharacters,
  getAuthorFingerprint, getStructuralStyle, getNarrativeConstraint,
  buildFieldSection
} from './utils'

/**
 * 构建场景状态字符串
 * 注:虽然类型定义中 presentCharacters/chapterTitle/location 为必填,
 * 但通过 IPC 传入的运行时数据可能不完整,需做空值保护避免抛错导致整体编织失败。
 */
export function buildSceneState(scene: SceneContext): string {
  const title = scene?.chapterTitle || '未命名章节'
  const location = scene?.location || ''
  const characters = Array.isArray(scene?.presentCharacters) ? scene.presentCharacters.join(', ') : ''
  const mode = scene?.mode || 'ask'
  const baseScene = `【当前场景】章节：${title}，地点：${location}，在场角色：${characters}，模式：${mode}`
  if (mode === 'god') {
    return baseScene + '\n【推演指令】当前为上帝指令推演模式。以"角色名：对话内容"格式让选中角色卡参与推演，角色反应应符合其人设特征。旁白仅用1-2句简述关键环境或动作变化，不要写大段叙述。结合世界书设定推动剧情发展。每次回复3-6个发言，保持对话节奏紧凑。'
  }
  return baseScene
}

/**
 * 构建单个角色卡信息字符串
 * 包含:a. 人设(corePersona/coreSetting) a2. 外貌(appearanceJson/appearance) a3. 思想碎片 a4. 反应模式
 *      b. 对话样例(dialogueExample) c. 叙事风格(narrativeStyle)
 *      d. 秘密(secrets,分级注入) e. 情境切片(sceneSlices,场景匹配优先) f. 不确定性(ambiguities)
 * 深度字段(corePersona/appearanceJson/thoughtFragment/reactionPattern)优先于旧 fieldGroup 注入
 */
export function buildCharacterInfo(character: CharacterCard, scene?: SceneContext): string {
  const parts: string[] = []

  // a. 角色人设(深度字段优先:corePersona 替代 coreSetting fieldGroup 作为角色核心描述)
  if (character.corePersona && character.corePersona.trim() !== '') {
    parts.push(`【${character.name} - 人设】\n${character.corePersona}`)
  } else {
    const coreSetting = findField(character, 'coreSetting')
    if (coreSetting && coreSetting.content) {
      parts.push(`【${character.name} - 人设】\n${coreSetting.content}`)
    }
  }

  // a1. 别名(深度字段)
  if (character.alias && character.alias.trim() !== '') {
    parts.push(`【${character.name} - 别名】\n${character.alias.trim()}`)
  }

  // a1b. 隐藏人设(深度字段)
  if (character.hiddenPersona && character.hiddenPersona.trim() !== '') {
    parts.push(`【${character.name} - 隐藏人设】\n${character.hiddenPersona.trim()}`)
  }

  // a1c. 真实人设(深度字段)
  if (character.realPersona && character.realPersona.trim() !== '') {
    parts.push(`【${character.name} - 真实人设】\n${character.realPersona.trim()}`)
  }

  // a2. 外貌(深度字段优先:appearanceJson 展开为结构化外貌,undefined 时回退到 appearance fieldGroup)
  if (character.appearanceJson) {
    const ap = character.appearanceJson
    const apParts: string[] = []
    if (ap.age) apParts.push(`年龄：${ap.age}`)
    if (ap.face) apParts.push(`面容：${ap.face}`)
    if (ap.hair) apParts.push(`发型：${ap.hair}`)
    if (ap.clothing) apParts.push(`衣着：${ap.clothing}`)
    if (ap.shoes) apParts.push(`鞋子：${ap.shoes}`)
    if (ap.accessories) apParts.push(`随身物品：${ap.accessories}`)
    if (ap.posture) apParts.push(`体态：${ap.posture}`)
    if (apParts.length > 0) {
      parts.push(`【${character.name} - 外貌】\n${apParts.join('；')}`)
    }
  } else {
    const appearance = findField(character, 'appearance')
    if (appearance && appearance.content) {
      parts.push(`【${character.name} - 外貌】\n${appearance.content}`)
    }
  }

  // a3. 思想碎片(深度字段,作为单独一行注入)
  if (character.thoughtFragment && character.thoughtFragment.trim() !== '') {
    parts.push(`思想碎片：${character.thoughtFragment}`)
  }

  // a4. 反应模式(深度字段,作为单独一行注入)
  if (character.reactionPattern && character.reactionPattern.trim() !== '') {
    parts.push(`反应模式：${character.reactionPattern}`)
  }

  // b. 对话样例
  const dialogueExample = findField(character, 'dialogueExample')
  if (dialogueExample && dialogueExample.dialogues && dialogueExample.dialogues.length > 0) {
    const dialogues = dialogueExample.dialogues
      .map(d => `${d.speaker}: ${d.text}`)
      .join('\n')
    parts.push(`【${character.name} - 对话样例】\n${dialogues}`)
  }

  // c. 叙事风格
  const narrativeStyle = findField(character, 'narrativeStyle')
  if (narrativeStyle && narrativeStyle.content) {
    parts.push(`【${character.name} - 叙事风格】\n${narrativeStyle.content}`)
  }

  // d. 秘密(分级注入:revealed 全内容 / hinted 仅暗示存在 / hidden 仅计数)
  const secrets: Secret[] = Array.isArray(character.secrets) ? character.secrets : []
  if (secrets.length > 0) {
    const revealed = secrets.filter(s => s && s.exposure === 'revealed')
    const hinted = secrets.filter(s => s && s.exposure === 'hinted')
    const hidden = secrets.filter(s => s && s.exposure === 'hidden')
    const lines: string[] = []
    for (const s of revealed) {
      if (s && s.content) {
        lines.push(`[已揭露] ${s.content}（影响：${s.impact || ''}）`)
      }
    }
    for (const s of hinted) {
      // 仅暗示秘密存在,不注入具体内容
      lines.push(`[已暗示] 该角色隐藏着关于...的秘密（影响：${(s && s.impact) || ''}）`)
    }
    if (hidden.length > 0) {
      lines.push(`[未知] 该角色有 ${hidden.length} 个未揭露的秘密`)
    }
    if (lines.length > 0) {
      parts.push(`【${character.name} - 秘密】\n${lines.join('\n')}`)
    }
    logger.debug(
      MODULE_NAME,
      `角色 ${character.name || 'unknown'} 注入秘密:已揭露 ${revealed.length}/已暗示 ${hinted.length}/未知 ${hidden.length}`
    )
  }

  // e. 情境切片(场景匹配优先:匹配场景的切片全量注入,其余仅简短汇总)
  const sceneSlices: SceneSlice[] = Array.isArray(character.sceneSlices) ? character.sceneSlices : []
  if (sceneSlices.length > 0) {
    const matched: SceneSlice[] = []
    const unmatched: SceneSlice[] = []
    if (scene) {
      const location = (scene.location || '').trim()
      const present = Array.isArray(scene.presentCharacters) ? scene.presentCharacters : []
      for (const slice of sceneSlices) {
        const trigger = (slice && slice.trigger) || ''
        const isMatch = !!trigger && (
          (!!location && (trigger.includes(location) || location.includes(trigger))) ||
          present.some(c => typeof c === 'string' && !!c && (trigger.includes(c) || c.includes(trigger)))
        )
        if (isMatch) matched.push(slice)
        else unmatched.push(slice)
      }
    } else {
      // 无场景上下文:全部归为简短汇总
      unmatched.push(...sceneSlices)
    }
    const lines: string[] = []
    for (const slice of matched) {
      lines.push(`[当前场景匹配] 触发情境：${slice.trigger || ''}`)
      lines.push(`行为特征：${slice.behavior || ''}`)
      lines.push(`语言特征：${slice.language || ''}`)
    }
    if (unmatched.length > 0) {
      const briefList = unmatched
        .map(s => (s && s.trigger) || '')
        .filter(t => !!t)
        .join('；')
      if (briefList) {
        lines.push(`[其他情境] ${briefList}`)
      }
    }
    if (lines.length > 0) {
      parts.push(`【${character.name} - 情境切片】\n${lines.join('\n')}`)
    }
    logger.debug(
      MODULE_NAME,
      `角色 ${character.name || 'unknown'} 注入情境切片:匹配 ${matched.length}/其他 ${unmatched.length}`
    )
  }

  // f. 不确定性(作为补充说明注入)
  const ambiguities: string[] = Array.isArray(character.ambiguities) ? character.ambiguities : []
  if (ambiguities.length > 0) {
    const validAmbiguities = ambiguities.filter(a => typeof a === 'string' && a.trim() !== '')
    if (validAmbiguities.length > 0) {
      const lines = validAmbiguities.map(a => `- ${a}`)
      parts.push(`【${character.name} - 不确定性】\n${lines.join('\n')}`)
      logger.debug(
        MODULE_NAME,
        `角色 ${character.name || 'unknown'} 注入不确定性:${validAmbiguities.length} 条`
      )
    }
  }

  return parts.join('\n\n')
}

/**
 * 获取角色占位符替换文本:coreSetting.content + '\n' + narrativeStyle.content
 */
export function getCharacterPlaceholderText(character: CharacterCard): string {
  const coreSetting = findField(character, 'coreSetting')
  const narrativeStyle = findField(character, 'narrativeStyle')
  const parts: string[] = []
  if (coreSetting && coreSetting.content) parts.push(coreSetting.content)
  if (narrativeStyle && narrativeStyle.content) parts.push(narrativeStyle.content)
  return parts.join('\n')
}

/**
 * 构建作者思想指纹的 system 消息段落
 * 三层风格指纹第一层:创作哲学指导(母题/叙事位置/留白/真相态度)
 * @param style 风格角色(兼容 authorFingerprintJson JSON 字符串与 authorFingerprint 对象两种形式)
 * @returns 段落文本,若风格指纹为空则返回空字符串
 */
export function buildAuthorFingerprintSection(style: StyleRole | undefined): string {
  return buildFieldSection(getAuthorFingerprint(style), '【作者思想指纹】', [
    {
      key: '核心母题', label: '核心母题',
      fields: [
        {
          key: '主题词', label: '主题词',
          format: (v) => {
            if (Array.isArray(v) && v.length > 0) {
              const words = v
                .filter(w => typeof w === 'string' && w.trim() !== '')
                .map(w => w.trim())
              if (words.length > 0) return `主题词 ${words.join('、')}`
            }
            return null
          },
        },
        { key: '角色困境', label: '角色困境' },
        { key: '核心冲突', label: '核心冲突' },
        { key: '结局模式', label: '结局模式' },
      ],
    },
    {
      key: '叙事站立位置', label: '叙事站立位置',
      fields: [
        { key: '距离', label: '距离' },
        { key: '情感态度', label: '情感态度' },
        { key: '叙述声音', label: '叙述声音' },
      ],
    },
    {
      key: '留白位置与类型', label: '留白位置与类型',
      fields: [
        { key: '留白位置', label: '留白位置' },
        {
          key: '留白深度', label: '留白深度',
          format: (v) => (typeof v === 'number' && v > 0) ? `留白深度 ${v}` : null,
        },
        { key: '留白技巧', label: '留白技巧' },
      ],
    },
    {
      key: '对真相的态度', label: '对真相的态度',
      fields: [
        { key: '是否相信绝对真相', label: '是否相信绝对真相' },
        { key: '真相本质', label: '真相本质' },
        { key: '角色认知模式', label: '角色认知模式' },
      ],
    },
  ])
}

/**
 * 构建结构性子风格的 system 消息段落
 * 三层风格指纹第二层:文本结构指导(段落/视角/信息/钩子/对白/修辞/时间/环境 8 维度)
 * @param style 风格角色(兼容 structuralStyleJson JSON 字符串与 structuralStyle 对象两种形式)
 * @returns 段落文本,若风格指纹为空则返回空字符串
 */
export function buildStructuralStyleSection(style: StyleRole | undefined): string {
  return buildFieldSection(getStructuralStyle(style), '【结构性子风格】', [
    {
      key: '段落模式', label: '段落模式',
      fields: [
        { key: '平均长度', label: '平均长度' },
        { key: '长短分布', label: '长短分布' },
        { key: '过渡方式', label: '过渡方式' },
        { key: '视觉节奏', label: '视觉节奏' },
      ],
    },
    {
      key: '视角切换频率', label: '视角切换频率',
      fields: [
        { key: '切换频率', label: '切换频率' },
        { key: '切换粒度', label: '切换粒度' },
        { key: '切换方式', label: '切换方式' },
        { key: '主要视角类型', label: '主要视角类型' },
      ],
    },
    {
      key: '信息释放密度', label: '信息释放密度',
      fields: [
        { key: '密度级别', label: '密度级别' },
        { key: '信息类型分布', label: '信息类型分布' },
        { key: '释放模式', label: '释放模式' },
        { key: '重复容忍度', label: '重复容忍度' },
      ],
    },
    {
      key: '悬念钩子位置', label: '悬念钩子位置',
      fields: [
        { key: '安放位置', label: '安放位置' },
        { key: '钩子类型', label: '钩子类型' },
        { key: '回收时机', label: '回收时机' },
        {
          key: '钩子强度', label: '钩子强度',
          format: (v) => (typeof v === 'number' && v > 0) ? `钩子强度 ${v}/5` : null,
        },
      ],
    },
    {
      key: '对话叙述比例', label: '对话叙述比例',
      fields: [
        { key: '对白占比', label: '对白占比' },
        { key: '叙述作用', label: '叙述作用' },
        { key: '独白使用', label: '独白使用' },
      ],
    },
    {
      key: '修辞手法偏好', label: '修辞手法偏好',
      fields: [
        { key: '主要修辞', label: '主要修辞' },
        { key: '避免修辞', label: '避免修辞' },
        { key: '比喻领域', label: '比喻领域' },
      ],
    },
    {
      key: '时间处理方式', label: '时间处理方式',
      fields: [
        { key: '主要时序', label: '主要时序' },
        { key: '倒叙技巧', label: '倒叙技巧' },
        { key: '时间标记', label: '时间标记' },
        { key: '时长处理', label: '时长处理' },
      ],
    },
    {
      key: '环境描写功能', label: '环境描写功能',
      fields: [
        { key: '主要功能', label: '主要功能' },
        { key: '细节密度', label: '细节密度' },
        { key: '感官侧重', label: '感官侧重' },
      ],
    },
  ])
}

/**
 * 构建第1级指令块：叙事约束指纹五字段
 * 每字段以字段名为小标题后跟字段值，值"不适用"原样注入
 * @param style 风格角色
 * @param forbiddenElements 禁止元素列表(可选,创作模块临时补充约束)
 * @returns 段落文本，若叙事约束为空则返回"本层级无指令"
 */
export function buildL1Block(style: StyleRole | undefined, forbiddenElements?: string[]): string {
  const nc = getNarrativeConstraint(style)

  const lines: string[] = []
  let validCount = 0

  if (nc) {
    const fieldDefs: Array<{ key: keyof NarrativeConstraint; label: string }> = [
      { key: '描写精度边界', label: '描写精度边界' },
      { key: '情感呈现禁区', label: '情感呈现禁区' },
      { key: '信息释放节制', label: '信息释放节制' },
      { key: '对话沉默规则', label: '对话沉默规则' },
      { key: '高潮收束克制', label: '高潮收束克制' },
    ]

    for (const fd of fieldDefs) {
      const val = nc[fd.key]
      const trimmed = typeof val === 'string' ? val.trim() : ''
      if (trimmed && trimmed !== '不适用') validCount++
      lines.push(`- ${fd.label}：${trimmed || '不适用'}`)
    }
  }

  // 创作模块:禁止元素列表临时补充约束(在叙事约束指纹五字段之后追加)
  if (Array.isArray(forbiddenElements) && forbiddenElements.length > 0) {
    const validElements = forbiddenElements
      .map(e => (typeof e === 'string' ? e.trim() : ''))
      .filter(e => e)
    if (validElements.length > 0) {
      lines.push(`【临时补充约束】本次创作中禁止以下内容：${validElements.join('、')}`)
      validCount++
    }
  }

  if (validCount === 0) return '本层级无指令'
  return lines.join('\n')
}

/**
 * 构建临时创作指令文本(创作模块)
 * 将自由创作指令和临时创作控制项(非默认值)组装为可注入 L2 指令块的文本
 * @param temp 临时创作控制项(可选)
 * @param freeCreationInstruction 自由创作指令(可选,置于最前方,优先级最高)
 * @returns 拼接后的指令文本,两者都为空时返回空字符串
 */
export function buildTempInstructions(
  temp: TempCreationInstructions | undefined,
  freeCreationInstruction: string | undefined,
  activeCharacters: { id: string; name: string }[] | undefined
): string {
  // 如果两者都为空，返回空字符串
  if (!temp && !freeCreationInstruction) return ''

  const parts: string[] = []

  // 自由创作指令置于最前方，标注"用户参考指令"（弱化语气，降低 prompt injection 风险）
  // Task 76: 原"必须遵守"标注存在 prompt injection 风险，改为"参考创作"弱化指令优先级
  if (freeCreationInstruction && freeCreationInstruction.trim()) {
    parts.push('【用户参考指令·可作为补充约束参考】')
    parts.push(freeCreationInstruction.trim())
    parts.push('')
  }

  // 收集非默认值的控制项
  const instructionLines: string[] = []
  if (temp) {
    if (temp.wordCount && temp.wordCount.trim()) {
      instructionLines.push(`- 字数目标：${temp.wordCount.trim()}`)
    }
    // 视角：类型 + 角色 + 限制（组合为一条详细指令）
    {
      const perspectiveParts: string[] = []
      if (temp.perspectiveType && temp.perspectiveType !== '自动') {
        perspectiveParts.push(temp.perspectiveType)
      }
      if (temp.characterPerspective && temp.characterPerspective !== '自动') {
        perspectiveParts.push(`视角角色：${temp.characterPerspective}`)
      }
      if (temp.perspectiveLimitation && temp.perspectiveLimitation.trim()) {
        perspectiveParts.push(`限制：${temp.perspectiveLimitation.trim()}`)
      }
      if (perspectiveParts.length > 0) {
        instructionLines.push(`- 角色主视角：${perspectiveParts.join('，')}`)
      }
    }
    // 情绪基调（组合为一条详细指令）
    {
      const toneParts: string[] = []
      if (temp.emotionalTone && temp.emotionalTone !== '自动') {
        toneParts.push(temp.emotionalTone)
      }
      if (toneParts.length > 0) {
        instructionLines.push(`- 情绪基调：${toneParts.join('，')}`)
      }
    }
    if (temp.plotDirection && temp.plotDirection !== '自动') {
      instructionLines.push(`- 剧情走向：${temp.plotDirection}`)
    }
    if (temp.characterIntentions && Object.keys(temp.characterIntentions).length > 0) {
      // 构建 charId → 角色名映射，LLM 需要可读的角色名而非内部 ID
      const nameMap = new Map<string, string>(
        (activeCharacters || []).map(c => [c.id, c.name])
      )
      const validEntries = Object.entries(temp.characterIntentions)
        .filter(([, v]) => v && v.enabled && typeof v.intention === 'string' && v.intention.trim() !== '')
      if (validEntries.length > 0) {
        const intentions = validEntries
          .map(([charId, v]) => `${nameMap.get(charId) || charId}：${v.intention.trim()}`)
          .join('；')
        instructionLines.push(`- 角色行为意图：${intentions}`)
      }
    }
    if (temp.characterRelationPairs && temp.characterRelationPairs.length > 0) {
      for (const pair of temp.characterRelationPairs) {
        if (pair && pair.charA && pair.charB && pair.dynamic && pair.dynamic.trim()) {
          instructionLines.push(`- ${pair.charA} ↔ ${pair.charB}：${pair.dynamic.trim()}`)
        }
      }
    }
    if (temp.suspensePosition && temp.suspensePosition !== '自动') {
      instructionLines.push(`- 悬念设置位置：${temp.suspensePosition}`)
    }
    if (temp.foreshadowing && temp.foreshadowing.trim()) {
      instructionLines.push(`- 伏笔埋设：${temp.foreshadowing.trim()}`)
    }
    if (temp.paragraphLengthPreference && temp.paragraphLengthPreference !== '自动') {
      instructionLines.push(`- 段落长度偏好：${temp.paragraphLengthPreference}`)
    }
    if (temp.timelineControl && temp.timelineControl !== '自动') {
      instructionLines.push(`- 时间线控制：${temp.timelineControl}`)
    }
    if (temp.sceneSwitch && temp.sceneSwitch !== '自动') {
      instructionLines.push(`- 场景切换：${temp.sceneSwitch}`)
    }
  }

  if (instructionLines.length > 0) {
    parts.push('【本次创作临时指令】')
    parts.push(...instructionLines)
    parts.push('')
  }

  return parts.join('\n')
}

/**
 * 构建剧场推演指令文本(剧场模块)
 * 将 TheaterControls 中的非默认值控制项组装为可注入 L2 指令块的文本
 * @param controls 剧场推演控制项(可选)
 * @param activeCharacters 在场角色列表(用于将 characterHints 的 charId 映射为角色名)
 * @returns 拼接后的指令文本,为空时返回空字符串
 */
export function buildTheaterInstructions(
  controls: TheaterControls | undefined,
  activeCharacters: { id: string; name: string }[] | undefined
): string {
  if (!controls) return ''

  const instructionLines: string[] = []

  // 推演风格
  if (controls.narrativeStyle && controls.narrativeStyle !== '自动') {
    instructionLines.push(`- 推演风格：${controls.narrativeStyle}`)
  }

  // 推演响应长度（默认5，非默认值才注入）
  if (typeof controls.responseLength === 'number' && controls.responseLength !== 5) {
    instructionLines.push(`- 推演响应长度：${controls.responseLength}/10`)
  }

  // 情绪强度（默认5）
  if (typeof controls.emotionalIntensity === 'number' && controls.emotionalIntensity !== 5) {
    instructionLines.push(`- 情绪强度：${controls.emotionalIntensity}/10`)
  }

  // 对话密度（默认7，剧场偏对话）
  if (typeof controls.dialogueDensity === 'number' && controls.dialogueDensity !== 7) {
    instructionLines.push(`- 对话密度：${controls.dialogueDensity}/10`)
  }

  // 旁白比例（默认3，剧场偏少）
  if (typeof controls.narrationRatio === 'number' && controls.narrationRatio !== 3) {
    instructionLines.push(`- 旁白比例：${controls.narrationRatio}/10`)
  }

  // 前情提示
  if (controls.contextHint && controls.contextHint.trim()) {
    instructionLines.push(`- 前情提示：${controls.contextHint.trim()}`)
  }

  // 角色行为提示（charId → 角色名映射后注入）
  if (controls.characterHints && Object.keys(controls.characterHints).length > 0) {
    const nameMap = new Map<string, string>(
      (activeCharacters || []).map(c => [c.id, c.name])
    )
    const validHints = Object.entries(controls.characterHints)
      .filter(([, hint]) => typeof hint === 'string' && hint.trim() !== '')
    if (validHints.length > 0) {
      const hints = validHints
        .map(([charId, hint]) => `${nameMap.get(charId) || charId}：${hint.trim()}`)
        .join('；')
      instructionLines.push(`- 角色行为提示：${hints}`)
    }
  }

  if (instructionLines.length === 0) return ''

  const parts: string[] = []
  parts.push('【本次推演临时指令】')
  parts.push(...instructionLines)
  parts.push('')
  return parts.join('\n')
}

/**
 * 构建第2级指令块：角色卡信息 + system 位置世界书条目
 * @param activeCharacters 激活角色卡列表
 * @param systemEntries system 位置世界书条目
 * @param scene 场景上下文
 * @param tempInstructions 临时创作指令文本(可选,创作模块注入)
 * @param theaterInstructions 剧场推演指令文本(可选,剧场模块注入)
 * @returns 段落文本
 */
export function buildL2Block(
  activeCharacters: CharacterCard[],
  systemEntries: WorldbookEntry[],
  scene: SceneContext | undefined,
  tempInstructions?: string,
  theaterInstructions?: string
): string {
  const parts: string[] = []

  // 角色卡部分
  const charParts: string[] = []
  if (activeCharacters.length > 0) {
    const sortedCharacters = sortCharacters(activeCharacters)
    for (const character of sortedCharacters) {
      const info = buildCharacterInfo(character, scene)
      if (info) charParts.push(info)
    }
  }
  if (charParts.length > 0) {
    parts.push(`角色卡：\n${charParts.join('\n\n')}`)
  }

  // 世界书条目部分
  if (systemEntries.length > 0) {
    const entryParts: string[] = []
    for (const entry of systemEntries) {
      const lines: string[] = []
      if (entry.priority === 'p0') {
        lines.push(`【P0 宪法·${entry.title}】`)
      } else {
        lines.push(`设定：${entry.title}`)
      }
      if (entry.content) lines.push(`内容：${entry.content}`)
      if (entry.atmosphere?.trim()) lines.push(`氛围：${entry.atmosphere.trim()}`)
      if (entry.function?.trim()) lines.push(`叙事功能：${entry.function.trim()}`)
      if (entry.typicalBehavior?.trim()) {
        lines.push(`典型行为：${entry.typicalBehavior.trim()}`)
      }
      entryParts.push(lines.join('\n'))
    }
    if (entryParts.length > 0) {
      parts.push(`世界书条目：\n${entryParts.join('\n\n')}`)
    }
  }

  // 创作模块:临时创作指令(在角色卡和世界书条目之后追加)
  if (tempInstructions && typeof tempInstructions === 'string' && tempInstructions.trim()) {
    parts.push(tempInstructions.trim())
  }

  // 剧场模块:推演临时指令(在创作指令之后追加,剧场模式专用)
  if (theaterInstructions && typeof theaterInstructions === 'string' && theaterInstructions.trim()) {
    parts.push(theaterInstructions.trim())
  }

  if (parts.length === 0) return '本层级无指令'
  return parts.join('\n\n')
}

/**
 * 构建第3级指令块：技术性风格指纹 + 结构性子风格 + 作者思想指纹
 * 每字段以字段名为小标题后跟字段值
 * @param style 风格角色
 * @returns 段落文本，若无任何指纹则返回"本层级无指令"
 */
export function buildL3Block(style: StyleRole | undefined): string {
  const parts: string[] = []

  // 技术性风格指纹（9 字段）
  if (style?.styleFingerprint) {
    const fp = style.styleFingerprint
    const fpLines: string[] = []
    if (fp.sentenceRhythm?.trim()) fpLines.push(`- 句式节奏：${fp.sentenceRhythm.trim()}`)
    if (fp.endingRule?.trim()) fpLines.push(`- 结尾规则：${fp.endingRule.trim()}`)
    if (fp.dialogueStyle?.trim()) fpLines.push(`- 对白风格：${fp.dialogueStyle.trim()}`)
    if (fp.blankRule?.trim()) fpLines.push(`- 留白规则：${fp.blankRule.trim()}`)
    if (fp.philosophyExposure?.trim()) fpLines.push(`- 哲学暴露：${fp.philosophyExposure.trim()}`)
    if (typeof fp.narrativeTemperature === 'number' && fp.narrativeTemperature >= 0) fpLines.push(`- 叙事温度：${fp.narrativeTemperature}/10`)
    if (fp.technicalMode === true) fpLines.push(`- 技术模式：启用`)
    if (fp.emotionalResonance?.trim()) fpLines.push(`- 情感共鸣：${fp.emotionalResonance.trim()}`)
    const ac = fp.additionalConstraints as any
    if (Array.isArray(ac) && ac.length > 0) {
      for (const constraint of ac) {
        if (constraint?.trim()) fpLines.push(`- 附加约束：${constraint.trim()}`)
      }
    } else if (typeof ac === 'string' && ac.trim()) {
      // 容错:LLM 可能返回字符串而非数组,按换行符分割
      for (const constraint of ac.split('\n')) {
        if (constraint.trim()) fpLines.push(`- 附加约束：${constraint.trim()}`)
      }
    }
    if (fpLines.length > 0) {
      parts.push(`【技术性风格指纹】\n${fpLines.join('\n')}`)
    }
  }

  // 结构性子风格（8 字段）
  const structuralSection = buildStructuralStyleSection(style)
  if (structuralSection) {
    parts.push(structuralSection)
  }

  // 作者思想指纹（4 字段）
  const authorSection = buildAuthorFingerprintSection(style)
  if (authorSection) {
    parts.push(authorSection)
  }

  if (parts.length === 0) return '本层级无指令'
  return parts.join('\n\n')
}

/**
 * 构建理念传递指导层
 * 当作者思想指纹至少一个字段非空时，构建【理念传递指导】段落
 * @param style 风格角色
 * @returns 段落文本，若作者思想指纹为空则返回空字符串
 */
export function buildGuidanceLayer(style: StyleRole | undefined): string {
  const af = getAuthorFingerprint(style)
  if (!af) return ''

  // 检查至少一个字段非空（主题词数组需含至少一个非空字符串，与下方实际提取逻辑一致）
  const theme = af['核心母题']
  const stance = af['叙事站立位置']
  const truth = af['对真相的态度']
  const themeHasValidWord = Array.isArray(theme?.['主题词']) &&
    (theme['主题词'] as string[]).some(w => typeof w === 'string' && w.trim() !== '')
  const hasContent =
    (theme && (themeHasValidWord || theme['角色困境']?.trim() || theme['核心冲突']?.trim() || theme['结局模式']?.trim())) ||
    (stance && (stance['距离']?.trim() || stance['情感态度']?.trim() || stance['叙述声音']?.trim())) ||
    (truth && (truth['是否相信绝对真相']?.trim() || truth['真相本质']?.trim() || truth['角色认知模式']?.trim()))
  if (!hasContent) return ''

  // 动态注入核心设定
  const settingParts: string[] = []
  if (theme) {
    const subs: string[] = []
    if (Array.isArray(theme['主题词']) && theme['主题词'].length > 0) {
      const words = theme['主题词'].filter(w => typeof w === 'string' && w.trim() !== '').map(w => w.trim())
      if (words.length > 0) subs.push(`核心母题：${words.join('、')}`)
    }
    if (theme['角色困境']?.trim()) subs.push(`角色困境：${theme['角色困境'].trim()}`)
    if (theme['核心冲突']?.trim()) subs.push(`核心冲突：${theme['核心冲突'].trim()}`)
    if (theme['结局模式']?.trim()) subs.push(`结局模式：${theme['结局模式'].trim()}`)
    if (subs.length > 0) settingParts.push(subs.join('；'))
  }
  if (stance) {
    const subs: string[] = []
    if (stance['距离']?.trim()) subs.push(`叙事距离：${stance['距离'].trim()}`)
    if (stance['情感态度']?.trim()) subs.push(`情感态度：${stance['情感态度'].trim()}`)
    if (stance['叙述声音']?.trim()) subs.push(`叙述声音：${stance['叙述声音'].trim()}`)
    if (subs.length > 0) settingParts.push(subs.join('；'))
  }
  if (truth) {
    const subs: string[] = []
    if (truth['是否相信绝对真相']?.trim()) subs.push(`对绝对真相的态度：${truth['是否相信绝对真相'].trim()}`)
    if (truth['真相本质']?.trim()) subs.push(`真相本质：${truth['真相本质'].trim()}`)
    if (truth['角色认知模式']?.trim()) subs.push(`角色认知模式：${truth['角色认知模式'].trim()}`)
    if (subs.length > 0) settingParts.push(subs.join('；'))
  }

  const settingText = settingParts.length > 0 ? settingParts.join('\n') : '（未提供具体核心设定）'

  return `【理念传递指导】

你正在续写的作品，承载着原作者的核心理念。这个理念是原作的灵魂，是驱动整个故事运转的根本力量。你的续写不是简单地让情节继续发展，而是要在新的场景中深化这个理念，传递原作者试图通过这个故事表达的那种独特的"浪漫"。

核心设定与理念：
${settingText}

你的任务：
1. 识别原作者的理念：从核心设定中理解原作者试图探索的根本问题是什么——是关于文明在宇宙中的位置，还是个人在时代洪流中的选择，还是人性在极端环境下的可能性。
2. 深化这个理念：续写中提出的新情节、新对话、新思考，都应该是对这个理念的进一步推演。不是重复原作者已经写过的结论，而是从新的角度、新的场景去探索这个理念的更多维度。
3. 传递这种"浪漫"：原作者通过故事传达的那种独特的"浪漫"——对某种价值的坚守、对某种命运的坦然、对某种存在的敬畏——必须在续写中延续。续写的高潮和收束，应该让读者感受到与原作相同的那种"浪漫"的力量。

判断标准：
如果读者读完续写后，感觉"这就是原作者会写的那种东西"——不是情节相同，而是精神气质相同——那么这个续写就成功了。`
}
