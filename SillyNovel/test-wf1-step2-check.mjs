// 工作流一 步骤2: 检查设置页面 UI 结构
(async () => {
  // 点击设置按钮
  const settingsBtn = document.querySelector('[title="设置"]')
  if (!settingsBtn) return JSON.stringify({ error: '找不到设置按钮' })
  settingsBtn.click()
  await new Promise(r => setTimeout(r, 1500))

  // 检查设置页面的 UI 元素
  const inputs = Array.from(document.querySelectorAll('input, textarea')).map(i => ({
    type: i.type,
    placeholder: i.placeholder,
    value: i.value?.slice(0, 50),
    name: i.name,
    class: i.className.slice(0, 60),
    id: i.id,
  }))

  const buttons = Array.from(document.querySelectorAll('button')).map(b => ({
    text: b.textContent?.trim()?.slice(0, 30),
    title: b.title,
    class: b.className.slice(0, 50),
  }))

  const labels = Array.from(document.querySelectorAll('label')).map(l => ({
    text: l.textContent?.trim()?.slice(0, 50),
  }))

  // 检查是否有 NaiveUI 的 form 组件
  const formItems = document.querySelectorAll('.n-form-item, [class*="form-item"]')
  const formItemLabels = Array.from(formItems).map(fi => {
    const label = fi.querySelector('.n-form-item-label, label')
    const input = fi.querySelector('input, textarea')
    return {
      label: label?.textContent?.trim()?.slice(0, 50),
      inputType: input?.type,
      inputValue: input?.value?.slice(0, 50),
      inputPlaceholder: input?.placeholder,
    }
  })

  return JSON.stringify({
    hash: location.hash,
    inputs,
    buttons: buttons.slice(0, 20),
    labels,
    formItemLabels,
  }, null, 2)
})()
