// 步骤 9(诊断): 用 ai.call 非流式测试续写
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const writing = pinia._s.get('writing')

  const text = writing.editorContent || '午夜。码头仓库。林晚蹲下身，用手电筒照向地面。'

  try {
    const result = await window.silly.ai.call({
      type: 'continue-write',
      input: {
        text: text,
        context: text.slice(-500),
        projectId: writing.currentProjectId,
        chapterId: writing.currentChapterId || '',
      },
    })

    return {
      success: result.success,
      hasText: !!result.text,
      textLength: (result.text || '').length,
      textPreview: (result.text || '').substring(0, 500),
      error: result.error,
      resultKeys: Object.keys(result),
    }
  } catch (e) {
    return { error: e.message, stack: e.stack?.substring(0, 500) }
  }
})()
