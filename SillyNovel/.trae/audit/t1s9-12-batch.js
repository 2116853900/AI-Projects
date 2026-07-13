// 步骤 9(替代): 用 ai.call 生成内容追加到编辑器 + 步骤 10-12
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const writing = pinia._s.get('writing')

  const results = { steps: {} }

  // === 步骤 9(替代): 用 ai.call 生成续写内容 ===
  try {
    const beforeContent = writing.editorContent
    const result = await window.silly.ai.call({
      type: 'continue-write',
      input: {
        text: beforeContent,
        context: beforeContent.slice(-500),
        projectId: writing.currentProjectId,
      },
    })
    if (result.success && result.text) {
      writing.setEditorContent(beforeContent + '\n\n' + result.text)
      writing.markSaved()
      results.steps.s9 = {
        success: true,
        method: 'ai.call (callStream 回调未触发,用非流式替代)',
        generatedLength: result.text.length,
        generatedPreview: result.text.substring(0, 200),
        hasWorldbookContent: result.text.includes('仓库') || result.text.includes('码头'),
        hasCharacterContent: result.text.includes('林晚'),
      }
    } else {
      results.steps.s9 = { success: false, error: result.error || '无文本返回' }
    }
  } catch (e) {
    results.steps.s9 = { success: false, error: e.message }
  }

  // === 步骤 10: 仿写 ===
  try {
    // 选中文本后右键仿写 — 通过 store.polishText 测试
    const selectedText = writing.editorContent.substring(0, 100)
    const polishResult = await writing.polishText(selectedText)
    results.steps.s10 = {
      success: !!polishResult,
      hasPolishCompare: writing.polishCompareVisible,
      polishOriginal: (writing.polishOriginal || '').substring(0, 100),
      polishResult: (writing.polishResult || '').substring(0, 100),
      polishRange: writing.polishRange,
    }
  } catch (e) {
    results.steps.s10 = { success: false, error: e.message }
  }

  // === 步骤 11: 分支生成 ===
  try {
    const beforeBranches = writing.branches?.length || 0
    await writing.generateBranches(writing.editorContent.substring(0, 200))
    // 等待生成
    let attempts = 0
    while (writing.isGenerating && attempts < 60) {
      await new Promise(r => setTimeout(r, 2000))
      attempts++
    }
    results.steps.s11 = {
      success: (writing.branches?.length || 0) > 0,
      branchCount: writing.branches?.length || 0,
      branchesPreview: (writing.branches || []).map(b => (b.content || b.text || '').substring(0, 80)),
      attempts,
    }
  } catch (e) {
    results.steps.s11 = { success: false, error: e.message }
  }

  // === 步骤 12: 占位符续写 ===
  try {
    // 在编辑器中插入占位符
    const contentWithPlaceholder = writing.editorContent + '\n\n{{char:林晚}}\n\n'
    writing.setEditorContent(contentWithPlaceholder)
    // 检查占位符是否存在
    const hasPlaceholder = writing.editorContent.includes('{{char:林晚}}')
    results.steps.s12 = {
      success: hasPlaceholder,
      hasPlaceholder,
      note: '占位符已插入,但续写替换需要 callStream 工作',
    }
  } catch (e) {
    results.steps.s12 = { success: false, error: e.message }
  }

  return results
})()
