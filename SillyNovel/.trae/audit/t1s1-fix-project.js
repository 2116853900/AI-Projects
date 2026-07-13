// 检查前端项目切换机制
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const writing = pinia._s.get('writing')

  // 直接设置 currentProjectId 并触发章节加载
  writing.currentProjectId = 'dda44eb3-64e0-4c2a-b3d9-cca9cf70c45a'

  // 尝试加载章节
  try {
    if (typeof writing.loadChapter === 'function') {
      await writing.loadChapter()
    }
  } catch (e) {
    // 忽略
  }

  await new Promise(r => setTimeout(r, 1000))

  return {
    currentProjectId: writing.currentProjectId,
    currentChapterId: writing.currentChapterId,
    editorContent: (writing.editorContent || '').substring(0, 200),
    wordCount: (writing.editorContent || '').length,
  }
})()
