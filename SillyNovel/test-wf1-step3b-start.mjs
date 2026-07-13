// 工作流一 步骤3b: 启动蒸馏（异步，不等待完成）
(async () => {
  const distillText = `林晚将镊子放下，摘下口罩。她看着解剖台上的无名女尸，眉头微蹙。"死因不是窒息。"她忽然开口，声音冷静得像在播报天气预报。"颈部勒痕是死后造成的。凶手在掩饰什么。"助手小陈递过报告："林医生，家属认领了，说死者生前有抑郁症。"林晚冷笑一声："抑郁症不会让人在死后再被绳子勒一次。"`

  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  const characterStore = pinia._s.get('character')

  // 在 window 上挂载蒸馏 Promise，供后续查询
  if (!window.__distillPromise) {
    window.__distillStartTime = Date.now()
    window.__distillPromise = characterStore.runDistill(distillText)
      .then(preview => {
        window.__distillResult = preview
        window.__distillDone = true
        return preview
      })
      .catch(e => {
        window.__distillError = e.message
        window.__distillDone = true
        throw e
      })
  }

  return JSON.stringify({
    started: true,
    isDistilling: characterStore.distillState.isDistilling,
    startTime: window.__distillStartTime,
  })
})()
