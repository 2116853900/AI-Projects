// 工作流一 步骤17验证: 检查对话示例是否已保存（之前 saveCalled 已成功，只是验证方法错误）
(async () => {
  const result = { step: 17, name: '保存对话示例验证', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const characterStore = pinia._s.get('character')
    await characterStore.loadCharacters()
    const linWan = characterStore.characters.find(c => c.name === '林晚')
    result.stages.characterId = linWan.id

    const updated = await window.silly.character.load(linWan.id)
    result.stages.dialogueExamplesCount = updated?.dialogueExamples?.length || 0
    result.stages.allDialogueExamples = (updated?.dialogueExamples || []).map(d => ({
      speaker: d.speaker,
      text: d.text?.slice(0, 80),
    }))
    result.stages.lastDialogueExample = (updated?.dialogueExamples || []).slice(-1)[0]?.text?.slice(0, 100)

    result.passed = !!(updated && updated.dialogueExamples && updated.dialogueExamples.length > 0)
    result.details = `林晚对话示例数: ${updated?.dialogueExamples?.length || 0}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }
  return JSON.stringify(result)
})()
