// 图标转换脚本:将 UI/app-icon-*.jpg 转换为 build-resources/icon.ico
// Windows 应用图标需要 .ico 格式,包含多尺寸(16/32/48/64/128/256)
// 用法: node build-icons.mjs

import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const SRC_ICON = path.join(__dirname, 'UI', 'app-icon-1024.jpg')
const OUT_DIR = path.join(__dirname, 'build-resources')
const OUT_ICO = path.join(OUT_DIR, 'icon.ico')
const OUT_PNG = path.join(OUT_DIR, 'icon.png')

// Windows 图标所需的多尺寸
const SIZES = [16, 32, 48, 64, 128, 256]

async function main() {
  console.log('[build-icons] 开始转换图标...')
  console.log(`[build-icons] 源文件: ${SRC_ICON}`)

  if (!fs.existsSync(SRC_ICON)) {
    throw new Error(`源图标文件不存在: ${SRC_ICON}`)
  }

  // 创建输出目录
  fs.mkdirSync(OUT_DIR, { recursive: true })

  // 1. 生成 256x256 PNG(electron-builder 也需要)
  console.log('[build-icons] 生成 256x256 PNG...')
  await sharp(SRC_ICON)
    .resize(256, 256, { fit: 'cover' })
    .png()
    .toFile(OUT_PNG)
  console.log(`[build-icons] PNG 已生成: ${OUT_PNG}`)

  // 2. 生成多尺寸 PNG buffer
  console.log('[build-icons] 生成多尺寸 PNG buffers...')
  const pngBuffers = await Promise.all(
    SIZES.map(size =>
      sharp(SRC_ICON)
        .resize(size, size, { fit: 'cover' })
        .png()
        .toBuffer()
    )
  )

  // 3. 转换为 ICO
  console.log('[build-icons] 转换为 ICO 格式...')
  const { default: toIco } = await import('to-ico')
  const icoBuffer = await toIco(pngBuffers)
  fs.writeFileSync(OUT_ICO, icoBuffer)
  console.log(`[build-icons] ICO 已生成: ${OUT_ICO} (${icoBuffer.length} bytes)`)

  // 4. 同时将 PNG 复制到 dist/assets/ 和 public/assets/ 供 BrowserWindow.icon 使用
  const targetDirs = [
    path.join(__dirname, 'dist', 'assets'),
    path.join(__dirname, 'public', 'assets'),
  ]
  for (const dir of targetDirs) {
    if (fs.existsSync(dir)) {
      const iconPath = path.join(dir, 'app-icon-256.png')
      await sharp(SRC_ICON)
        .resize(256, 256, { fit: 'cover' })
        .png()
        .toFile(iconPath)
      console.log(`[build-icons] 已复制 PNG 到: ${iconPath}`)
    }
  }

  console.log('[build-icons] 图标转换完成!')
}

main().catch(err => {
  console.error('[build-icons] 错误:', err.message)
  process.exit(1)
})
