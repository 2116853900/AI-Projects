// 任务一步骤 1(续): 切换到新项目并验证
(async () => {
  const projectId = 'dda44eb3-64e0-4c2a-b3d9-cca9cf70c45a'

  // 切换项目
  await window.silly.project.switch(projectId)

  // 等待 UI 更新
  await new Promise(r => setTimeout(r, 1500))

  // 检查 writing store 状态
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const writing = pinia._s.get('writing')

  return {
    currentProjectId: writing.currentProjectId,
    currentChapterId: writing.currentChapterId,
    editorContent: (writing.editorContent || '').substring(0, 200),
    isDirty: writing.isDirty,
    wordCount: (writing.editorContent || '').length,
  }
})()
