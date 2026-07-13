// 工作流一 步骤1: 创建项目"暗夜追踪"，目标字数 8000
(async () => {
  const result = { step: 1, name: '创建项目', passed: false, details: '' }

  try {
    // 1. 通过 IPC 创建项目
    const createResult = await window.silly.project.create({ name: '暗夜追踪', targetWordCount: 8000 })
    if (!createResult.success) {
      result.details = '创建项目失败: ' + (createResult.error || '未知错误')
      return JSON.stringify(result)
    }
    const projectId = createResult.id
    const chapterId = createResult.chapterId

    // 2. 通过 Vue 应用实例访问 Pinia store，加载项目
    const app = document.querySelector('#app').__vue_app__
    const pinia = app.config.globalProperties.$pinia

    // 获取 writing store 的状态
    const writingState = pinia.state.value.writing
    if (!writingState) {
      result.details = '无法访问 writing store 状态'
      return JSON.stringify(result)
    }

    // 3. 通过 IPC 切换项目
    const switchResult = await window.silly.project.switch(projectId)
    if (!switchResult.success) {
      result.details = '切换项目失败: ' + (switchResult.error || '未知错误')
      return JSON.stringify(result)
    }

    // 4. 通过 store action 加载项目
    // Pinia store 的 _actions 和 action 函数需要通过 store 实例调用
    // 我们可以通过 pinia._s.get('writing') 获取 store 实例
    const writingStore = pinia._s.get('writing')
    if (!writingStore) {
      result.details = '无法获取 writing store 实例'
      return JSON.stringify(result)
    }

    await writingStore.loadProject(projectId)

    // 5. 验证项目是否加载成功
    const currentProjectId = writingStore.currentProjectId
    const editorContent = writingStore.editorContent
    const activeChapter = writingStore.activeChapter

    result.passed = currentProjectId === projectId
    result.details = `projectId=${projectId}, chapterId=${chapterId}, currentProjectId=${currentProjectId}, activeChapter=${activeChapter}, editorContent="${editorContent?.slice(0, 50)}"`
    result.projectId = projectId
    result.chapterId = chapterId
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }

  return JSON.stringify(result)
})()
