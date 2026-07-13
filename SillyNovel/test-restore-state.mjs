// 恢复状态：切换项目 + 设置 API + 加载章节
(async () => {
  const result = { stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const writingStore = pinia._s.get('writing')
    const settingsStore = pinia._s.get('settings')

    // 1. 获取项目列表，找到"暗夜追踪"
    const projects = await window.silly.db.project.list()
    result.stages.projects = projects.map(p => ({ id: p.id, name: p.name }))
    const targetProject = projects.find(p => p.name === '暗夜追踪')
    if (!targetProject) {
      result.error = '找不到"暗夜追踪"项目'
      return JSON.stringify(result, null, 2)
    }
    result.stages.targetProjectId = targetProject.id

    // 2. 设置 API 配置
    const apiConfig = {
      endpoint: 'https://api.deepseek.com/v1',
      apiKey: 'sk-b9baa98b930c430ba5c0886f36892a0a',
      model: 'deepseek-chat',
    }
    await window.silly.settings.set('apiConfig', apiConfig)
    result.stages.apiSet = true

    // 3. 切换到"暗夜追踪"项目
    const switchResult = await writingStore.loadProject(targetProject.id)
    result.stages.switchResult = switchResult
    result.stages.currentProjectId = writingStore.currentProjectId
    result.stages.currentChapterId = writingStore.currentChapterId
    result.stages.editorContentLength = writingStore.editorContent.length
    result.stages.editorContentPreview = writingStore.editorContent.slice(0, 150)

    // 4. 验证 API 配置已保存
    const savedApiConfig = await window.silly.settings.get('apiConfig')
    result.stages.savedApiConfig = {
      endpoint: savedApiConfig?.endpoint,
      model: savedApiConfig?.model,
      hasApiKey: !!savedApiConfig?.apiKey,
    }

    result.status = 'OK'
  } catch (e) {
    result.status = 'ERROR'
    result.error = e.message
    result.stack = e.stack
  }
  return JSON.stringify(result, null, 2)
})()
