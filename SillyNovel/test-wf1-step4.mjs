// 工作流一 步骤4: 验证角色卡显示（步骤3的"导入选中"已执行批量保存）
(async () => {
  const result = { step: 4, name: '批量保存角色卡', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const characterStore = pinia._s.get('character')

    // 确保在角色工坊页面
    if (!location.hash.includes('characters')) {
      const charsBtn = document.querySelector('[title="角色工坊"]')
      if (charsBtn) charsBtn.click()
      await new Promise(r => setTimeout(r, 1500))
    }

    // 验证角色库中有 2 个角色
    await characterStore.loadCharacters()
    const chars = characterStore.characters || []
    const names = chars.map(c => c.name)

    // 检查 UI 上是否显示角色卡
    const cards = document.querySelectorAll('.character-card')
    const cardNames = Array.from(cards).map(card => {
      const nameEl = card.querySelector('.card-name, [class*="name"]')
      return nameEl?.textContent?.trim() || ''
    })

    result.stages.charCount = chars.length
    result.stages.names = names
    result.stages.uiCardCount = cards.length
    result.stages.uiCardNames = cardNames
    result.passed = chars.length >= 2 && cards.length >= 2
    result.details = `角色库 ${chars.length} 个角色: ${names.join(', ')}。UI 显示 ${cards.length} 张卡片`
  } catch (e) {
    result.details = '异常: ' + e.message
  }
  return JSON.stringify(result)
})()
