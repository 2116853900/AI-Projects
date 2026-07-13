// 工作流一 步骤18: Ctrl+S 保存项目，记录保存前状态
(async () => {
  const result = { step: 18, name: '保存项目', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const writingStore = pinia._s.get('writing')

    // 记录保存前状态
    result.stages.beforeSave = {
      projectId: writingStore.currentProjectId,
      chapterId: writingStore.currentChapterId,
      editorContentLength: writingStore.editorContent.length,
      editorContentTail: writingStore.editorContent.slice(-100),
      isDirty: writingStore.isDirty,
    }

    // 执行自动保存（模拟 Ctrl+S）
    await writingStore.autoSave()

    // 等待保存完成
    await new Promise(r => setTimeout(r, 500))

    result.stages.afterSave = {
      isDirty: writingStore.isDirty,
      editorContentLength: writingStore.editorContent.length,
    }

    // 从 DB 验证章节内容已保存
    const chapterId = writingStore.currentChapterId
    if (chapterId) {
      const chapter = await window.silly.chapter.load(chapterId)
      result.stages.dbChapter = {
        success: chapter?.success,
        id: chapter?.data?.id,
        title: chapter?.data?.title,
        contentLength: chapter?.data?.content?.length || 0,
        wordCount: chapter?.data?.wordCount,
      }
    }

    result.passed = !!(result.stages.dbChapter?.success && result.stages.dbChapter?.contentLength > 0)
    result.details = `保存到 DB 成功=${result.stages.dbChapter?.success}, 内容长度=${result.stages.dbChapter?.contentLength || 0}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }
  return JSON.stringify(result)
})()
