// 工作流一 步骤15-17: 推演+插入+保存（步骤15已生成内容，这里只重新验证+执行16/17）
(async () => {
  const result = { steps: {} }
  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  const theaterStore = pinia._s.get('theater')
  const writingStore = pinia._s.get('writing')
  const characterStore = pinia._s.get('character')

  await characterStore.loadCharacters()

  // ========== 步骤15: 验证已有的推演消息 ==========
  const step15 = { step: 15, name: '推演模式验证', passed: false, details: '', stages: {} }
  try {
    const recentMsgs = theaterStore.messages.filter(m => m.role === 'assistant').slice(-4)
    const speakers = recentMsgs.map(m => m.speaker).filter(Boolean)
    const hasLinWan = speakers.includes('林晚')
    const hasXiaoChen = speakers.includes('小陈')
    const hasNarration = speakers.includes('旁白')
    step15.stages.recentMessages = recentMsgs.map(m => ({
      speaker: m.speaker,
      content: m.content?.slice(0, 80),
    }))
    step15.stages.speakers = [...new Set(speakers)]
    step15.stages.hasLinWan = hasLinWan
    step15.stages.hasXiaoChen = hasXiaoChen
    step15.stages.hasNarration = hasNarration

    step15.passed = !!(recentMsgs.length > 0 && hasLinWan && hasXiaoChen)
    step15.details = `已有 ${recentMsgs.length} 条推演消息, 说话者: ${[...new Set(speakers)].join(', ')}, 含旁白=${hasNarration}`
  } catch (e) {
    step15.details = '异常: ' + e.message
  }
  result.steps.step15 = step15

  if (!step15.passed) return JSON.stringify(result)

  // ========== 步骤16: 插入正文 ==========
  const step16 = { step: 16, name: '插入正文', passed: false, details: '', stages: {} }
  try {
    const beforeLength = writingStore.editorContent.length
    step16.stages.beforeLength = beforeLength

    theaterStore.insertToEditor()

    const afterLength = writingStore.editorContent.length
    step16.stages.afterLength = afterLength
    step16.stages.addedLength = afterLength - beforeLength
    step16.stages.tailPreview = writingStore.editorContent.slice(-200)

    const added = afterLength > beforeLength
    const hasMarkdown = writingStore.editorContent.includes('**')
    step16.stages.hasMarkdown = hasMarkdown

    step16.passed = !!(added && hasMarkdown)
    step16.details = `编辑器从 ${beforeLength} → ${afterLength}, 新增 ${afterLength - beforeLength}, 含Markdown=${hasMarkdown}`
  } catch (e) {
    step16.details = '异常: ' + e.message + '\n' + e.stack
  }
  result.steps.step16 = step16

  if (!step16.passed) return JSON.stringify(result)

  // ========== 步骤17: 保存对话示例 ==========
  const step17 = { step: 17, name: '保存对话示例', passed: false, details: '', stages: {} }
  try {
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

    await theaterStore.saveAsDialogueExample(linWanMsg, linWan.id)
    step17.stages.saveCalled = true

    const updated = await window.silly.character.load(linWan.id)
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
