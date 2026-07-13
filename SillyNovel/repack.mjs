// SillyNovel 一键重新打包脚本
// 用途:修改代码后重新生成可启动的应用目录,输出到 release/SillyNovel/
// 用法: node repack.mjs
//
// 此脚本分多步执行:
// 1. 构建前端 + 主进程 + 图标
// 2. 准备 win-unpacked 目录:
//    a. 优先复用已有的 win-unpacked(同步最新代码)
//    b. 若不存在,从 Electron cache 解压 Electron 二进制,再同步代码
// 3. 复制 win-unpacked 整个目录到 release/SillyNovel/(dir 模式,不再生成 NSIS portable exe)
// 4. 创建 release/SillyNovel.bat 和 SillyNovel.vbs 启动器,清理旧的 portable exe
// 5. 调用 verify-exe.mjs 验证启动(检查日志写入和进程运行)
//
// 注意:
// - 已禁用 asar(package.json 中 "asar": false),win-unpacked/resources/app 是目录
// - 不再使用 NSIS portable exe(诊断发现 NSIS 包装器无法启动 electron.exe 子进程)
// - package.json 的 build.portable 配置保留作为备选,但 repack 不再使用它

import { execSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as os from 'node:os'
import { execFileSync } from 'node:child_process'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// 主输出目录(electron-builder 的 output)
const RELEASE2_DIR = path.join(__dirname, 'release2')
const WIN_UNPACKED = path.join(RELEASE2_DIR, 'win-unpacked')
const PORTABLE_EXE = path.join(RELEASE2_DIR, 'SillyNovel-Portable-0.1.0.exe')
const APP_DIR = path.join(WIN_UNPACKED, 'resources', 'app')

// 用户期望的最终输出位置:release/SillyNovel/ 目录 + 启动器
const RELEASE_DIR = path.join(__dirname, 'release')
const FINAL_APP_DIR = path.join(RELEASE_DIR, 'SillyNovel')
const FINAL_ELECTRON_EXE = path.join(FINAL_APP_DIR, 'electron.exe')
const BAT_LAUNCHER = path.join(RELEASE_DIR, 'SillyNovel.bat')
const VBS_LAUNCHER = path.join(RELEASE_DIR, 'SillyNovel.vbs')
// 旧的 portable exe(将被清理)
const OLD_PORTABLE_EXE = path.join(RELEASE_DIR, 'SillyNovel-Portable-0.1.0.exe')

function run(cmd, label) {
  console.log(`\n[${label}] 执行: ${cmd}`)
  execSync(cmd, { cwd: __dirname, stdio: 'inherit', shell: true })
  console.log(`[${label}] 完成`)
}

// 递归复制目录,覆盖目标
function syncDir(src, dest) {
  if (!fs.existsSync(src)) {
    console.warn(`[sync] 源目录不存在: ${src}`)
    return
  }
  fs.rmSync(dest, { recursive: true, force: true })
  fs.cpSync(src, dest, { recursive: true })
  console.log(`[sync] ${src} -> ${dest}`)
}

// 同步最新代码到 win-unpacked/resources/app 目录
function syncLatestCode() {
  console.log('\n[sync] 同步最新代码到 win-unpacked/resources/app...')

  if (!fs.existsSync(APP_DIR)) {
    console.error('[sync] app 目录不存在,需要先准备 win-unpacked')
    return false
  }

  // 同步 dist 和 dist-electron
  syncDir(path.join(__dirname, 'dist'), path.join(APP_DIR, 'dist'))
  syncDir(path.join(__dirname, 'dist-electron'), path.join(APP_DIR, 'dist-electron'))

  // 同步 scripts 目录（evaluate_distillation.js 等运行时脚本，deep:evaluate IPC 依赖）
  syncDir(path.join(__dirname, 'scripts'), path.join(APP_DIR, 'scripts'))

  // 复制 package.json
  fs.copyFileSync(path.join(__dirname, 'package.json'), path.join(APP_DIR, 'package.json'))
  console.log('[sync] package.json 已同步')

  // 同步 node_modules(仅生产依赖)
  // 注意: 每次都重新同步,确保 better-sqlite3 等 native 模块为最新 Electron 版本
  const appNodeModules = path.join(APP_DIR, 'node_modules')
  console.log('[sync] 同步生产依赖到 app/node_modules...')
  syncProductionDeps(appNodeModules)

  console.log('[sync] 代码同步完成')
  return true
}

// 同步生产依赖:使用 npm ls --production --parseable 获取完整依赖树,复制到目标 node_modules
function syncProductionDeps(destNodeModules) {
  const srcNodeModules = path.join(__dirname, 'node_modules')
  if (!fs.existsSync(srcNodeModules)) {
    console.error('[sync] 源 node_modules 不存在,无法同步')
    return
  }

  // 使用 npm ls 获取所有生产依赖的路径(扁平化列表)
  let depPaths
  try {
    const output = execSync('npm.cmd ls --production --parseable --depth=Infinity', {
      cwd: __dirname,
      encoding: 'utf-8',
      shell: true,
      stdio: ['pipe', 'pipe', 'pipe'], // 抑制 stderr
    })
    depPaths = output.trim().split('\n').filter(Boolean)
  } catch (err) {
    // npm ls 在某些情况下会返回非零退出码但仍有输出
    if (err.stdout) {
      depPaths = err.stdout.trim().split('\n').filter(Boolean)
    } else {
      console.error('[sync] 获取生产依赖列表失败:', err.message)
      return
    }
  }

  // 清理目标 node_modules
  fs.rmSync(destNodeModules, { recursive: true, force: true })
  fs.mkdirSync(destNodeModules, { recursive: true })

  let copied = 0
  let skipped = 0
  for (const depPath of depPaths) {
    // depPath 是绝对路径,如 c:\...\node_modules\vue
    // 计算相对于源 node_modules 的相对路径
    const relPath = path.relative(srcNodeModules, depPath)
    if (!relPath || relPath.startsWith('..') || path.isAbsolute(relPath)) {
      skipped++
      continue
    }
    const destPath = path.join(destNodeModules, relPath)
    try {
      fs.cpSync(depPath, destPath, { recursive: true, force: true })
      copied++
    } catch (e) {
      // 某些路径可能有权限问题,跳过
      skipped++
    }
  }

  console.log(`[sync] 已复制 ${copied} 个生产依赖包到 app/node_modules (跳过 ${skipped})`)
}

// 从 Electron cache 解压 Electron 二进制到 win-unpacked
// 避免联网下载(electron-builder 默认会尝试从 GitHub 下载)
function extractElectronFromCache() {
  console.log('\n[electron] 从 Electron cache 解压 Electron 二进制...')

  // 查找 Electron cache
  const homeDir = os.homedir()
  const possibleCaches = [
    path.join(homeDir, 'AppData', 'Local', 'electron', 'Cache'),
    path.join(homeDir, '.cache', 'electron'),
  ]

  let cacheDir = null
  for (const dir of possibleCaches) {
    if (fs.existsSync(dir)) {
      cacheDir = dir
      break
    }
  }

  if (!cacheDir) {
    console.error('[electron] 未找到 Electron cache 目录')
    return false
  }

  // 查找 electron-v31.7.7-win32-x64.zip
  const electronVersion = '31.7.7'
  const zipName = `electron-v${electronVersion}-win32-x64.zip`
  const zipPath = path.join(cacheDir, zipName)

  if (!fs.existsSync(zipPath)) {
    console.error(`[electron] cache 中未找到 ${zipName}`)
    return false
  }

  const sizeMB = (fs.statSync(zipPath).size / 1024 / 1024).toFixed(2)
  console.log(`[electron] 找到 cache: ${zipPath} (${sizeMB} MB)`)

  // 清理并创建 win-unpacked 目录
  fs.rmSync(WIN_UNPACKED, { recursive: true, force: true })
  fs.mkdirSync(WIN_UNPACKED, { recursive: true })

  // 解压(PowerShell Expand-Archive)
  console.log('[electron] 解压中...')
  try {
    execFileSync('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Expand-Archive -Path "${zipPath}" -DestinationPath "${WIN_UNPACKED}" -Force`,
    ], { stdio: 'inherit' })
  } catch (e) {
    console.error(`[electron] 解压失败: ${e.message}`)
    return false
  }

  // 验证关键文件
  const electronExe = path.join(WIN_UNPACKED, 'electron.exe')
  if (!fs.existsSync(electronExe)) {
    console.error('[electron] 解压后未找到 electron.exe')
    return false
  }

  console.log('[electron] 解压完成')
  return true
}

