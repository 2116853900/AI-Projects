// 工作流一 步骤10: 仿写（选中文字→调用 LLM 仿写→打开对比面板→替换）
(async () => {
  const result = { step: 10, name: '仿写', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const writingStore = pinia._s.get('writing')
    const styleStore = pinia._s.get('style')

    // 获取当前编辑器内容
    const content = writingStore.editorContent || ''
    if (!content) {
      result.details = '编辑器内容为空'
      return JSON.stringify(result)
    }

    // 选取一段文字（第 39 字符开始，取 100 字作为仿写原文）
    const start = 39
    const end = Math.min(start + 100, content.length)
    const selectedText = content.slice(start, end)
    result.stages.selectedTextPreview = selectedText.slice(0, 60)
    result.stages.range = { start, end }

    // 获取目标风格卡（"现代都市"或"古风雅韵"）
    await styleStore.loadStyleCards()
    const cards = styleStore.styleCards || []
    const targetStyle = cards.find(c => c.name === '现代都市') || cards.find(c => c.name === '古风雅韵') || cards[0]
    result.stages.targetStyle = targetStyle?.name

    if (!targetStyle) {
      result.details = '找不到可用的风格卡'
      return JSON.stringify(result)
    }

    // 调用 polishText 进行 LLM 仿写
    result.stages.polishStarted = true
    const polishResult = await writingStore.polishText(selectedText, targetStyle)
    result.stages.polishResultPreview = polishResult?.slice(0, 100)
    result.stages.polishResultLength = polishResult?.length || 0

    // 打开对比面板
    writingStore.setPolishCompare(selectedText, polishResult, { start, end })

    // 等待 UI 更新
    await new Promise(r => setTimeout(r, 1000))

    // 验证对比面板状态
    result.stages.panelVisible = writingStore.polishCompareVisible
    result.stages.panelOriginal = writingStore.polishOriginal?.slice(0, 50)
    result.stages.panelResult = writingStore.polishResult?.slice(0, 50)

    // 点击"替换"（调用 replacePolishOriginal）
    const replaceSuccess = writingStore.replacePolishOriginal()
    result.stages.replaceSuccess = replaceSuccess

    // 等待替换完成
    await new Promise(r => setTimeout(r, 1000))

    // 验证原文已被替换
    const newContent = writingStore.editorContent || ''
    result.stages.newContentLength = newContent.length
    result.stages.newContentPreview = newContent.slice(start, start + 100)
    result.stages.panelClosed = !writingStore.polishCompareVisible

    result.passed = !!(polishResult && polishResult.length > 0
                      && writingStore.polishCompareVisible === false
                      && newContent.includes(polishResult.slice(0, 20)))
    result.details = `仿写 ${polishResult?.length || 0} 字符, 替换=${replaceSuccess}, 面板已关闭=${!writingStore.polishCompareVisible}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }
  return JSON.stringify(result)
})()
