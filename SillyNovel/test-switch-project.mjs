// 切换到"暗夜追踪"项目
(async () => {
  const projectId = 'fe23e19d-90a8-4499-8814-4ba06c36c89f'
  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  const writingStore = pinia._s.get('writing')
  const characterStore = pinia._s.get('character')

  // 通过 store 加载项目
  await writingStore.loadProject(projectId)
  await characterStore.loadCharacters()

  return JSON.stringify({
    projectId: writingStore.currentProjectId,
    projectName: writingStore.currentProjectName,
    charCount: characterStore.characters.length,
  })
})()
