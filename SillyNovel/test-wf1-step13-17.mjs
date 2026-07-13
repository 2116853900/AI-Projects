// 工作流一 步骤13-17: 交互剧场全流程
(async () => {
  const result = { steps: {} }

  // ========== 步骤13: 设置场景 ==========
  const step13 = { step: 13, name: '设置场景', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const theaterStore = pinia._s.get('theater')
    const characterStore = pinia._s.get('character')

    // 加载角色
    await characterStore.loadCharacters()
    const allChars = characterStore.characters || []
    step13.stages.allCharacters = allChars.map(c => ({ id: c.id, name: c.name }))
    const linWan = allChars.find(c => c.name === '林晚')
    const xiaoChen = allChars.find(c => c.name === '小陈')
    if (!linWan || !xiaoChen) {
      step13.details = '找不到林晚或小陈'
      result.steps.step13 = step13
      return JSON.stringify(result)
    }

    // 勾选林晚、小陈
    theaterStore.activeCharacters = [linWan.id, xiaoChen.id]
    step13.stages.activeCharacters = theaterStore.activeCharacters

    // 设置场景
    theaterStore.sceneContext = {
      chapter: '第一章',
      location: '码头仓库',
      presentCharacters: ['林晚', '小陈'],
      recentEvents: ['发现拖痕'],
    }
    step13.stages.sceneContext = JSON.parse(JSON.stringify(theaterStore.sceneContext))

    // 等待场景自动保存（debounce 300ms）
    await new Promise(r => setTimeout(r, 800))

    step13.passed = !!(theaterStore.activeCharacters.length === 2
                      && theaterStore.sceneContext.location === '码头仓库')
    step13.details = `勾选 ${theaterStore.activeCharacters.length} 个角色, 场景地点=${theaterStore.sceneContext.location}`
  } catch (e) {
    step13.details = '异常: ' + e.message
  }
  result.steps.step13 = step13

  if (!step13.passed) return JSON.stringify(result)

  // ========== 步骤14: 询问模式 ==========
  const step14 = { step: 14, name: '询问模式', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const theaterStore = pinia._s.get('theater')
    const characterStore = pinia._s.get('character')

    // 切换到询问模式
    theaterStore.setMode('ask')
    step14.stages.mode = theaterStore.mode

    // 设置目标角色为林晚
    const linWan = characterStore.characters.find(c => c.name === '林晚')
    theaterStore.targetCharacterId = linWan.id
    step14.stages.targetCharacter = linWan.name

    // 发送询问
    const askText = '你确定这是血迹？'
    step14.stages.askText = askText
    const charsForTheater = characterStore.characters.filter(c =>
      theaterStore.activeCharacters.includes(c.id))
    await theaterStore.sendMessage(askText, charsForTheater)

    step14.stages.messageCount = theaterStore.messages.length
    step14.stages.lastMessages = theaterStore.messages.slice(-3).map(m => ({
      role: m.role,
      speaker: m.speaker,
      content: m.content?.slice(0, 100),
    }))

    // 验证：林晚回复简短、专业、冷静
    const assistantMsgs = theaterStore.messages.filter(m => m.role === 'assistant')
    const lastAssistant = assistantMsgs[assistantMsgs.length - 1]
    step14.stages.replyContent = lastAssistant?.content?.slice(0, 200)
    step14.stages.replySpeaker = lastAssistant?.speaker

    step14.passed = !!(lastAssistant && lastAssistant.content && lastAssistant.content.length > 0)
    step14.details = `林晚回复 ${lastAssistant?.content?.length || 0} 字符`
  } catch (e) {
    step14.details = '异常: ' + e.message + '\n' + e.stack
  }
  result.steps.step14 = step14

  if (!step14.passed) return JSON.stringify(result)

  // ========== 步骤15: 推演模式 ==========
  const step15 = { step: 15, name: '推演模式', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const theaterStore = pinia._s.get('theater')
    const characterStore = pinia._s.get('character')

    // 切换到推演模式
    theaterStore.setMode('god')
    step15.stages.mode = theaterStore.mode

    // 发送上帝指令
    const godText = '突然，仓库深处传来一声金属碰撞的巨响。'
    step15.stages.godText = godText
    const charsForTheater = characterStore.characters.filter(c =>
      theaterStore.activeCharacters.includes(c.id))
    await theaterStore.sendMessage(godText, charsForTheater)

    step15.stages.messageCount = theaterStore.messages.length
    step15.stages.newMessages = theaterStore.messages.slice(-5).map(m => ({
      role: m.role,
      speaker: m.speaker,
      content: m.content?.slice(0, 80),
    }))

    // 验证：生成内容包含旁白叙述 + 林晚和小陈各自的反应/对话
    const recentMsgs = theaterStore.messages.filter(m => m.role === 'assistant').slice(-4)
    const speakers = recentMsgs.map(m => m.speaker).filter(Boolean)
    const hasLinWan = speakers.includes('林晚')
    const hasXiaoChen = speakers.includes('小陈')
    const hasNarration = speakers.includes('旁白')
    step15.stages.hasLinWan = hasLinWan
    step15.stages.hasXiaoChen = hasXiaoChen
    step15.stages.hasNarration = hasNarration
    step15.stages.speakers = [...new Set(speakers)]

    step15.passed = !!(recentMsgs.length > 0 && hasLinWan && hasXiaoChen)
    step15.details = `生成 ${recentMsgs.length} 条消息, 说话者: ${[...new Set(speakers)].join(', ')}, 含旁白=${hasNarration}`
  } catch (e) {
    step15.details = '异常: ' + e.message + '\n' + e.stack
  }
  result.steps.step15 = step15

  if (!step15.passed) return JSON.stringify(result)

  // ========== 步骤16: 插入正文 ==========
  const step16 = { step: 16, name: '插入正文', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const theaterStore = pinia._s.get('theater')
    const writingStore = pinia._s.get('writing')

    const beforeLength = writingStore.editorContent.length
    step16.stages.beforeLength = beforeLength

    // 调用 insertToEditor（默认追加到编辑器）
    theaterStore.insertToEditor()

    const afterLength = writingStore.editorContent.length
    step16.stages.afterLength = afterLength
    step16.stages.addedLength = afterLength - beforeLength
    step16.stages.tailPreview = writingStore.editorContent.slice(-200)

    // 验证：编辑器内容增加，包含 Markdown 格式的角色对话
    const added = afterLength > beforeLength
    const hasMarkdown = writingStore.editorContent.includes('**')
    step16.stages.hasMarkdown = hasMarkdown

    step16.passed = !!(added && hasMarkdown)
    step16.details = `编辑器从 ${beforeLength} → ${afterLength} 字符, 新增 ${afterLength - beforeLength}, 含Markdown=${hasMarkdown}`
  } catch (e) {
    step16.details = '异常: ' + e.message + '\n' + e.stack
  }
  result.steps.step16 = step16

  if (!step16.passed) return JSON.stringify(result)

  // ========== 步骤17: 保存对话示例 ==========
  const step17 = { step: 17, name: '保存对话示例', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const theaterStore = pinia._s.get('theater')
    const characterStore = pinia._s.get('character')

    // 找到林晚的回复消息
    const linWanMsg = theaterStore.messages.find(m =>
      m.role === 'assistant' && m.speaker === '林晚')
    if (!linWanMsg) {
      step17.details = '找不到林晚的回复消息'
      result.steps.step17 = step17
      return JSON.stringify(result)
    }
    step17.stages.targetMessage = {
      speaker: linWanMsg.speaker,
      content: linWanMsg.content?.slice(0, 100),
    }

    const linWan = characterStore.characters.find(c => c.name === '林晚')
    step17.stages.characterId = linWan.id

    // 调用 saveAsDialogueExample
    await theaterStore.saveAsDialogueExample(linWanMsg, linWan.id)
    step17.stages.saveCalled = true

    // 验证：从 DB 查询林晚的对话示例
    const updated = await window.silly.db.character.get(linWan.id)
    step17.stages.dialogueExamplesCount = updated?.dialogueExamples?.length || 0
    step17.stages.lastDialogueExample = updated?.dialogueExamples?.slice(-1)[0]?.text?.slice(0, 80)

    step17.passed = !!(updated && updated.dialogueExamples && updated.dialogueExamples.length > 0)
    step17.details = `林晚对话示例数: ${updated?.dialogueExamples?.length || 0}`
  } catch (e) {
    step17.details = '异常: ' + e.message + '\n' + e.stack
  }
  result.steps.step17 = step17

  return JSON.stringify(result)
})()
