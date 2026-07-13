// 检查当前项目状态和角色工坊情况
(async () => {
  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  const writingStore = pinia._s.get('writing')
  const characterStore = pinia._s.get('character')

  const projectId = writingStore?.currentProjectId
  const projectName = writingStore?.currentProjectName
  const chars = characterStore?.characters || []

  return JSON.stringify({
    projectId,
    projectName,
    charCount: chars.length,
    chars: chars.map(c => ({
      id: c.id?.slice(0, 8),
      name: c.name,
      role: c.role,
      isDistilled: c.isDistilled,
    })),
  }, null, 2)
})()
