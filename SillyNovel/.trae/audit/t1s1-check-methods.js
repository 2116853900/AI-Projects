// 任务一步骤 1: 新建项目"暗夜追踪"
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const writing = pinia._s.get('writing')

  // 检查 writing store 的方法
  const methods = Object.keys(writing).filter(k => typeof writing[k] === 'function')
  return {
    methods,
    currentProjectId: writing.currentProjectId,
    currentChapterId: writing.currentChapterId,
    editorContent: (writing.editorContent || '').substring(0, 100),
  }
})()
