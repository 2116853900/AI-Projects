// 工作流一 步骤9: 启动续写（异步，不等待完成）
(async () => {
  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  const writingStore = pinia._s.get('writing')

  // 记录续写前的内容长度
  const beforeLength = writingStore.editorContent?.length || 0

  // 在 window 上挂载续写 Promise
  if (!window.__continuePromise) {
    window.__continueStartTime = Date.now()
    window.__continueBeforeLength = beforeLength
    window.__continueDone = false
    window.__continuePromise = writingStore.continueWriting(writingStore.editorContent)
      .then(() => {
        window.__continueResult = 'success'
        window.__continueDone = true
      })
      .catch(e => {
        window.__continueError = e.message
        window.__continueDone = true
      })
  }

  return JSON.stringify({
    started: true,
    isGenerating: writingStore.isGenerating,
    beforeLength,
    startTime: window.__continueStartTime,
  })
})()
