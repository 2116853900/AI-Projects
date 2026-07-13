// 强制从源码重新编译 better-sqlite3 为 Electron 版本
import { rebuild } from '@electron/rebuild'
import * as path from 'node:path'
import * as fs from 'node:fs'

const projectRoot = 'c:\\Users\\heor\\Documents\\AI\\SillyNovel'
const bsBuildDir = path.join(projectRoot, 'node_modules', 'better-sqlite3', 'build')

// 删除整个 build 目录,强制从头编译
console.log('删除 build 目录...')
fs.rmSync(bsBuildDir, { recursive: true, force: true })
console.log('build 目录已删除')

console.log('开始从源码编译 better-sqlite3 为 Electron 31...')

try {
  await rebuild({
    buildPath: projectRoot,
    electronVersion: '31.7.7',
    arch: 'x64',
    onlyModules: ['better-sqlite3'],
    force: true,
    buildFromSource: true,
    types: ['prod'],
  })
  console.log('重新编译成功!')
} catch (err) {
  console.error('重新编译失败:', err.message)
  if (err.stack) console.error(err.stack)
  process.exit(1)
}

// 验证
const nodeFile = path.join(projectRoot, 'node_modules', 'better-sqlite3', 'build', 'Release', 'better_sqlite3.node')
if (fs.existsSync(nodeFile)) {
  const stat = fs.statSync(nodeFile)
  console.log(`\nbetter_sqlite3.node: ${stat.size} bytes, modified ${stat.mtime}`)
} else {
  console.log('\nWARNING: better_sqlite3.node not found after rebuild!')
}
