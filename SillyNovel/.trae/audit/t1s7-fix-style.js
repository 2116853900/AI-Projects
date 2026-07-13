// 步骤 7(修复): 直接设置 store 风格卡并激活
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const style = pinia._s.get('style')

  // 直接用 IPC 获取风格卡并设置到 store
  const styleCards = await window.silly.style.list()
  style.styleCards = styleCards || []

  // 激活"科幻冷峻"（最接近"冷峻悬疑"）
  const target = styleCards.find(s => s.name === '科幻冷峻') || styleCards[0]
  if (target) {
    style.currentStyleId = target.id
    // 持久化
    try { await window.silly.style.apply(target.id) } catch(e) {}
    await new Promise(r => setTimeout(r, 500))
  }

  return {
    success: !!target,
    styleCardsCount: style.styleCards.length,
    activatedStyle: target?.name,
    currentStyleId: style.currentStyleId,
  }
})()
