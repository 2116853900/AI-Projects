import Store from 'electron-store'
import { safeStorage } from 'electron'
import * as fs from 'fs'
import { logger } from './Logger'
import type { ApiConfig, AppConfig } from '../types'
// Re-export ApiConfig 保持 main.ts 等外部导入路径不变
export type { ApiConfig }

const DEFAULT_CONFIG: AppConfig = {
  apiConfig: {
    endpoint: 'https://api.deepseek.com/v1',
    model: 'deepseek-v4-flash',
    apiKey: '',
    maxConcurrency: 3,
    timeout: 30000,
    provider: 'openai',
  },
  humanizationDefaults: {
    aiLevel: 'light',
    l2Intensity: 0.3,
  },
  autoSaveInterval: 30000,
  lastOpenedProjectId: null,
  libraryPath: '',
  logPath: '',
  customSystemPrefix: '',
  customPrefixEnabled: false,
}

class ConfigStore {
  private store: Store

  constructor() {
    this.store = new Store({ name: 'config' })
    this.initDefaults()
    logger.info('config', 'ConfigStore initialized')
  }

  private initDefaults(): void {
    if (!this.store.has('apiConfig')) {
      this.store.set('apiConfig', DEFAULT_CONFIG.apiConfig)
    }
    if (!this.store.has('humanizationDefaults')) {
      this.store.set('humanizationDefaults', DEFAULT_CONFIG.humanizationDefaults)
    }
    if (!this.store.has('autoSaveInterval')) {
      this.store.set('autoSaveInterval', DEFAULT_CONFIG.autoSaveInterval)
    }
    if (!this.store.has('lastOpenedProjectId')) {
      this.store.set('lastOpenedProjectId', null)
    }
    if (!this.store.has('libraryPath')) {
      this.store.set('libraryPath', DEFAULT_CONFIG.libraryPath)
    }
    if (!this.store.has('logPath')) {
      this.store.set('logPath', DEFAULT_CONFIG.logPath)
    }
    if (!this.store.has('customSystemPrefix')) {
      this.store.set('customSystemPrefix', DEFAULT_CONFIG.customSystemPrefix)
    }
    if (!this.store.has('customPrefixEnabled')) {
      this.store.set('customPrefixEnabled', DEFAULT_CONFIG.customPrefixEnabled)
    }
  }

  get<T>(key: string, defaultValue: T): T {
    try {
      const value = this.store.get(key, defaultValue) as T
      // 读取整个 apiConfig 时,字段名兼容处理 + 解密 apiKey
      // 同时返回 endpoint/model 和 apiEndpoint/modelName
      // 解决 LLMService(用 endpoint/model)与前端(用 apiEndpoint/modelName)字段名不一致问题
      type ApiConfigCompat = ApiConfig & { apiEndpoint?: string; modelName?: string }
      if (
        key === 'apiConfig' &&
        value &&
        typeof (value as unknown as ApiConfigCompat).apiKey === 'string' &&
        (value as unknown as ApiConfigCompat).apiKey
      ) {
        const v = value as unknown as ApiConfigCompat
        const endpoint = v.endpoint || v.apiEndpoint
        const model = v.model || v.modelName
        let apiKey = v.apiKey
        if (safeStorage.isEncryptionAvailable()) {
          try {
            apiKey = safeStorage.decryptString(Buffer.from(v.apiKey, 'base64'))
          } catch {
            // 解密失败,可能是明文(旧数据),保留原值
          }
        }
        return {
          ...v,
          endpoint,
          model,
          apiEndpoint: v.apiEndpoint || v.endpoint,
          modelName: v.modelName || v.model,
          apiKey,
        } as T
      }
      return value
    } catch (err) {
      logger.error('config', `读取 ${key} 失败: ${(err as Error).message}`, (err as Error).stack)
      return defaultValue
    }
  }

