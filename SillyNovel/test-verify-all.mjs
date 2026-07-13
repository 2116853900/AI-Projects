// 综合验证：三个项目状态 + 续写内容 + 剧场历史
(async () => {
  const result = { checks: {} }
  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  const writingStore = pinia._s.get('writing')
  const characterStore = pinia._s.get('character')
  const worldbookStore = pinia._s.get('worldbook')
  const styleStore = pinia._s.get('style')
  const theaterStore = pinia._s.get('theater')

  // 获取所有项目
  const projects = await window.silly.db.project.list()
  result.checks.allProjects = projects.map(p => ({ id: p.id, name: p.name }))

  // ========== 验证2: 工作流一项目"暗夜追踪" ==========
  const check2 = { name: '工作流一项目', passed: false, details: '', stages: {} }
  try {
    const project = projects.find(p => p.name === '暗夜追踪')
    check2.stages.projectId = project?.id
    if (project) {
      // 切换到该项目
      await writingStore.loadProject(project.id)
      check2.stages.editorContentLength = writingStore.editorContent.length
      check2.stages.editorContentHead = writingStore.editorContent.slice(0, 80)

      // 角色库
      await characterStore.loadCharacters()
      check2.stages.characterCount = characterStore.characters.length
      check2.stages.characterNames = characterStore.characters.map(c => c.name)

      // 世界书
      await worldbookStore.loadEntries(project.id)
      check2.stages.worldbookCount = worldbookStore.entries.length

      check2.passed = !!(writingStore.editorContent.length === 2108
                        && characterStore.characters.length >= 2
                        && worldbookStore.entries.length > 0)
      check2.details = `内容=${writingStore.editorContent.length}字符, 角色=${characterStore.characters.length}个(${check2.stages.characterNames.join('/')}), 世界书=${worldbookStore.entries.length}条`
    } else {
      check2.details = '找不到"暗夜追踪"项目'
    }
  } catch (e) {
    check2.details = '异常: ' + e.message
  }
  result.checks.check2 = check2

  // ========== 验证3: 续写内容（前200字） ==========
  const check3 = { name: '续写内容验证', passed: false, details: '', stages: {} }
  try {
    const content = writingStore.editorContent
    // 续写内容在原始开头之后，原始开头是"午夜。码头仓库。..."
    // 找到续写开始的位置（约39字符之后）
    const originalEnd = 39
    const continuationText = content.slice(originalEnd, originalEnd + 200)
    check3.stages.continuationPreview = continuationText
    check3.stages.isCoherent = ! continuationText.includes('{{') && !continuationText.includes('占位')
    check3.passed = !!(continuationText.length > 50 && check3.stages.isCoherent)
    check3.details = `续写前200字（从第39字符起）: ${continuationText.slice(0, 100)}...`
  } catch (e) {
    check3.details = '异常: ' + e.message
  }
  result.checks.check3 = check3

  // ========== 验证4: 剧场推演历史 ==========
  const check4 = { name: '剧场推演验证', passed: false, details: '', stages: {} }
  try {
    // theaterStore.messages 在重启后会清空（内存存储），需要从 DB 加载
    // 检查 chat_history 表
    const history = await window.silly.db.chatHistory.list(project?.id || 'default', 50).catch(() => [])
    check4.stages.historyCount = history?.length || 0
    check4.stages.memoryMessages = theaterStore.messages.length
    // 如果 DB 有历史，加载到 store
    if (history && history.length > 0) {
      await theaterStore.loadHistory(project?.id || 'default')
      check4.stages.loadedMessages = theaterStore.messages.length
    }
    check4.stages.messageSpeakers = theaterStore.messages.map(m => m.speaker).filter(Boolean)

    // 即使剧场历史因重启清空，编辑器中的 Markdown 推演内容仍在
    const content = writingStore.editorContent
    check4.stages.hasTheaterMarkdown = content.includes('**林晚**') || content.includes('**小陈**') || content.includes('**旁白**')
    check4.stages.markdownPreview = content.match(/\*\*[^*]+\*\*[^*]{0,50}/g)?.slice(0, 3)

    check4.passed = !!(check4.stages.hasTheaterMarkdown)
    check4.details = `编辑器含推演Markdown=${check4.stages.hasTheaterMarkdown}, 内存消息=${theaterStore.messages.length}, DB历史=${check4.stages.historyCount}`
  } catch (e) {
    check4.details = '异常: ' + e.message
  }
  result.checks.check4 = check4

  // ========== 验证5: 工作流二项目"迷雾山庄" ==========
  const check5 = { name: '工作流二项目', passed: false, details: '', stages: {} }
  try {
    const project2 = projects.find(p => p.name === '迷雾山庄')
    check5.stages.projectId = project2?.id
    if (project2) {
      await writingStore.loadProject(project2.id)
      check5.stages.editorContentLength = writingStore.editorContent.length

      await characterStore.loadCharacters()
      check5.stages.characterCount = characterStore.characters.length
      check5.stages.characterNames = characterStore.characters.map(c => c.name)

      await styleStore.loadStyleCards()
      const styleCard = styleStore.styleCards.find(s => s.name === '悬疑大师风')
      check5.stages.hasStyleCard = !!styleCard
      check5.stages.styleCardSampleTextLength = styleCard?.sampleText?.length || 0

      check5.passed = !!(writingStore.editorContent.length > 3000
                        && characterStore.characters.length >= 4
                        && styleCard)
      check5.details = `内容=${writingStore.editorContent.length}字符, 角色=${characterStore.characters.length}个, 风格卡"悬疑大师风"=${check5.stages.hasStyleCard?'存在':'不存在'}`
    } else {
      check5.details = '找不到"迷雾山庄"项目'
    }
  } catch (e) {
    check5.details = '异常: ' + e.message
  }
  result.checks.check5 = check5

  // ========== 验证6: 工作流三项目"城市暗影" ==========
  const check6 = { name: '工作流三项目', passed: false, details: '', stages: {} }
  try {
    const project3 = projects.find(p => p.name === '城市暗影')
    check6.stages.projectId = project3?.id
    if (project3) {
      await writingStore.loadProject(project3.id)
      check6.stages.editorContentLength = writingStore.editorContent.length

      await worldbookStore.loadEntries(project3.id)
      check6.stages.worldbookCount = worldbookStore.entries.length
      check6.stages.worldbookTitles = worldbookStore.entries.map(e => e.title)

      check6.passed = !!(writingStore.editorContent.length > 500
                        && worldbookStore.entries.length >= 5)
      check6.details = `内容=${writingStore.editorContent.length}字符, 世界书=${worldbookStore.entries.length}条(${check6.stages.worldbookTitles.join('/')})`
    } else {
      check6.details = '找不到"城市暗影"项目'
    }
  } catch (e) {
    check6.details = '异常: ' + e.message
  }
  result.checks.check6 = check6

  return JSON.stringify(result)
})()