async function main() {
  const startTime = Date.now()
  console.log('========================================')
  console.log('  SillyNovel 重新打包工具')
  console.log('========================================')

  // Step 1: 生成图标
  console.log('\n--- Step 1/6: 生成应用图标 ---')
  run('node build-icons.mjs', 'build-icons')

  // Step 2: 构建前端 + 主进程
  console.log('\n--- Step 2/6: 构建应用代码 ---')
  run('node node_modules/vue-tsc/bin/vue-tsc.js -b', 'vue-tsc')
  run('node node_modules/vite/bin/vite.js build', 'vite-build')

  // Step 2.5: 下载 better-sqlite3 的 Electron 31 预编译二进制
  // 原因: 项目根目录的 better-sqlite3 默认编译为 Node.js ABI,Electron 需要 Electron ABI
  // 解决: 使用 prebuild-install 从缓存/GitHub 下载对应 Electron 31 (v125) 的预编译 .node
  console.log('\n--- Step 2.5/6: 下载 better-sqlite3 的 Electron 31 预编译二进制 ---')
  try {
    // 删除旧 build 目录,清除 .forge-meta 标记,强制重新下载
    const bsBuildDir = path.join(__dirname, 'node_modules', 'better-sqlite3', 'build')
    if (fs.existsSync(bsBuildDir)) {
      fs.rmSync(bsBuildDir, { recursive: true, force: true })
      console.log('[prebuild] 已删除旧 build 目录')
    }
    // 注意: prebuild-install 必须在 better-sqlite3 目录下执行,才能找到 prebuilds/ 子目录
    const bsDir = path.join(__dirname, 'node_modules', 'better-sqlite3')
    const prebuildBin = path.join(__dirname, 'node_modules', 'prebuild-install', 'bin.js')
    console.log(`[prebuild-install-electron] 执行: node ${path.relative(__dirname, prebuildBin)} (cwd: ${path.relative(__dirname, bsDir)})`)
    execSync(`node "${prebuildBin}" --runtime electron --target 31.7.7 --arch x64 --platform win32`, {
      cwd: bsDir,
      stdio: 'inherit',
      shell: true,
    })
    console.log('[prebuild-install-electron] 完成')
    // 验证 .node 文件
    const nodeFile = path.join(__dirname, 'node_modules', 'better-sqlite3', 'build', 'Release', 'better_sqlite3.node')
    if (fs.existsSync(nodeFile)) {
      const sizeMB = (fs.statSync(nodeFile).size / 1024 / 1024).toFixed(2)
      console.log(`[prebuild] 验证: better_sqlite3.node (${sizeMB} MB) 已就绪`)
    } else {
      throw new Error('better_sqlite3.node 未生成')
    }
  } catch (e) {
    console.error('[prebuild] 下载 Electron 二进制失败:', e.message)
    console.error('[prebuild] 将尝试使用现有二进制(可能不兼容 Electron 31)')
  }

  // Step 3: 准备 win-unpacked目录
  console.log('\n--- Step 3/6: 准备 win-unpacked ---')

  let winUnpackedReady = false

  // 检查 win-unpacked 是否已有完整的 Electron 二进制
  if (fs.existsSync(WIN_UNPACKED) && fs.existsSync(path.join(WIN_UNPACKED, 'electron.exe'))) {
    console.log('[prepare] win-unpacked 已存在,同步最新代码')
    winUnpackedReady = syncLatestCode()
  }

  // 若 win-unpacked 不可用,从 Electron cache 解压
  if (!winUnpackedReady) {
    console.log('[prepare] win-unpacked 不可用,从 Electron cache 解压')
    if (extractElectronFromCache()) {
      // 创建 app 目录并同步代码
      fs.mkdirSync(APP_DIR, { recursive: true })
      winUnpackedReady = syncLatestCode()
    }
  }

  if (!winUnpackedReady) {
    console.error('\n错误: 无法准备 win-unpacked 目录')
    console.error('请先手动执行一次完整打包: npm run pack')
    process.exit(1)
  }

  // Step 4: 复制 win-unpacked 到 release/SillyNovel/(dir 模式)
  console.log('\n--- Step 4/6: 复制 win-unpacked 到 release/SillyNovel/ ---')

  // 确保 release 目录存在
  if (!fs.existsSync(RELEASE_DIR)) {
    fs.mkdirSync(RELEASE_DIR, { recursive: true })
  }

  // 复制整个 win-unpacked 目录到 release/SillyNovel/
  // 注意:Windows 文件系统可能因杀毒扫描或句柄延迟导致 EPERM
  // 策略:优先用 robocopy(可处理锁定文件,支持覆盖);失败则 retry
  function robocopyDir(src, dest) {
    // robocopy 退出码: 0-7 为成功, 8+ 为失败
    try {
      execFileSync('robocopy', [src, dest, '/E', '/IS', '/IT', '/NP', '/NJH', '/NJS', '/NDL', '/NS', '/NC'], {
        stdio: 'ignore',
        shell: false,
      })
      return true
    } catch (e) {
      // robocopy 退出码 0-7 表示成功
      if (e.status !== undefined && e.status <= 7) {
        return true
      }
      console.warn(`[copy] robocopy 失败: ${e.message}`)
      return false
    }
  }

  let copySuccess = false
  for (let attempt = 1; attempt <= 3; attempt++) {
    console.log(`[copy] 复制 (尝试 ${attempt}/3)...`)
    if (robocopyDir(WIN_UNPACKED, FINAL_APP_DIR)) {
      copySuccess = true
      break
    }
    // 等待 2 秒后重试(用 PowerShell Start-Sleep,兼容 PowerShell 环境)
    console.log('[copy] 等待 2 秒后重试...')
    try {
      execFileSync('powershell.exe', ['-NoProfile', '-Command', 'Start-Sleep -Seconds 2'], { stdio: 'ignore' })
    } catch {}
  }

  if (!copySuccess) {
    console.error(`[copy] 复制 win-unpacked 失败,请关闭正在运行的 SillyNovel 后重试`)
    process.exit(1)
  }

  // 验证 electron.exe 已复制
  if (!fs.existsSync(FINAL_ELECTRON_EXE)) {
    console.error(`\n错误: 复制后未找到 ${FINAL_ELECTRON_EXE}`)
    process.exit(1)
  }
  const electronSizeMB = (fs.statSync(FINAL_ELECTRON_EXE).size / 1024 / 1024).toFixed(2)
  console.log(`[copy] 验证: electron.exe 已就绪 (${electronSizeMB} MB)`)

  // Step 5: 创建启动器 + 清理旧 portable exe
  console.log('\n--- Step 5/6: 创建启动器 + 清理旧 portable exe ---')

  // 创建 SillyNovel.bat 启动器
  const batContent = [
    '@echo off',
    'cd /d "%~dp0SillyNovel"',
    'start "" electron.exe',
    '',
  ].join('\r\n')
  fs.writeFileSync(BAT_LAUNCHER, batContent, 'utf-8')
  console.log(`[launcher] 已创建: ${BAT_LAUNCHER}`)

  // 创建 SillyNovel.vbs 启动器(隐藏命令行窗口,体验更好)
  const vbsContent = [
    `' SillyNovel 启动器 - 隐藏命令行窗口启动`,
    `CreateObject("Wscript.Shell").Run "SillyNovel\\electron.exe", 0, False`,
    '',
  ].join('\r\n')
  fs.writeFileSync(VBS_LAUNCHER, vbsContent, 'utf-8')
  console.log(`[launcher] 已创建: ${VBS_LAUNCHER}`)

  // 创建真正的 SillyNovel.exe 启动器(C# 编译,双击直接启动,无需命令行窗口)
  const CSC_PATH = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe'
  const LAUNCHER_CS = path.join(__dirname, 'launcher.cs')
  const EXE_LAUNCHER = path.join(RELEASE_DIR, 'SillyNovel.exe')
  if (fs.existsSync(CSC_PATH) && fs.existsSync(LAUNCHER_CS)) {
    try {
      console.log('[launcher] 编译 C# 启动器...')
      execFileSync(CSC_PATH, [
        `/out:${EXE_LAUNCHER}`,
        '/target:winexe',
        '/reference:System.Windows.Forms.dll',
        LAUNCHER_CS,
      ], { stdio: 'inherit' })
      console.log(`[launcher] 已创建: ${EXE_LAUNCHER}`)
    } catch (e) {
      console.warn(`[launcher] C# 编译失败: ${e.message},使用 .bat/.vbs 启动器作为后备`)
    }
  } else {
    console.warn('[launcher] csc.exe 或 launcher.cs 不存在,跳过 C# 启动器编译')
  }

  // 清理旧的 portable exe(若存在)
  if (fs.existsSync(OLD_PORTABLE_EXE)) {
    try {
      fs.unlinkSync(OLD_PORTABLE_EXE)
      console.log(`[cleanup] 已删除旧的 portable exe: ${OLD_PORTABLE_EXE}`)
    } catch (e) {
      console.warn(`[cleanup] 删除旧 portable exe 失败: ${e.message}`)
      console.warn('[cleanup] 可手动删除该文件')
    }
  }

  // 输出打包结果
  const packDuration = ((Date.now() - startTime) / 1000).toFixed(1)
  console.log('\n========================================')
  console.log('  打包完成!')
  console.log('========================================')
  console.log(`\n输出目录: ${FINAL_APP_DIR}`)
  console.log(`启动器: ${BAT_LAUNCHER}`)
  console.log(`       ${VBS_LAUNCHER}`)
  console.log(`打包耗时: ${packDuration}s`)
  console.log('\n即将进行启动验证...')

  // Step 6: 启动验证
  console.log('\n--- Step 6/6: 启动验证 ---')
  const verifyScript = path.join(__dirname, 'verify-exe.mjs')
  try {
    execSync(`node "${verifyScript}"`, {
      cwd: __dirname,
      stdio: 'inherit',
      shell: true,
    })
    console.log('[verify] 启动验证成功!')
  } catch (e) {
    console.error('\n========================================')
    console.error('  启动验证失败!')
    console.error('========================================')
    console.error(`[verify] 退出码: ${e.status || 'N/A'}`)
    console.error('[verify] 已生成的文件保留,请手动检查:')
    console.error(`  - ${FINAL_APP_DIR}`)
    console.error(`  - ${BAT_LAUNCHER}`)
    console.error(`  - ${VBS_LAUNCHER}`)
    console.error('[verify] 可手动运行 release/SillyNovel.bat 测试启动')
    // 验证失败不删除已生成文件,让用户手动检查
    process.exit(1)
  }

  // 最终结果
  const duration = ((Date.now() - startTime) / 1000).toFixed(1)
  console.log('\n========================================')
  console.log('  全部完成(打包 + 验证通过)!')
  console.log('========================================')
  console.log(`\n双击 ${path.basename(BAT_LAUNCHER)} 即可启动应用`)
  console.log(`总耗时: ${duration}s`)
}

main().catch(err => {
  console.error('\n打包失败:', err.message)
  process.exit(1)
})
