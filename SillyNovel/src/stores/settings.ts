import { defineStore } from 'pinia'
import { ref } from 'vue'
// O-12: 统一错误报告工具
import { reportError } from '@/utils/errorReport'

// Task 112: settings.get 返回 unknown,调用方需类型断言
// apiConfig 结构与 saveToIPC 中持久化的对象一致
interface ApiConfig {
  apiEndpoint?: string
  apiKey?: string
  modelName?: string
  humanityLevel?: 'off' | 'light' | 'medium' | 'heavy'
  autoSaveInterval?: number
  provider?: 'openai' | 'anthropic'
  modelProvider?: 'cloud' | 'local'
  localEndpoint?: string
  localModelName?: string
}

export const useSettingsStore = defineStore('settings', () => {
  // 状态
  const apiEndpoint = ref('https://api.deepseek.com/v1')
  const apiKey = ref('')
  const modelName = ref('deepseek-v4-flash')
  const humanityLevel = ref<'off' | 'light' | 'medium' | 'heavy'>('light')
  // 自动保存间隔（毫秒），默认 30 秒
  const autoSaveInterval = ref(30000)
  // 文档资源库目录（Task 2）
  const libraryPath = ref('')
  // 日志输出目录（Task 2）
  const logPath = ref('')
  // LLM 服务提供商（Task E1）：'openai' 兼容 OpenAI/DeepSeek，'anthropic' 走原生 Messages API
  const provider = ref<'openai' | 'anthropic'>('openai')

  // S-03: 模型提供者切换 —— 'cloud'(云端模型,走 apiEndpoint/apiKey) | 'local'(本地 Ollama)
  const modelProvider = ref<'cloud' | 'local'>('cloud')
  // S-03: 本地模型端点地址（Ollama 默认 http://localhost:11434）
  const localEndpoint = ref('http://localhost:11434')
  // S-03: 本地模型名称（如 qwen2.5:7b,留空则使用主进程默认）
  const localModelName = ref('')

  // 自定义系统前缀：开启后作为第一条 system 消息注入到所有 LLM 请求
  // 放在 store 中（而非组件 ref）以确保组件卸载/重挂载时状态不丢失，避免视觉跳变
  const customPrefixEnabled = ref(false)
  const customSystemPrefix = ref('')

  // Task 131: loadFromIPC 防重入 —— in-flight Promise 缓存
  // 多个组件 onMounted（SettingsView/App.vue）并发调用 loadFromIPC 时,
  // 复用同一个 Promise 避免重复 IPC 请求和状态覆盖;完成后清空允许下次重新加载
  let loadPromise: Promise<void> | null = null

  // 从主进程加载配置（实际实现）
  async function doLoadFromIPC() {
    try {
      const config = await window.silly.settings.get('apiConfig') as ApiConfig | undefined as ApiConfig | undefined
      if (config) {
        apiEndpoint.value = config.apiEndpoint || apiEndpoint.value
        apiKey.value = config.apiKey || ''
        modelName.value = config.modelName || modelName.value
        // 旧配置迁移:deepseek-chat 迁移为 deepseek-v4-flash(新下拉选项不含旧模型名)
        if (modelName.value === 'deepseek-chat') {
          modelName.value = 'deepseek-v4-flash'
        }
        humanityLevel.value = config.humanityLevel || 'light'
        autoSaveInterval.value = config.autoSaveInterval ?? autoSaveInterval.value
        // Task E1:加载 provider（兼容旧配置，默认 'openai'）
        provider.value = (config.provider === 'anthropic') ? 'anthropic' : 'openai'
        // S-03:加载本地模型配置（兼容旧配置,默认 'cloud'）
        modelProvider.value = (config.modelProvider === 'local') ? 'local' : 'cloud'
        localEndpoint.value = config.localEndpoint || localEndpoint.value
        localModelName.value = config.localModelName || ''
      }
    } catch (e) {
      reportError('SettingsStore', '加载配置', e)
    }
    // 加载文档资源库目录与日志输出目录
    await loadPathSettings()
    // 加载自定义系统前缀配置
    await loadPrefixSettings()
  }

  // Task 131: loadFromIPC 公共入口 —— 防重入包装
  // 并发调用时复用 in-flight Promise;完成后清空允许下次重新加载
  function loadFromIPC(): Promise<void> {
    if (loadPromise) return loadPromise
    loadPromise = doLoadFromIPC().finally(() => {
      loadPromise = null
    })
    return loadPromise
  }

  // 加载自定义系统前缀配置
  async function loadPrefixSettings() {
    try {
      const enabled = await window.silly.settings.get('customPrefixEnabled')
      customPrefixEnabled.value = enabled === true
      const prefix = await window.silly.settings.get('customSystemPrefix')
      customSystemPrefix.value = (typeof prefix === 'string') ? prefix : ''
    } catch (e) {
      reportError('SettingsStore', '加载自定义系统前缀', e, false)
    }
  }

  // 独立保存自定义系统前缀配置（供 watch 自动保存调用，无需点"保存设置"按钮）
  // 确保开关切换后主进程 LLMService 立即可读到最新值
  async function savePrefixSettings() {
    try {
      await window.silly.settings.set('customPrefixEnabled', customPrefixEnabled.value)
      await window.silly.settings.set('customSystemPrefix', customSystemPrefix.value)
    } catch (e) {
      reportError('SettingsStore', '保存自定义系统前缀', e)
    }
  }

  // 加载文档资源库目录与日志输出目录
  async function loadPathSettings() {
    try {
      const savedLibraryPath = await window.silly.settings.get('libraryPath')
      if (savedLibraryPath && typeof savedLibraryPath === 'string') {
        libraryPath.value = savedLibraryPath
      }
    } catch (e) {
      reportError('SettingsStore', '加载文档资源库目录', e, false)
    }
    try {
      const savedLogPath = await window.silly.settings.get('logPath')
      if (savedLogPath && typeof savedLogPath === 'string') {
        logPath.value = savedLogPath
      }
    } catch (e) {
      reportError('SettingsStore', '加载日志输出目录', e, false)
    }
  }

  // 保存配置到主进程
  async function saveToIPC() {
    try {
      // 深拷贝 Vue 响应式对象，避免 IPC 序列化问题
      await window.silly.settings.set('apiConfig', JSON.parse(JSON.stringify({
        apiEndpoint: apiEndpoint.value,
        apiKey: apiKey.value,
        modelName: modelName.value,
        humanityLevel: humanityLevel.value,
        autoSaveInterval: autoSaveInterval.value,
        // Task E1:持久化 provider 选择
        provider: provider.value,
        // S-03:持久化本地模型配置
        modelProvider: modelProvider.value,
        localEndpoint: localEndpoint.value,
        localModelName: localModelName.value,
      })))
      await window.silly.settings.set('libraryPath', libraryPath.value)
      await window.silly.settings.set('logPath', logPath.value)
      await window.silly.settings.set('customPrefixEnabled', customPrefixEnabled.value)
      await window.silly.settings.set('customSystemPrefix', customSystemPrefix.value)
      return true
    } catch (e) {
      reportError('SettingsStore', '保存设置', e)
      return false
    }
  }

  return {
    apiEndpoint, apiKey, modelName, humanityLevel, autoSaveInterval, libraryPath, logPath, provider,
    // S-03:暴露本地模型配置字段
    modelProvider, localEndpoint, localModelName,
    // 自定义系统前缀
    customPrefixEnabled, customSystemPrefix,
    loadFromIPC, loadPathSettings, saveToIPC, savePrefixSettings,
  }
})
