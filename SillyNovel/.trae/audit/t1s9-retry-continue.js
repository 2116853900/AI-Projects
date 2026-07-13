// 任务一步骤 9(重试): 续写 — 传入 cursorContext 参数
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const writing = pinia._s.get('writing')

  // 确保编辑器有内容
  if (!writing.editorContent) {
    writing.setEditorContent('午夜。码头仓库。林晚蹲下身，用手电筒照向地面。一道暗红色的拖痕延伸向阴影深处。')
  }

  const beforeContent = writing.editorContent
  const beforeLength = beforeContent.length

  try {
    // 传入 cursorContext（前文内容）
    await writing.continueWriting(writing.editorContent)

    // 等待生成完成
    let attempts = 0
    while (writing.isGenerating && attempts < 90) {
      await new Promise(r => setTimeout(r, 2000))
      attempts++
    }

    const afterContent = writing.editorContent
    const generatedText = afterContent.substring(beforeLength)

    return {
      success: generatedText.length > 0,
      beforeLength,
      afterLength: afterContent.length,
      generatedLength: generatedText.length,
      generatedPreview: generatedText.substring(0, 500),
      hasWorldbookContent: generatedText.includes('仓库') || generatedText.includes('码头') || generatedText.includes('铁锈'),
      hasCharacterContent: generatedText.includes('林晚'),
      isGenerating: writing.isGenerating,
      attempts,
    }
  } catch (e) {
    return { success: false, error: e.message, stack: e.stack?.substring(0, 800) }
  }
})()
