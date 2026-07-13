// 工作流一 步骤3b: 检查蒸馏状态
(async () => {
  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  const characterStore = pinia._s.get('character')

  const elapsed = window.__distillStartTime ? Date.now() - window.__distillStartTime : 0

  return JSON.stringify({
    isDistilling: characterStore.distillState.isDistilling,
    progress: characterStore.distillState.progress,
    done: window.__distillDone || false,
    hasResult: !!window.__distillResult,
    resultCount: window.__distillResult?.length || 0,
    error: window.__distillError || null,
    elapsedMs: elapsed,
    previewNames: (window.__distillResult || []).map(c => c.name),
  })
})()
