// 调试: 蒸馏后检查角色对象结构 + 保存返回值
(async () => {
  const distillText = `林晚将镊子放下，摘下口罩。她看着解剖台上的无名女尸，眉头微蹙。"死因不是窒息。"她忽然开口，声音冷静得像在播报天气预报。"颈部勒痕是死后造成的。凶手在掩饰什么。"助手小陈递过报告："林医生，家属认领了，说死者生前有抑郁症。"林晚冷笑一声："抑郁症不会让人在死后再被绳子勒一次。"`

  // 直接调用 IPC 蒸馏
  const rawResult = await window.silly.character.distill(distillText)
  const preview = rawResult?.characters || []

  const charInfo = preview.map(c => ({
    id: c.id,
    name: c.name,
    role: c.role,
    projectId: c.projectId,
    hasFieldGroups: Array.isArray(c.fieldGroups),
    fieldGroupCount: c.fieldGroups?.length || 0,
    keys: Object.keys(c),
  }))

  // 尝试保存第一个角色并打印返回值
  const saveResults = []
  for (const char of preview) {
    try {
      const plain = JSON.parse(JSON.stringify(char))
      // 确保 projectId 是当前项目
      const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
      const writingStore = pinia._s.get('writing')
      plain.projectId = writingStore.currentProjectId
      const saveResult = await window.silly.db.character.save(plain)
      saveResults.push({ name: char.name, saveResult })
    } catch (e) {
      saveResults.push({ name: char.name, error: e.message })
    }
  }

  // 等待并查询
  await new Promise(r => setTimeout(r, 2000))
  const chars = await window.silly.db.character.list()

  return JSON.stringify({
    previewCount: preview.length,
    charInfo,
    saveResults,
    finalCharCount: chars.length,
    finalChars: chars.map(c => ({ id: c.id, name: c.name, projectId: c.projectId })),
  }, null, 2)
})()
