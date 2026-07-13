// 写入 API 配置到 ConfigStore
// 使用 Electron 的 safeStorage 加密 apiKey
// 用法: node write-api-config.mjs

import { app, safeStorage } from 'electron'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// 用户提供的配置
const API_CONFIG = {
  apiEndpoint: 'https://api.deepseek.com',
  apiKey: 'sk-b9baa98b930c430ba5c0886f36892a0a',
  modelName: 'DeepSeek-V4-Flash',
  humanityLevel: 'medium',
  autoSaveInterval: 30000,
  provider: 'openai',
}

async function main() {
  console.log('========================================')
  console.log('  写入 API 配置')
  console.log('========================================')

  // 设置 app name 以确保 userData 路径正确
  app.setName('SillyNovel')

  // 初始化 Electron app
  await app.whenReady()

  // 直接使用已知路径,避免 app.getName() 不一致
  const configPath = 'C:\\Users\\heor\\AppData\\Roaming\\SillyNovel\\config.json'
  console.log(`[config] 路径: ${configPath}`)

  // 读取现有配置
  let config = {}
  if (fs.existsSync(configPath)) {
    config = JSON.parse(fs.readFileSync(configPath, 'utf-8'))
    console.log('[config] 已读取现有配置')
  }

  // 加密 apiKey
  let encryptedKey = ''
  if (safeStorage.isEncryptionAvailable()) {
    const buf = safeStorage.encryptString(API_CONFIG.apiKey)
    encryptedKey = buf.toString('base64')
    console.log(`[config] apiKey 已加密 (base64, ${encryptedKey.length} chars)`)
  } else {
    console.error('[config] safeStorage 不可用,无法加密 apiKey')
    app.quit()
    process.exit(1)
  }

  // 更新 apiConfig
  config.apiConfig = {
    apiEndpoint: API_CONFIG.apiEndpoint,
    apiKey: encryptedKey,
    modelName: API_CONFIG.modelName,
    humanityLevel: API_CONFIG.humanityLevel,
    autoSaveInterval: API_CONFIG.autoSaveInterval,
    provider: API_CONFIG.provider,
  }

  // 写入配置
  fs.writeFileSync(configPath, JSON.stringify(config, null, '\t'), 'utf-8')
  console.log('[config] 配置已写入')

  // 验证:读取并解密
  const verifyConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'))
  if (verifyConfig.apiConfig?.apiKey) {
    const decrypted = safeStorage.decryptString(Buffer.from(verifyConfig.apiConfig.apiKey, 'base64'))
    if (decrypted === API_CONFIG.apiKey) {
      console.log('[verify] apiKey 解密成功,与原文一致')
    } else {
      console.error('[verify] apiKey 解密后与原文不一致!')
      app.quit()
      process.exit(1)
    }
  }

  console.log('\n========================================')
  console.log('  API 配置写入成功!')
  console.log('========================================')
  console.log(`endpoint: ${API_CONFIG.apiEndpoint}`)
  console.log(`model: ${API_CONFIG.modelName}`)
  console.log(`provider: ${API_CONFIG.provider}`)
  console.log(`apiKey: ${API_CONFIG.apiKey.slice(0, 8)}...${API_CONFIG.apiKey.slice(-4)}`)

  app.quit()
}

main().catch(err => {
  console.error('写入失败:', err.message)
  process.exit(1)
})
