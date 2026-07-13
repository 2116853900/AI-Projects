// 任务一步骤 9: 续写
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const writing = pinia._s.get('writing')
  const character = pinia._s.get('character')
  const worldbook = pinia._s.get('worldbook')
  const style = pinia._s.get('style')

  const projectId = 'dda44eb3-64e0-4c2a-b3d9-cca9cf70c45a'

  // 确保编辑器有内容
  if (!writing.editorContent) {
    writing.setEditorContent('午夜。码头仓库。林晚蹲下身，用手电筒照向地面。一道暗红色的拖痕延伸向阴影深处。')
  }

  const beforeContent = writing.editorContent
  const beforeLength = beforeContent.length

  try {
    // 调用续写
    await writing.continueWriting()

    // 等待生成完成
    let attempts = 0
    while (writing.isGenerating && attempts < 90) {
      await new Promise(r => setTimeout(r, 2000))
      attempts++
    }

    const afterContent = writing.editorContent
    const afterLength = afterContent.length
    const generatedText = afterContent.substring(beforeLength)

    return {
      success: generatedText.length > 0,
      wasLocked: writing.isGenerating === false, // 应该已解锁
      beforeLength,
      afterLength,
      generatedLength: generatedText.length,
      generatedPreview: generatedText.substring(0, 500),
      // 验证世界书注入：生成内容是否提及"仓库"或"码头"
      hasWorldbookContent: generatedText.includes('仓库') || generatedText.includes('码头') || generatedText.includes('铁锈'),
      // 验证角色卡注入：生成内容是否提及"林晚"
      hasCharacterContent: generatedText.includes('林晚'),
      // 验证风格：科幻冷峻风格
      attempts,
    }
  } catch (e) {
    return { success: false, error: e.message, stack: e.stack?.substring(0, 500) }
  }
})()
