// 工作流一 步骤6: 手动创建世界书条目"码头仓库"
(async () => {
  const result = { step: 6, name: '手动创建世界书条目', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const worldbookStore = pinia._s.get('worldbook')
    const writingStore = pinia._s.get('writing')

    // 通过 store 创建新条目
    const createResult = await worldbookStore.createEntry({
      title: '码头仓库',
      projectId: writingStore.currentProjectId,
      priority: 'p1',
    })

    if (!createResult) {
      result.details = 'createEntry 返回空'
      return JSON.stringify(result)
    }

    // 获取新创建的条目 ID
    const newEntryId = worldbookStore.currentEntryId
    result.stages.newEntryId = newEntryId

    // 找到新条目并更新内容
    await worldbookStore.loadEntries()
    const entries = worldbookStore.entries || []
    const newEntry = entries.find(e => e.id === newEntryId)

    if (!newEntry) {
      result.details = '找不到新创建的条目'
      return JSON.stringify(result)
    }

    // 更新条目内容
    newEntry.title = '码头仓库'
    newEntry.content = '废弃的码头仓库，铁锈味弥漫，灯光昏暗'
    newEntry.keywords = ['仓库', '码头']
    newEntry.groupLabel = '地点'

    await worldbookStore.saveEntry(newEntry)

    // 等待保存完成
    await new Promise(r => setTimeout(r, 1000))

    // 验证条目已保存
    await worldbookStore.loadEntries()
    const updatedEntries = worldbookStore.entries || []
    const saved = updatedEntries.find(e => e.id === newEntryId)

    result.stages.savedTitle = saved?.title
    result.stages.savedContent = saved?.content?.slice(0, 50)
    result.stages.savedKeywords = saved?.keywords
    result.stages.savedGroupLabel = saved?.groupLabel

    result.passed = !!(saved && saved.title === '码头仓库'
                      && saved.content?.includes('铁锈味')
                      && (saved.keywords || []).includes('仓库')
                      && (saved.keywords || []).includes('码头'))
    result.details = `条目已保存: title=${saved?.title}, keywords=${JSON.stringify(saved?.keywords)}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }
  return JSON.stringify(result)
})()
