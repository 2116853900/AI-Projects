// 工作流一 步骤17验证v2: 从 character:load 返回的 fieldGroups 中查找对话示例
(async () => {
  const result = { step: 17, name: '保存对话示例验证', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const characterStore = pinia._s.get('character')
    await characterStore.loadCharacters()
    const linWan = characterStore.characters.find(c => c.name === '林晚')
    result.stages.characterId = linWan.id

    // character.load 返回 { success, data }，data 中有 fieldGroups
    const loadResult = await window.silly.character.load(linWan.id)
    result.stages.loadSuccess = loadResult?.success
    const card = loadResult?.data || {}
    result.stages.cardName = card.name
    result.stages.fieldGroupCount = card.fieldGroups?.length || 0
    result.stages.fieldGroupKeys = (card.fieldGroups || []).map(fg => fg.fieldKey || fg.key)

    // 查找 dialogueExample 字段组
    const dialogueGroup = (card.fieldGroups || []).find(fg =>
      (fg.fieldKey || fg.key) === 'dialogueExample')
    result.stages.hasDialogueGroup = !!dialogueGroup
    result.stages.dialogueCount = dialogueGroup?.dialogues?.length || 0
    result.stages.allDialogues = (dialogueGroup?.dialogues || []).map(d => ({
      speaker: d.speaker,
      text: d.text?.slice(0, 80),
    }))
    result.stages.lastDialogue = (dialogueGroup?.dialogues || []).slice(-1)[0]?.text?.slice(0, 100)

    result.passed = !!(dialogueGroup && dialogueGroup.dialogues && dialogueGroup.dialogues.length > 0)
    result.details = `林晚对话示例数: ${dialogueGroup?.dialogues?.length || 0}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }
  return JSON.stringify(result)
})()
