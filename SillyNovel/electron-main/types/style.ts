// electron-main/types/style.ts
// 风格类型:风格指纹、结构性子风格、作者指纹、叙事约束、风格卡、风格配置

// 风格指纹(与 style_roles.style_fingerprint_json 字段对应)
export interface StyleFingerprint {
  sentenceRhythm: string
  endingRule: string
  dialogueStyle: string
  blankRule: string
  philosophyExposure: string
  // 深度创作资产提取器: 风格扩展字段(必填,读取时填充默认值)
  narrativeTemperature: number      // 叙事温度(0-10)
  technicalMode: boolean            // 技术模式
  additionalConstraints: string[]   // 附加约束
  emotionalResonance: string        // 情感共鸣(描述文本如何与读者建立情感共鸣,空字符串表示未提取)
}

// 三层风格指纹升级: 结构性子风格(8 字段,中文键)
// 与 style_roles.structural_style_json 字段对应
export interface StructuralStyle {
  '段落模式'?: {
    '平均长度'?: string
    '长短分布'?: string
    '过渡方式'?: string
    '视觉节奏'?: string
  }
  '视角切换频率'?: {
    '切换频率'?: string
    '切换粒度'?: string
    '切换方式'?: string
    '主要视角类型'?: string
  }
  '信息释放密度'?: {
    '密度级别'?: string
    '信息类型分布'?: string
    '释放模式'?: string
    '重复容忍度'?: string
  }
  '悬念钩子位置'?: {
    '安放位置'?: string
    '钩子类型'?: string
    '回收时机'?: string
    '钩子强度'?: number
  }
  '对话叙述比例'?: {
    '对白占比'?: string
    '叙述作用'?: string
    '独白使用'?: string
  }
  '修辞手法偏好'?: {
    '主要修辞'?: string
    '避免修辞'?: string
    '比喻领域'?: string
  }
  '时间处理方式'?: {
    '主要时序'?: string
    '倒叙技巧'?: string
    '时间标记'?: string
    '时长处理'?: string
  }
  '环境描写功能'?: {
    '主要功能'?: string
    '细节密度'?: string
    '感官侧重'?: string
  }
}

// 三层风格指纹升级: 作者思想指纹(4 字段,中文键)
// 与 style_roles.author_fingerprint_json 字段对应
export interface AuthorFingerprint {
  '核心母题'?: {
    '主题词'?: string[]
    '角色困境'?: string
    '核心冲突'?: string
    '结局模式'?: string
  }
  '叙事站立位置'?: {
    '距离'?: string
    '情感态度'?: string
    '叙述声音'?: string
  }
  '留白位置与类型'?: {
    '留白位置'?: string
    '留白深度'?: number
    '留白技巧'?: string
  }
  '对真相的态度'?: {
    '是否相信绝对真相'?: string
    '真相本质'?: string
    '角色认知模式'?: string
  }
}

// 四层风格指纹升级: 叙事约束指纹(5 字段,中文键)
// 与 style_roles.narrative_constraint_json 字段对应
// 描述作家"不写什么、什么时候停"的克制模式
export interface NarrativeConstraint {
  '描写精度边界'?: string
  '情感呈现禁区'?: string
  '信息释放节制'?: string
  '对话沉默规则'?: string
  '高潮收束克制'?: string
}

// 风格配置
export interface StyleConfig {
  length: number
  creativity: number
  temperature: number
  injectWorldbook: boolean
  injectCharacterCard: boolean
  coherence: number
}

// 风格角色(与 style_roles 表对应)
export interface StyleRole {
  id: string
  projectId: string
  name: string
  description: string
  config: StyleConfig
  // D11: 风格示例文本(可选,用于 few-shot 注入)
  sampleText?: string
  // deep-style-engine: 风格指纹(可选,与 style_roles.style_fingerprint_json 字段对应)
  styleFingerprint?: StyleFingerprint
  // 三层风格指纹升级: 结构性子风格 JSON 字符串(可选,与 style_roles.structural_style_json 对应)
  structuralStyleJson?: string
  // 三层风格指纹升级: 作者思想指纹 JSON 字符串(可选,与 style_roles.author_fingerprint_json 对应)
  authorFingerprintJson?: string
  // 四层风格指纹升级: 叙事约束指纹 JSON 字符串(可选,与 style_roles.narrative_constraint_json 对应)
  narrativeConstraintJson?: string
  // 三层风格指纹升级: 结构性子风格对象(可选,前端 IPC 传入时使用;与 structuralStyleJson 并存)
  structuralStyle?: StructuralStyle
  // 三层风格指纹升级: 作者思想指纹对象(可选,前端 IPC 传入时使用;与 authorFingerprintJson 并存)
  authorFingerprint?: AuthorFingerprint
  // 四层风格指纹升级: 叙事约束指纹对象(可选,前端 IPC 传入时使用;与 narrativeConstraintJson 并存)
  narrativeConstraint?: NarrativeConstraint
  createdAt: number
  updatedAt: number
}

// 风格卡(扁平化结构,与 style_roles 表对应;与 StyleRole 区别:config 拆为 sampleText + parameters)
// styleRowToCard 返回此类型,前端 StyleStore 亦使用相同结构
export interface StyleCard {
  id: string
  projectId: string
  name: string
  description: string
  sampleText: string
  parameters: Record<string, any>
  // deep-style-engine: 风格指纹(可选,与 style_roles.style_fingerprint_json 字段对应)
  styleFingerprint?: StyleFingerprint
  // 三层风格指纹升级: 结构性子风格(可选,与 style_roles.structural_style_json 字段对应)
  structuralStyle?: StructuralStyle
  // 三层风格指纹升级: 作者思想指纹(可选,与 style_roles.author_fingerprint_json 字段对应)
  authorFingerprint?: AuthorFingerprint
  // 四层风格指纹升级: 叙事约束指纹(可选,与 style_roles.narrative_constraint_json 字段对应)
  narrativeConstraint?: NarrativeConstraint
  createdAt: number
  updatedAt: number
}

// 风格蒸馏结果:保留四层风格指纹(StyleFingerprint + StructuralStyle + AuthorFingerprint + NarrativeConstraint)
export interface StyleDistillResult {
  styleFingerprint: StyleFingerprint
  structuralStyle?: StructuralStyle
  authorFingerprint?: AuthorFingerprint
  narrativeConstraint?: NarrativeConstraint
}
