// 验证4: 剧场推演验证（修复 project 变量作用域）
(async () => {
  const result = { name: '剧场推演验证', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const writingStore = pinia._s.get('writing')
    const theaterStore = pinia._s.get('theater')

    // 当前已加载"暗夜追踪"项目（writingStore.currentProjectId）
    const projectId = writingStore.currentProjectId
    result.stages.projectId = projectId

    // 检查编辑器中的 Markdown 推演内容
    const content = writingStore.editorContent
    result.stages.contentLength = content.length
    result.stages.hasLinWanMarkdown = content.includes('**林晚**')
    result.stages.hasXiaoChenMarkdown = content.includes('**小陈**')
    result.stages.hasNarrationMarkdown = content.includes('**旁白**')

    // 提取所有 Markdown 角色对话
    const markdownMatches = content.match(/\*\*[^*]+\*\*[^*\n]{0,80}/g) || []
    result.stages.markdownMatches = markdownMatches.slice(0, 5)
    result.stages.markdownCount = markdownMatches.length

    // 从 DB 加载剧场历史
    const history = await window.silly.db.chatHistory.list(projectId, 50).catch(() => [])
    result.stages.dbHistoryCount = history?.length || 0

    if (history && history.length > 0) {
      await theaterStore.loadHistory(projectId)
      result.stages.loadedMessages = theaterStore.messages.length
      result.stages.messageSpeakers = [...new Set(theaterStore.messages.map(m => m.speaker).filter(Boolean))]
      // 显示最近的几条消息
      result.stages.recentMessages = theaterStore.messages.slice(-5).map(m => ({
        role: m.role,
        speaker: m.speaker,
        content: m.content?.slice(0, 60),
      }))
    }

    // 验证标准：编辑器含推演 Markdown 或 DB 有剧场历史
    const hasTheaterContent = result.stages.hasLinWanMarkdown || result.stages.hasXiaoChenMarkdown || result.stages.hasNarrationMarkdown
    result.passed = !!(hasTheaterContent || result.stages.dbHistoryCount > 0)
    result.details = `编辑器Markdown: 林晚=${result.stages.hasLinWanMarkdown}, 小陈=${result.stages.hasXiaoChenMarkdown}, 旁白=${result.stages.hasNarrationMarkdown}; Markdown块=${result.stages.markdownCount}; DB历史=${result.stages.dbHistoryCount}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }
  return JSON.stringify(result)
})()