  set(key: string, value: any): void {
    try {
      if (key === 'apiConfig.apiKey' && typeof value === 'string') {
        this.setApiKey(value)
        return
      }
      // 设置整个 apiConfig 对象时,字段名兼容处理 + 加密 apiKey(与 setApiKey 行为一致)
      if (key === 'apiConfig' && value && typeof value.apiKey === 'string') {
        // 字段名兼容:同时存储 endpoint/model 和 apiEndpoint/modelName
        const newValue = {
          ...value,
          endpoint: value.endpoint || value.apiEndpoint,
          model: value.model || value.modelName,
          apiEndpoint: value.apiEndpoint || value.endpoint,
          modelName: value.modelName || value.model,
        }
        // 加密 apiKey(与 setApiKey 行为一致,失败时降级为明文)
        if (safeStorage.isEncryptionAvailable()) {
          try {
            const encrypted = safeStorage.encryptString(value.apiKey)
            newValue.apiKey = encrypted.toString('base64')
          } catch (e) {
            logger.warn('config', `apiKey 加密失败,以明文存储: ${(e as Error).message}`)
          }
        } else {
          logger.warn('config', 'safeStorage 不可用,API Key 以明文存储')
        }
        this.store.set(key, newValue)
        this.save()
        logger.debug('config', `配置已更新: ${key}`)
        return
      }
      this.store.set(key, value)
      this.save()
      logger.debug('config', `配置已更新: ${key}`)
    } catch (err) {
      logger.error('config', `写入 ${key} 失败: ${(err as Error).message}`, (err as Error).stack)
      throw err
    }
  }

  getApiKey(): string | null {
    const raw = this.store.get('apiConfig.apiKey', '') as string
    if (!raw) return null
    if (!safeStorage.isEncryptionAvailable()) {
      // 无法解密,返回原值(可能是明文)
      return raw
    }
    try {
      const buffer = Buffer.from(raw, 'base64')
      return safeStorage.decryptString(buffer)
    } catch {
      // 解密失败,raw 可能是明文(旧数据),返回原值
      return raw
    }
  }

  /**
   * 原子写入完整配置到磁盘(Task 48)
   *
   * 使用"写入临时文件 + rename"模式实现原子替换,避免并发写入导致文件损坏。
   * 先将完整配置 JSON 写入 config.json.tmp,再 rename 为 config.json。
   * fs.renameSync 在同一文件系统内为原子操作,保证读端要么看到旧文件要么看到新文件,
   * 不会看到部分写入的中间状态。
   */
  save(): void {
    try {
      const configPath = this.store.path
      const tmpPath = `${configPath}.tmp`
      const data = JSON.stringify(this.store.store, null, 2)
      fs.writeFileSync(tmpPath, data, 'utf8')
      fs.renameSync(tmpPath, configPath)
      logger.debug('config', '配置已原子写入磁盘')
    } catch (err) {
      logger.error('config', `原子写入配置失败: ${(err as Error).message}`, (err as Error).stack)
      throw err
    }
  }

  setApiKey(apiKey: string): void {
    if (safeStorage.isEncryptionAvailable()) {
      const encrypted = safeStorage.encryptString(apiKey)
      this.store.set('apiConfig.apiKey', encrypted.toString('base64'))
      this.save()
      logger.info('config', 'API Key 已更新（加密存储）')
    } else {
      this.store.set('apiConfig.apiKey', apiKey)
      this.save()
      logger.warn('config', 'safeStorage 不可用，API Key 以明文存储')
    }
  }

  /**
   * 一次性迁移:检测明文 apiKey 并转为加密存储。
   * 仅在 app.whenReady 阶段调用。
   * - 解密成功:raw 已是加密格式,无需迁移
   * - 解密失败:raw 可能是明文,调用 setApiKey 重新加密存储
   */
  migrateOldEncryption(): void {
    const raw = this.store.get('apiConfig.apiKey', '') as string
    if (!raw) return
    if (!safeStorage.isEncryptionAvailable()) {
      logger.warn('config', '迁移: safeStorage 不可用,保留原值')
      return
    }
    try {
      const buffer = Buffer.from(raw, 'base64')
      safeStorage.decryptString(buffer)
      // 解密成功:raw 已是加密格式,无需迁移
      logger.debug('config', '迁移: apiKey 已是加密格式,无需处理')
    } catch {
      // 解密失败:raw 可能是明文,重新加密存储
      try {
        this.setApiKey(raw)
        logger.info('config', '迁移: 明文 apiKey 已转为加密存储')
      } catch (err) {
        logger.warn('config', `迁移: 重新加密失败,保留原值: ${(err as Error).message}`)
      }
    }
  }
}

let _configStore: ConfigStore | null = null

export function initConfigStore(): ConfigStore {
  _configStore = new ConfigStore()
  return _configStore
}

export function getConfigStore(): ConfigStore {
  if (!_configStore) {
    throw new Error('配置服务未初始化，请重启应用')
  }
  return _configStore
}

/**
 * 一次性迁移函数:将旧版 safeStorage 加密的 apiKey 转为明文存储。
 * 供 main.ts 的 app.whenReady 阶段调用,需在 initConfigStore() 之后执行。
 * 迁移完成后运行时不再使用 safeStorage。
 */
export function migrateApiKeyEncryption(): void {
  const store = getConfigStore()
  store.migrateOldEncryption()
}
