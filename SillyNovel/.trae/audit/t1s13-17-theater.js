// 任务一步骤 13-17: 交互剧场
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const theater = pinia._s.get('theater')
  const character = pinia._s.get('character')
  const writing = pinia._s.get('writing')

  const projectId = 'dda44eb3-64e0-4c2a-b3d9-cca9cf70c45a'
  const results = { steps: {} }

  // === 步骤 13: 设置场景状态 ===
  try {
    // 激活角色
    theater.activeCharacters = character.characters.map(c => c.id)
    // 设置场景
    theater.sceneContext = {
      chapter: '第一章',
      location: '码头仓库',
      presentCharacters: ['林晚', '小陈'],
      recentEvents: ['发现拖痕'],
    }
    await new Promise(r => setTimeout(r, 1000))
    results.steps.s13 = {
      success: true,
      activeCharacters: theater.activeCharacters,
      sceneContext: theater.sceneContext,
    }
  } catch (e) {
    results.steps.s13 = { success: false, error: e.message }
  }

  // === 步骤 14: 询问模式 ===
  try {
    theater.mode = 'ask'
    theater.targetCharacterId = character.characters.find(c => c.name === '林晚')?.id || character.characters[0]?.id
    // 发送消息
    await theater.sendMessage('你确定这是血迹？')
    // 等待生成
    let attempts = 0
    while (theater.isGenerating && attempts < 60) {
      await new Promise(r => setTimeout(r, 2000))
      attempts++
    }
    const lastMsg = theater.messages?.[theater.messages.length - 1]
    results.steps.s14 = {
      success: !!lastMsg,
      mode: theater.mode,
      targetCharacterId: theater.targetCharacterId,
      messagesCount: theater.messages?.length || 0,
      lastMessageRole: lastMsg?.role,
      lastMessageContent: (lastMsg?.content || '').substring(0, 200),
      attempts,
    }
  } catch (e) {
    results.steps.s14 = { success: false, error: e.message }
  }

  // === 步骤 15: 推演模式 ===
  try {
    theater.mode = 'god'
    await theater.sendMessage('突然，仓库深处传来一声金属碰撞的巨响。')
    let attempts = 0
    while (theater.isGenerating && attempts < 60) {
      await new Promise(r => setTimeout(r, 2000))
      attempts++
    }
    const lastMsg = theater.messages?.[theater.messages.length - 1]
    results.steps.s15 = {
      success: !!lastMsg,
      mode: theater.mode,
      messagesCount: theater.messages?.length || 0,
      lastMessageContent: (lastMsg?.content || '').substring(0, 300),
      attempts,
    }
  } catch (e) {
    results.steps.s15 = { success: false, error: e.message }
  }

  // === 步骤 16: 插入正文 ===
  try {
    const beforeLength = (writing.editorContent || '').length
    theater.insertToEditor()
    await new Promise(r => setTimeout(r, 500))
    const afterLength = (writing.editorContent || '').length
    results.steps.s16 = {
      success: afterLength > beforeLength,
      beforeLength,
      afterLength,
      insertedLength: afterLength - beforeLength,
    }
  } catch (e) {
    results.steps.s16 = { success: false, error: e.message }
  }

  // === 步骤 17: 保存对话示例 ===
  try {
    // 找到林晚的回复
    const charMsgs = theater.messages?.filter(m => m.role === 'character' || m.role === 'assistant') || []
    const linwanMsg = charMsgs.find(m => m.speaker === '林晚') || charMsgs[0]
    if (linwanMsg) {
      const linwanCharId = character.characters.find(c => c.name === '林晚')?.id
      await theater.saveDialogueExample(linwanCharId, linwanMsg.content)
      // 重新加载角色检查
      await character.loadCharacters(projectId)
      const linwan = character.characters.find(c => c.name === '林晚')
      results.steps.s17 = {
        success: true,
        savedContent: (linwanMsg.content || '').substring(0, 100),
        linwanCharId,
        hasDialogueExamples: !!(linwan?.dialogueExamples?.length),
        dialogueExamplesCount: linwan?.dialogueExamples?.length || 0,
      }
    } else {
      results.steps.s17 = { success: false, error: '未找到角色回复消息' }
    }
  } catch (e) {
    results.steps.s17 = { success: false, error: e.message }
  }

  return results
})()
