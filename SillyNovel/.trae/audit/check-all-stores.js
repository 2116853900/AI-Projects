// 检查所有 store 状态找出续写失败原因
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const writing = pinia._s.get('writing')
  const character = pinia._s.get('character')
  const worldbook = pinia._s.get('worldbook')
  const style = pinia._s.get('style')
  const settings = pinia._s.get('settings')

  const projectId = 'dda44eb3-64e0-4c2a-b3d9-cca9cf70c45a'

  return {
    writing: {
      currentProjectId: writing.currentProjectId,
      currentChapterId: writing.currentChapterId,
      editorContentLength: (writing.editorContent || '').length,
      isGenerating: writing.isGenerating,
      humanityLevel: writing.humanityLevel,
      branches: writing.branches?.length || 0,
    },
    character: {
      charactersCount: character.characters?.length || 0,
      currentCharacterId: character.currentCharacterId,
      characterNames: (character.characters || []).map(c => c.name),
    },
    worldbook: {
      entriesCount: worldbook.entries?.length || 0,
      currentEntryId: worldbook.currentEntryId,
      triggeredIds: worldbook.triggeredIds,
    },
    style: {
      styleCardsCount: style.styleCards?.length || 0,
      currentStyleId: style.currentStyleId,
      currentStyleName: style.styleCards?.find(s => s.id === style.currentStyleId)?.name,
    },
    settings: settings ? {
      apiEndpoint: settings.apiConfig?.endpoint,
      apiModel: settings.apiConfig?.model,
      provider: settings.apiConfig?.provider,
    } : 'settings store not found',
  }
})()
