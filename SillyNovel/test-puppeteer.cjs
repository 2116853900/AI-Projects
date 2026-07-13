// puppeteer-core 连接 Electron CDP 测试
const puppeteer = require('puppeteer-core')

;(async () => {
  try {
    console.log('连接到 CDP...')
    const browser = await puppeteer.connect({
      browserURL: 'http://127.0.0.1:9222',
      timeout: 15000,
    })
    console.log('已连接')

    const pages = await browser.pages()
    console.log('pages 数量:', pages.length)

    // 找到 SillyNovel 主页面（非 devtools）
    let page = null
    for (const p of pages) {
      const url = p.url()
      console.log('page url:', url)
      if (url.includes('index.html') || url.includes('file://')) {
        page = p
        break
      }
    }

    if (!page && pages.length > 0) {
      page = pages[0]
    }

    if (!page) {
      console.log('没有找到页面')
      await browser.disconnect()
      process.exit(1)
    }

    console.log('使用 page url:', page.url())

    // 等待页面加载
    await page.waitForFunction(() => !!window.silly, { timeout: 10000 }).catch(() => {})
    await new Promise((r) => setTimeout(r, 2000))

    const hasSilly = await page.evaluate(() => !!window.silly)
    console.log('window.silly 存在:', hasSilly)

    if (hasSilly) {
      const apiKeys = await page.evaluate(() => Object.keys(window.silly))
      console.log('window.silly API keys:', JSON.stringify(apiKeys))
    }

    const title = await page.title()
    console.log('page title:', title)

    await page.screenshot({ path: 'test-screenshot-1.png' })
    console.log('截图已保存: test-screenshot-1.png')

    // 不关闭 browser，只断开连接，保持应用运行
    browser.disconnect()
    console.log('测试完成')
  } catch (e) {
    console.error('错误:', e.message)
    console.error(e.stack)
    process.exit(1)
  }
})()
