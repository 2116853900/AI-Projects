// SillyNovel 启动验证脚本
// 用途: 启动 release/SillyNovel/electron.exe,验证应用能正常启动并写入日志
// 用法: node verify-exe.mjs
// 退出码: 0=成功, 1=失败
//
// 验证逻辑:
// 1. 启动 electron.exe,记录 PID
// 2. 等待 15 秒让应用初始化
// 3. 检查 PID 是否仍在运行(tasklist)
// 4. 检查 %APPDATA%\SillyNovel\logs\ 下的日志文件是否有新写入
// 5. 自动终止测试进程(taskkill /T /F 杀进程树)
// 6. 输出 OK/FAIL 结果

import { spawn, execSync, execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// 应用路径
const RELEASE_DIR = path.join(__dirname, 'release')
const APP_DIR = path.join(RELEASE_DIR, 'SillyNovel')
const ELECTRON_EXE = path.join(APP_DIR, 'electron.exe')

// 日志路径(Electron userData/logs)
// Windows: %APPDATA%\SillyNovel\logs\
const APPDATA = process.env.APPDATA
const LOG_DIR = path.join(APPDATA, 'SillyNovel', 'logs')

// 等待时间(毫秒),让应用完成初始化并写入日志
const WAIT_MS = 15000

// 获取日志目录中所有 .log 文件的快照(文件名 -> {size, mtime})
function snapshotLogs() {
  if (!fs.existsSync(LOG_DIR)) {
    return { exists: false, files: new Map() }
  }
  const files = new Map()
  let entries = []
  try {
    entries = fs.readdirSync(LOG_DIR)
  } catch {
    return { exists: true, files }
  }
  for (const name of entries) {
    if (!name.endsWith('.log')) continue
    const filePath = path.join(LOG_DIR, name)
    try {
      const stat = fs.statSync(filePath)
      if (stat.isFile()) {
        files.set(name, { size: stat.size, mtime: stat.mtimeMs })
      }
    } catch {
      // 跳过无法访问的文件
    }
  }
  return { exists: true, files }
}

// 检查指定 PID 的进程是否在运行
function isProcessRunning(pid) {
  try {
    // tasklist 输出 CSV 格式: "electron.exe","1234","Console","1","100,000 K"
    // 若进程不存在,输出: 信息: 没有运行的任务匹配指定标准。
    // 注意:不能使用 shell:true,否则带空格的过滤器 "PID eq 1234" 会被 shell 拆分导致报错
    const output = execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/NH', '/FO', 'CSV'], {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    return output.includes(String(pid))
  } catch {
    return false
  }
}

// 终止进程树(包括所有子进程),Electron 会派生 GPU/renderer 子进程
function killProcessTree(pid) {
  try {
    execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore', shell: true })
    return true
  } catch {
    return false
  }
}

async function main() {
  console.log('========================================')
  console.log('  SillyNovel 启动验证')
  console.log('========================================')

  // 检查 electron.exe 是否存在
  if (!fs.existsSync(ELECTRON_EXE)) {
    console.error(`[FAIL] electron.exe 不存在: ${ELECTRON_EXE}`)
    console.error('[FAIL] 请先运行 npm run repack 生成应用')
    process.exit(1)
  }
  console.log(`[check] electron.exe: ${ELECTRON_EXE}`)
  console.log(`[check] 日志目录: ${LOG_DIR}`)

  // 启动前快照日志
  const beforeSnap = snapshotLogs()
  console.log(`[check] 启动前日志文件数: ${beforeSnap.files.size}`)

  // 启动 electron.exe(detached,不继承 stdio,独立进程组)
  console.log('[start] 启动 electron.exe...')
  let child
  let exitedEarly = false
  let earlyExitCode = null
  try {
    child = spawn(ELECTRON_EXE, [], {
      detached: true,
      stdio: 'ignore',
      cwd: APP_DIR,
    })
    child.unref()
    child.on('error', (err) => {
      console.error(`[start] spawn error: ${err.message}`)
    })
    child.on('exit', (code, signal) => {
      exitedEarly = true
      earlyExitCode = code
      console.log(`[start] 进程提前退出: code=${code}, signal=${signal}`)
    })
  } catch (e) {
    console.error(`[FAIL] 启动异常: ${e.message}`)
    process.exit(1)
  }

  const pid = child.pid
  console.log(`[start] 进程已启动, PID: ${pid}`)

  // 等待应用初始化并写入日志
  console.log(`[wait] 等待 ${WAIT_MS / 1000} 秒...`)
  await new Promise((r) => setTimeout(r, WAIT_MS))

  // 检查进程是否仍在运行
  const processRunning = isProcessRunning(pid)
  console.log(`[check] 进程运行: ${processRunning ? `是 (PID ${pid})` : '否'}`)
  if (exitedEarly) {
    console.log(`[check] 进程在等待期间退出,退出码: ${earlyExitCode}`)
  }

  // 启动后快照日志
  const afterSnap = snapshotLogs()
  console.log(`[check] 启动后日志文件数: ${afterSnap.files.size}`)

  // 比较日志变化(新文件 或 现有文件 size/mtime 增长)
  let logUpdated = false
  let logDetail = '无变化'
  for (const [name, afterInfo] of afterSnap.files) {
    const beforeInfo = beforeSnap.files.get(name)
    if (!beforeInfo) {
      logUpdated = true
      logDetail = `新日志文件: ${name} (${afterInfo.size} bytes)`
      break
    }
    if (afterInfo.size > beforeInfo.size) {
      logUpdated = true
      logDetail = `日志写入: ${name} (+${afterInfo.size - beforeInfo.size} bytes)`
      break
    }
    if (afterInfo.mtime > beforeInfo.mtime) {
      logUpdated = true
      logDetail = `日志 mtime 更新: ${name}`
      break
    }
  }
  console.log(`[check] 日志更新: ${logUpdated ? '是' : '否'} (${logDetail})`)

  // 自动终止测试进程(杀整个进程树)
  if (processRunning) {
    console.log(`[kill] 终止进程树 PID: ${pid}`)
    const killed = killProcessTree(pid)
    console.log(`[kill] ${killed ? '已终止' : '终止失败(可能已退出)'}`)
    // 等待 1 秒确保进程完全退出
    await new Promise((r) => setTimeout(r, 1000))
  }

  // 验证结果:进程在运行 且 日志有新写入
  const success = processRunning && logUpdated
  console.log('\n========================================')
  if (success) {
    console.log('  验证结果: OK')
    console.log('========================================')
    console.log('应用启动成功,日志正常写入')
    process.exit(0)
  } else {
    console.log('  验证结果: FAIL')
    console.log('========================================')
    if (!processRunning) {
      console.log('- electron.exe 进程未运行(应用崩溃或未启动)')
    }
    if (!logUpdated) {
      console.log('- 日志文件无新写入(应用未正常初始化)')
    }
    console.log(`\n日志目录: ${LOG_DIR}`)
    console.log('可手动运行 release/SillyNovel.bat 查看具体错误')
    process.exit(1)
  }
}

main().catch((err) => {
  console.error('验证脚本异常:', err.message)
  process.exit(1)
})
