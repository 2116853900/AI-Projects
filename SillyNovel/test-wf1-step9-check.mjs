// 工作流一 步骤9: 检查续写状态
(async () => {
  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  const writingStore = pinia._s.get('writing')

  const elapsed = window.__continueStartTime ? Date.now() - window.__continueStartTime : 0
  const currentContent = writingStore.editorContent || ''
  const beforeLength = window.__continueBeforeLength || 0

  return JSON.stringify({
    isGenerating: writingStore.isGenerating,
    done: window.__continueDone || false,
    error: window.__continueError || null,
    elapsedMs: elapsed,
    beforeLength,
    currentLength: currentContent.length,
    generatedLength: currentContent.length - beforeLength,
    generatedPreview: currentContent.slice(beforeLength, beforeLength + 200),
  })
})()
