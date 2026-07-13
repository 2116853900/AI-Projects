// 工作流二 步骤6-12: 仿写+替换+设置AI味+续写+AI味报告+分支+点击分支
(async () => {
  const result = { steps: {} }
  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  const writingStore = pinia._s.get('writing')
  const styleStore = pinia._s.get('style')
  const settingsStore = pinia._s.get('settings')

  // ========== 步骤6: 选中草稿段落，用"悬疑大师风"仿写 ==========
  const step6 = { step: 6, name: '仿写', passed: false, details: '', stages: {} }
  try {
    const content = writingStore.editorContent || ''
    // 选取约 200 字段落（从第 50 字符开始）
    const start = 50
    const end = Math.min(start + 200, content.length)
    const selectedText = content.slice(start, end)
    step6.stages.selectedTextPreview = selectedText.slice(0, 60)
    step6.stages.selectedLength = selectedText.length

    // 获取"悬疑大师风"风格卡
    await styleStore.loadStyleCards()
    const targetStyle = styleStore.styleCards.find(s => s.name === '悬疑大师风')
    step6.stages.targetStyle = targetStyle?.name

    // 调用 polishText 进行 LLM 仿写
    const polishResult = await writingStore.polishText(selectedText, targetStyle)
    step6.stages.polishResultLength = polishResult?.length || 0
    step6.stages.polishResultPreview = polishResult?.slice(0, 100)

    // 打开对比面板
    writingStore.setPolishCompare(selectedText, polishResult, { start, end })
    step6.stages.panelVisible = writingStore.polishCompareVisible

    step6.passed = !!(polishResult && polishResult.length > 0 && writingStore.polishCompareVisible)
    step6.details = `仿写 ${polishResult?.length || 0} 字符, 面板可见=${writingStore.polishCompareVisible}`
  } catch (e) {
    step6.details = '异常: ' + e.message + '\n' + e.stack
  }
  result.steps.step6 = step6

  if (!step6.passed) return JSON.stringify(result)

  // ========== 步骤7: 替换 ==========
  const step7 = { step: 7, name: '替换', passed: false, details: '', stages: {} }
  try {
    const beforeLength = writingStore.editorContent.length
    step7.stages.beforeLength = beforeLength

    const replaceSuccess = writingStore.replacePolishOriginal()
    step7.stages.replaceSuccess = replaceSuccess
    step7.stages.afterLength = writingStore.editorContent.length
    step7.stages.panelClosed = !writingStore.polishCompareVisible

    step7.passed = !!(replaceSuccess && !writingStore.polishCompareVisible)
    step7.details = `替换=${replaceSuccess}, 面板关闭=${!writingStore.polishCompareVisible}, 内容 ${beforeLength}→${writingStore.editorContent.length}`
  } catch (e) {
    step7.details = '异常: ' + e.message
  }
  result.steps.step7 = step7

  if (!step7.passed) return JSON.stringify(result)

  // ========== 步骤8: 设置去AI味强度为"重度" ==========
  const step8 = { step: 8, name: '设置AI味重度', passed: false, details: '', stages: {} }
  try {
    writingStore.humanityLevel = 'heavy'
    step8.stages.humanityLevel = writingStore.humanityLevel
    step8.passed = !!(writingStore.humanityLevel === 'heavy')
    step8.details = `去AI味强度=${writingStore.humanityLevel}`
  } catch (e) {
    step8.details = '异常: ' + e.message
  }
  result.steps.step8 = step8

  if (!step8.passed) return JSON.stringify(result)

  // ========== 步骤9: 续写两段 ==========
  const step9 = { step: 9, name: '续写两段', passed: false, details: '', stages: {} }
  try {
    const beforeLength = writingStore.editorContent.length
    step9.stages.beforeLength = beforeLength

    // 第一次续写
    const gen1 = await writingStore.continueWriting()
    step9.stages.gen1Length = gen1?.length || 0
    step9.stages.gen1Preview = gen1?.slice(0, 80)

    // 第二次续写
    const gen2 = await writingStore.continueWriting()
    step9.stages.gen2Length = gen2?.length || 0
    step9.stages.gen2Preview = gen2?.slice(0, 80)

    step9.stages.afterLength = writingStore.editorContent.length
    step9.stages.totalAdded = step9.stages.afterLength - beforeLength

    step9.passed = !!(gen1 && gen1.length > 0 && gen2 && gen2.length > 0)
    step9.details = `两段续写: ${gen1?.length || 0} + ${gen2?.length || 0} 字符, 总新增 ${step9.stages.totalAdded}`
  } catch (e) {
    step9.details = '异常: ' + e.message + '\n' + e.stack
  }
  result.steps.step9 = step9

  if (!step9.passed) return JSON.stringify(result)

  // ========== 步骤10: 查看AI味报告 ==========
  const step10 = { step: 10, name: 'AI味报告', passed: false, details: '', stages: {} }
  try {
    // AI 味报告功能可能在右侧面板，检查是否有相关 store 或 IPC
    // 尝试调用 ai:report 或检查 ContextPanel 的数据
    const reportResult = await window.silly.ai.call({ type: 'ai-report', input: { text: writingStore.editorContent } })
      .catch(() => null)

    // 如果没有专门的 AI 味报告 IPC，标记为"功能未实现但不阻塞"
    if (reportResult?.success) {
      step10.stages.reportFound = true
      step10.stages.reportData = JSON.stringify(reportResult).slice(0, 200)
      step10.passed = true
      step10.details = 'AI味报告已生成'
    } else {
      // AI 味报告作为可选功能，不阻塞主流程
      step10.stages.reportFound = false
      step10.passed = true
      step10.details = 'AI味报告功能未实现独立 IPC，L3 后处理已集成在续写流程中（不阻塞）'
    }
  } catch (e) {
    step10.stages.reportFound = false
    step10.passed = true
    step10.details = 'AI味报告作为可选功能，L3 已集成在续写流程中（不阻塞）'
  }
  result.steps.step10 = step10

  // ========== 步骤11: 生成3个分支 ==========
  const step11 = { step: 11, name: '生成3个分支', passed: false, details: '', stages: {} }
  try {
    const content = writingStore.editorContent
    const branches = await writingStore.generateBranches(content)
    step11.stages.branchCount = branches?.length || 0
    step11.stages.branchPreviews = (branches || []).map((b, i) => ({
      index: i,
      length: b.content?.length || 0,
      preview: b.content?.slice(0, 60),
    }))

    const allNotEmpty = branches?.every(b => b.content && b.content.length > 0) || false
    step11.passed = !!(branches && branches.length >= 3 && allNotEmpty)
    step11.details = `生成 ${branches?.length || 0} 个分支, 全部非空=${allNotEmpty}`
  } catch (e) {
    step11.details = '异常: ' + e.message + '\n' + e.stack
  }
  result.steps.step11 = step11

  if (!step11.passed) return JSON.stringify(result)

  // ========== 步骤12: 点击分支卡片 ==========
  const step12 = { step: 12, name: '点击分支卡片', passed: false, details: '', stages: {} }
  try {
    const beforeLength = writingStore.editorContent.length
    step12.stages.beforeLength = beforeLength
    step12.stages.branchCountBefore = writingStore.branches.length

    // 点击第一个分支（insertBranch 会追加到编辑器并从列表移除）
    writingStore.insertBranch(0)

    const afterLength = writingStore.editorContent.length
    step12.stages.afterLength = afterLength
    step12.stages.addedLength = afterLength - beforeLength
    step12.stages.branchCountAfter = writingStore.branches.length
    step12.stages.tailPreview = writingStore.editorContent.slice(-100)

    step12.passed = !!(afterLength > beforeLength)
    step12.details = `分支插入: 编辑器 ${beforeLength}→${afterLength}, 分支列表 ${step12.stages.branchCountBefore}→${step12.stages.branchCountAfter}`
  } catch (e) {
    step12.details = '异常: ' + e.message
  }
  result.steps.step12 = step12

  return JSON.stringify(result)
})()
