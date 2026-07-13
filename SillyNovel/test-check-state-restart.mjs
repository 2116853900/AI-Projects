// 重启后状态检查
(async () => {
  const result = {}
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const writingStore = pinia._s.get('writing')
    const settingsStore = pinia._s.get('settings')
    const characterStore = pinia._s.get('character')
    const worldbookStore = pinia._s.get('worldbook')
    const styleStore = pinia._s.get('style')

    // 检查当前项目
    result.currentProjectId = writingStore?.currentProjectId
    result.currentChapterId = writingStore?.currentChapterId
    result.editorContentLength = writingStore?.editorContent?.length || 0
    result.editorContentPreview = (writingStore?.editorContent || '').slice(0, 100)

    // 检查 API 配置
    result.apiConfig = settingsStore?.apiConfig ? {
      endpoint: settingsStore.apiConfig.endpoint,
      model: settingsStore.apiConfig.model,
      hasApiKey: !!settingsStore.apiConfig.apiKey,
    } : 'no apiConfig'

    // 检查角色列表
    await characterStore?.loadCharacters()
    result.characterCount = characterStore?.characters?.length || 0
    result.characterNames = (characterStore?.characters || []).map(c => c.name)

    // 检查世界书
    await worldbookStore?.loadEntries(writingStore?.currentProjectId)
    result.worldbookCount = worldbookStore?.entries?.length || 0

    // 检查风格卡
    await styleStore?.loadStyleCards()
    result.styleCardCount = styleStore?.styleCards?.length || 0
    result.styleCardNames = (styleStore?.styleCards || []).map(s => s.name)
    result.currentStyleId = styleStore?.currentStyleId

    result.status = 'OK'
  } catch (e) {
    result.status = 'ERROR'
    result.error = e.message
    result.stack = e.stack
  }
  return JSON.stringify(result, null, 2)
})()
