// 调试 style store 加载
(async () => {
  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  const styleStore = pinia._s.get('style')

  // 直接调用 IPC
  const listResult = await window.silly.style.list()
  const activeResult = await window.silly.style.getActive()

  // 调用 store 的 loadStyleCards
  await styleStore.loadStyleCards()

  return JSON.stringify({
    ipcListCount: listResult?.length || 0,
    ipcActive: activeResult,
    storeStyleCardsCount: styleStore.styleCards?.length || 0,
    storeStyleCards: (styleStore.styleCards || []).map(c => c.name),
    storeCurrentStyleId: styleStore.currentStyleId,
  }, null, 2)
})()
