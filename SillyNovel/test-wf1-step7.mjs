// 工作流一 步骤7: 风格实验室选择预置风格并激活
(async () => {
  const result = { step: 7, name: '风格实验室激活风格', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const styleStore = pinia._s.get('style')

    // 进入风格实验室
    const styleBtn = document.querySelector('[title="风格实验室"]')
    if (styleBtn) {
      styleBtn.click()
      await new Promise(r => setTimeout(r, 1500))
    }

    // 加载风格列表
    await styleStore.loadStyleCards()
    const cards = styleStore.styleCards || []
    result.stages.totalCards = cards.length
    result.stages.cardNames = cards.map(c => ({ id: c.id?.slice(0, 12), name: c.name }))

    // 查找"冷峻悬疑"或"科幻冷峻"或包含"悬疑"/"冷峻"的风格
    const target = cards.find(c => c.name?.includes('冷峻悬疑'))
                 || cards.find(c => c.name?.includes('科幻冷峻'))
                 || cards.find(c => c.name?.includes('悬疑') || c.name?.includes('冷峻'))
                 || cards[0]  // 回退到第一个

    if (!target) {
      result.details = '风格列表为空'
      return JSON.stringify(result)
    }

    result.stages.targetStyle = target.name

    // 激活风格:设置 currentStyleId,触发 watch -> style.apply IPC
    styleStore.currentStyleId = target.id

    // 等待 watch 触发和 IPC 完成
    await new Promise(r => setTimeout(r, 2000))

    // 验证激活状态:通过 style.getActive 读取持久化的 activeStyleId
    const activeResult = await window.silly.style.getActive()
    result.stages.activeStyleId = activeResult.activeStyleId
    result.stages.currentStyleId = styleStore.currentStyleId

    result.passed = !!(activeResult.success && activeResult.activeStyleId === target.id)
    result.details = `目标风格: ${target.name}(${target.id.slice(0,8)}), 持久化激活ID: ${activeResult.activeStyleId?.slice(0,8)}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }
  return JSON.stringify(result)
})()
