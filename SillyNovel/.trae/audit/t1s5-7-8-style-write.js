// 任务一步骤 5/7/8: 世界书联动 + 风格选择 + 写作输入
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const character = pinia._s.get('character')
  const worldbook = pinia._s.get('worldbook')
  const style = pinia._s.get('style')
  const writing = pinia._s.get('writing')

  const projectId = 'dda44eb3-64e0-4c2a-b3d9-cca9cf70c45a'
  const results = { steps: {} }

  // === 步骤 5: 检查世界书自动生成（保存角色时应自动生成） ===
  try {
    await worldbook.loadEntries(projectId)
    const entries = worldbook.entries
    results.steps.s5 = {
      success: true,
      entryCount: entries.length,
      entries: entries.map(e => ({
        title: e.title,
        keywords: e.keywords,
        contentPreview: (e.content || '').substring(0, 60),
      })),
      // 预期：林晚的外貌/背景/秘密等条目 + 码头仓库
      hasCharacterEntries: entries.some(e => e.title && e.title.includes('林晚')),
      hasManualEntry: entries.some(e => e.title === '码头仓库'),
    }
  } catch (e) {
    results.steps.s5 = { success: false, error: e.message }
  }

  // === 步骤 7: 风格实验室选择风格 ===
  try {
    // 加载风格卡列表
    await style.loadStyleCards()
    const styleCards = style.styleCards
    // 查找"冷峻悬疑"或类似的预设风格
    const target = styleCards.find(s => s.name && (s.name.includes('冷峻') || s.name.includes('悬疑') || s.name.includes('科幻')))
    if (target) {
      style.currentStyleId = target.id
      // 等待持久化
      await new Promise(r => setTimeout(r, 500))
      results.steps.s7 = {
        success: true,
        styleCardsCount: styleCards.length,
        styleCardNames: styleCards.map(s => s.name),
        activatedStyle: target.name,
      }
    } else {
      // 激活第一个风格卡
      if (styleCards.length > 0) {
        style.currentStyleId = styleCards[0].id
        await new Promise(r => setTimeout(r, 500))
        results.steps.s7 = {
          success: true,
          styleCardsCount: styleCards.length,
          styleCardNames: styleCards.map(s => s.name),
          activatedStyle: styleCards[0].name,
          note: '未找到"冷峻悬疑",激活第一个风格卡',
        }
      } else {
        results.steps.s7 = { success: false, error: '无风格卡可用' }
      }
    }
  } catch (e) {
    results.steps.s7 = { success: false, error: e.message }
  }

  // === 步骤 8: 写作编辑器输入开头 ===
  try {
    const opening = '午夜。码头仓库。林晚蹲下身，用手电筒照向地面。一道暗红色的拖痕延伸向阴影深处。'
    writing.setEditorContent(opening)
    writing.markSaved()
    await new Promise(r => setTimeout(r, 500))
    results.steps.s8 = {
      success: true,
      editorContent: (writing.editorContent || '').substring(0, 200),
      wordCount: (writing.editorContent || '').length,
    }
  } catch (e) {
    results.steps.s8 = { success: false, error: e.message }
  }

  return results
})()
