// 工作流一 步骤3a: 设置剪贴板 + 点击蒸馏按钮（不等待完成）
(async () => {
  const distillText = `林晚将镊子放下，摘下口罩。她看着解剖台上的无名女尸，眉头微蹙。"死因不是窒息。"她忽然开口，声音冷静得像在播报天气预报。"颈部勒痕是死后造成的。凶手在掩饰什么。"助手小陈递过报告："林医生，家属认领了，说死者生前有抑郁症。"林晚冷笑一声："抑郁症不会让人在死后再被绳子勒一次。"`

  // 设置剪贴板
  await navigator.clipboard.writeText(distillText)

  // 确保在角色工坊
  if (!location.hash.includes('characters')) {
    const charsBtn = document.querySelector('[title="角色工坊"]')
    if (charsBtn) charsBtn.click()
    await new Promise(r => setTimeout(r, 1500))
  }

  // 点击"一键蒸馏"按钮
  const distillBtn = Array.from(document.querySelectorAll('button'))
    .find(b => b.textContent?.includes('一键蒸馏'))
  if (!distillBtn) return JSON.stringify({ error: '找不到蒸馏按钮' })

  distillBtn.click()

  // 等待 2 秒让 loading 出现
  await new Promise(r => setTimeout(r, 2000))

  // 检查是否有错误消息立即出现（如剪贴板读取失败）
  const errorMsg = Array.from(document.querySelectorAll('.n-message'))
    .find(el => el.textContent?.includes('失败') || el.textContent?.includes('错误') || el.textContent?.includes('无法'))

  return JSON.stringify({
    clicked: true,
    hash: location.hash,
    hasLoadingMsg: !!Array.from(document.querySelectorAll('.n-message'))
      .find(el => el.textContent?.includes('蒸馏中') || el.textContent?.includes('正在')),
    errorMsg: errorMsg?.textContent || null,
  })
})()
