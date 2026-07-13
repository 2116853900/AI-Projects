// check-cdp.mjs — 检查 CDP 端点并列出所有 page targets
const CDP_URL = 'http://127.0.0.1:9222'

try {
  const resp = await fetch(`${CDP_URL}/json`)
  const pages = await resp.json()
  console.log(`找到 ${pages.length} 个 targets:`)
  for (const p of pages) {
    console.log(`  - id=${p.id}, type=${p.type}, url=${p.url?.substring(0, 80)}, title=${p.title?.substring(0, 60)}`)
  }
  if (pages.length === 0) {
    console.log('  (无 target,应用可能未完全启动)')
  }
} catch (e) {
  console.error('CDP 连接失败:', e.message)
  process.exit(1)
}
