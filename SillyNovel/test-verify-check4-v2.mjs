// 验证4: 先切换到"暗夜追踪"项目，再验证剧场推演
(async () => {
  const result = { name: '剧场推演验证', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const writingStore = pinia._s.get('writing')
    const theaterStore = pinia._s.get('theater')

    // 先切换到"暗夜追踪"项目
    const projects = await window.silly.db.project.list()
    const targetProject = projects.find(p => p.name === '暗夜追踪' && p.id === 'fe23e19d-90a8-4499-8814-4ba06c36c89f')
    result.stages.projectId = targetProject?.id
    if (!targetProject) {
      result.details = '找不到"暗夜追踪"项目'
      return JSON.stringify(result)
    }
    await writingStore.loadProject(targetProject.id)
    result.stages.contentLength = writingStore.editorContent.length

    // 检查编辑器中的 Markdown 推演内容
    const content = writingStore.editorContent
    result.stages.hasLinWanMarkdown = content.includes('**林晚**')
    result.stages.hasXiaoChenMarkdown = content.includes('**小陈**')
    result.stages.hasNarrationMarkdown = content.includes('**旁白**')

    // 提取所有 Markdown 角色对话
    const markdownMatches = content.match(/\*\*[^*]+\*\*[^*\n]{0,80}/g) || []
    result.stages.markdownMatches = markdownMatches.slice(0, 5)
    result.stages.markdownCount = markdownMatches.length

    // 从 DB 加载剧场历史
    const history = await window.silly.db.chatHistory.list(targetProject.id, 50).catch(() => [])
    result.stages.dbHistoryCount = history?.length || 0

    if (history && history.length > 0) {
      await theaterStore.loadHistory(targetProject.id)
      result.stages.loadedMessages = theaterStore.messages.length
      result.stages.messageSpeakers = [...new Set(theaterStore.messages.map(m => m.speaker).filter(Boolean))]
      result.stages.recentMessages = theaterStore.messages.slice(-5).map(m => ({
        role: m.role,
        speaker: m.speaker,
        content: m.content?.slice(0, 60),
      }))
    }

    const hasTheaterContent = result.stages.hasLinWanMarkdown || result.stages.hasXiaoChenMarkdown || result.stages.hasNarrationMarkdown
    result.passed = !!(hasTheaterContent || result.stages.dbHistoryCount > 0)
    result.details = `编辑器Markdown: 林晚=${result.stages.hasLinWanMarkdown}, 小陈=${result.stages.hasXiaoChenMarkdown}, 旁白=${result.stages.hasNarrationMarkdown}; Markdown块=${result.stages.markdownCount}; DB历史=${result.stages.dbHistoryCount}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }
  return JSON.stringify(result)
})()
