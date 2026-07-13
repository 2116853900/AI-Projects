// 工作流一 步骤18验证: 重启后加载"暗夜追踪"，验证内容完整性
(async () => {
  const result = { step: 18, name: '重启后验证', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const writingStore = pinia._s.get('writing')
    const characterStore = pinia._s.get('character')
    const worldbookStore = pinia._s.get('worldbook')
    const theaterStore = pinia._s.get('theater')

    // 1. 设置 API 配置（重启后丢失）
    await window.silly.settings.set('apiConfig', {
      endpoint: 'https://api.deepseek.com/v1',
      apiKey: 'sk-b9baa98b930c430ba5c0886f36892a0a',
      model: 'deepseek-chat',
    })

    // 2. 加载"暗夜追踪"项目
    const projects = await window.silly.db.project.list()
    const targetProject = projects.find(p => p.name === '暗夜追踪')
    result.stages.projectId = targetProject?.id
    const switchResult = await writingStore.loadProject(targetProject.id)
    result.stages.switchResult = switchResult
    result.stages.currentProjectId = writingStore.currentProjectId
    result.stages.currentChapterId = writingStore.currentChapterId

    // 3. 验证稿件内容完整
    const content = writingStore.editorContent || ''
    result.stages.editorContentLength = content.length
    result.stages.editorContentHead = content.slice(0, 80)
    result.stages.editorContentTail = content.slice(-80)
    // 验证内容包含续写、仿写、推演插入的部分
    result.stages.hasOriginal = content.includes('午夜。码头仓库。')  // 步骤8原始开头
    result.stages.hasMarkdown = content.includes('**林晚**')  // 步骤16推演插入
    result.stages.contentMatchesDB = content.length === 2108  // 步骤18保存时的长度

    // 4. 验证角色卡
    await characterStore.loadCharacters()
    result.stages.characterCount = characterStore.characters.length
    result.stages.characterNames = characterStore.characters.map(c => c.name)
    // 验证林晚的对话示例仍在
    const linWan = characterStore.characters.find(c => c.name === '林晚')
    if (linWan) {
      const linWanDetail = await window.silly.character.load(linWan.id)
      const dialogueGroup = (linWanDetail?.data?.fieldGroups || []).find(fg =>
        (fg.fieldKey || fg.key) === 'dialogueExample')
      result.stages.linWanDialogueCount = dialogueGroup?.dialogues?.length || 0
    }

    // 5. 验证世界书条目
    await worldbookStore.loadEntries(targetProject.id)
    result.stages.worldbookCount = worldbookStore.entries.length
    result.stages.worldbookTitles = worldbookStore.entries.slice(0, 5).map(e => e.title)
    result.stages.hasCustomEntry = worldbookStore.entries.some(e => e.title === '码头仓库')

    // 6. 验证剧场历史（可能已清空，因为 theater 历史存储在内存中）
    result.stages.theaterMessageCount = theaterStore.messages.length

    // 综合判断
    const contentOk = content.length > 0 && result.stages.hasOriginal && result.stages.hasMarkdown
    const charsOk = characterStore.characters.length >= 2
    const worldbookOk = worldbookStore.entries.length > 0

    result.passed = !!(contentOk && charsOk && worldbookOk)
    result.details = `内容=${content.length}字符(含原文=${result.stages.hasOriginal},含Markdown=${result.stages.hasMarkdown}), 角色=${characterStore.characters.length}, 世界书=${worldbookStore.entries.length}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }
  return JSON.stringify(result)
})()
