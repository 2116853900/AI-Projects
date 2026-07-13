// 工作流一 步骤3: 检查角色工坊 UI 结构
(async () => {
  // 导航到角色工坊
  const charsBtn = document.querySelector('[title="角色工坊"]')
  if (charsBtn) {
    charsBtn.click()
    await new Promise(r => setTimeout(r, 1500))
  }

  const buttons = Array.from(document.querySelectorAll('button')).map(b => ({
    text: b.textContent?.trim()?.slice(0, 40),
    title: b.title,
    class: b.className.slice(0, 60),
  })).filter(b => b.text || b.title)

  const inputs = Array.from(document.querySelectorAll('input, textarea')).map(i => ({
    type: i.type,
    placeholder: i.placeholder,
    value: i.value?.slice(0, 50),
    class: i.className.slice(0, 60),
  }))

  // 检查是否有蒸馏相关元素
  const distillElements = Array.from(document.querySelectorAll('[class*="distill"], [class*="Distill"]')).map(e => ({
    tag: e.tagName,
    class: e.className.slice(0, 80),
    text: e.textContent?.trim()?.slice(0, 60),
  }))

  return JSON.stringify({
    hash: location.hash,
    buttons,
    inputs,
    distillElements,
  }, null, 2)
})()
