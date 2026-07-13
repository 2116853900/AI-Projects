// electron-main/types/api.ts
// API 配置、人性化默认值、应用配置、日志、迁移记录

export interface ApiConfig {
  endpoint: string          // 默认: 'https://api.deepseek.com/v1'
  model: string             // 默认: 'deepseek-v4-flash'
  apiKey: string            // 加密存储
  maxConcurrency: number    // 默认: 3
  timeout: number           // 默认: 30000
  // LLM 服务提供商(Task E1):'openai' 兼容 OpenAI/DeepSeek 风格,'anthropic' 走原生 Messages API
  provider?: 'openai' | 'anthropic'
  // 用户设置的温度基准值(来自 StyleConfig.temperature,0-1)
  // §9.2 L2 扰动:temperature 基准值 = 用户设置值,而非固定值
  temperature?: number
  // Task 10 (DYN-0027): presence_penalty 偏移量(来自 StyleConfig.coherence 映射)
  // 由 ai.ts 根据 coherence 值计算后注入,LLMService.applyL2Perturbation 读取并叠加到最终 presence_penalty
  presencePenaltyOffset?: number
  // 最大生成 token 数(可选,蒸馏场景设置 maxTokens=8192 等)
  // 当存在时会被加入 OpenAI 兼容请求 body 的 max_tokens 字段
  maxTokens?: number
  // S-03: 模型提供者切换 —— 'cloud'(云端模型) | 'local'(本地 Ollama,兼容 OpenAI 格式但无需鉴权)
  modelProvider?: 'cloud' | 'local'
  // S-03: 本地模型端点地址(如 http://localhost:11434),仅当 modelProvider === 'local' 时使用
  localEndpoint?: string
  // S-03: 本地模型名称(如 qwen2.5:7b),仅当 modelProvider === 'local' 时使用
  localModelName?: string
  // 人性化级别与自动保存间隔(前端字段名兼容)
  humanityLevel?: string
  autoSaveInterval?: number
}

export interface HumanizationDefaults {
  aiLevel: 'off' | 'light' | 'medium' | 'heavy'
  l2Intensity: number
}

export interface AppConfig {
  apiConfig: ApiConfig
  humanizationDefaults: HumanizationDefaults
  autoSaveInterval: number
  lastOpenedProjectId: string | null
  libraryPath: string
  logPath: string
  customSystemPrefix: string
  customPrefixEnabled: boolean
}

export interface LogEntry {
  timestamp: string
  level: 'INFO' | 'WARN' | 'ERROR' | 'DEBUG'
  module: string
  message: string
  stack?: string
}

export interface MigrationRecord {
  id: string
  executed_at: number
}
