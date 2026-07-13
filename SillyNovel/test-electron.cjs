// Playwright Electron 连接测试
const { _electron: electron } = require('playwright-core')

;(async () => {
  try {
    console.log('启动 Electron 应用...')
    const app = await electron.launch({
      executablePath: 'C:\\Users\\heor\\Documents\\AI\\SillyNovel\\release\\SillyNovel\\electron.exe',
      args: ['--remote-debugging-port=9222'],
      timeout: 30000,
    })
    console.log('应用已启动, PID:', app.process().pid)

    // 等待第一个窗口
    const window = await app.firstWindow()
    console.log('窗口已就绪')

    await window.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {})
    await window.waitForTimeout(3000)

    const title = await window.title()
    console.log('窗口标题:', title)

    const url = await window.url()
    console.log('窗口 URL:', url)

    // 检查 window.silly API
    const hasSilly = await window.evaluate(() => !!window.silly)
    console.log('window.silly 存在:', hasSilly)

    if (hasSilly) {
      const apiKeys = await window.evaluate(() => Object.keys(window.silly))
      console.log('window.silly API keys:', JSON.stringify(apiKeys))
    }

    // 截图
    await window.screenshot({ path: 'test-screenshot-1.png' })
    console.log('截图已保存: test-screenshot-1.png')

    // 关闭应用
    await app.close()
    console.log('测试完成')
  } catch (e) {
    console.error('错误:', e.message)
    console.error(e.stack)
    process.exit(1)
  }
})()
