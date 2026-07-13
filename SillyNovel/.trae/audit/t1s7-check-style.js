// 步骤 7(修复): 检查风格卡并激活
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const style = pinia._s.get('style')

  // 直接用 IPC 查询风格卡
  const styleCards = await window.silly.style.list()
  const storeCards = style.styleCards

  return {
    ipcCount: styleCards?.length || 0,
    ipcNames: (styleCards || []).map(s => s.name),
    storeCount: storeCards?.length || 0,
    storeNames: (storeCards || []).map(s => s.name),
    currentStyleId: style.currentStyleId,
  }
})()
