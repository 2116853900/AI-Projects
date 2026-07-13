// 任务一步骤 4-6: 批量保存 + 检查世界书 + 创建条目
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const character = pinia._s.get('character')
  const worldbook = pinia._s.get('worldbook')
  const writing = pinia._s.get('writing')

  const projectId = 'dda44eb3-64e0-4c2a-b3d9-cca9cf70c45a'
  const results = { steps: {} }

  // === 步骤 4: 批量保存角色 ===
  try {
    const previewIds = (character.distillState?.previewCharacters || []).map(c => c.id)
    await character.saveDistillResults(previewIds)
    await character.loadCharacters(projectId)
    results.steps.s4 = {
      success: true,
      savedCount: previewIds.length,
      totalCharacters: character.characters.length,
      characterNames: character.characters.map(c => c.name),
    }
  } catch (e) {
    results.steps.s4 = { success: false, error: e.message }
  }

  // === 步骤 5: 检查世界书自动生成 ===
  try {
    await worldbook.loadEntries(projectId)
    const entries = worldbook.entries
    results.steps.s5 = {
      success: true,
      entryCount: entries.length,
      entries: entries.map(e => ({
        id: e.id,
        title: e.title,
        keywords: e.keywords,
        contentPreview: (e.content || '').substring(0, 80),
      })),
    }
  } catch (e) {
    results.steps.s5 = { success: false, error: e.message }
  }

  // === 步骤 6: 手动创建世界书条目 ===
  try {
    const now = Date.now()
    const newEntry = {
      id: `wb-manual-${now}`,
      projectId: projectId,
      title: '码头仓库',
      content: '废弃的仓库，铁锈味弥漫，灯光昏暗',
      keywords: ['仓库', '码头'],
      priority: 'p1',
      injectPos: 'system',
      scope: 'global',
      createdAt: now,
      updatedAt: now,
    }
    await worldbook.saveEntry(newEntry)
    await worldbook.loadEntries(projectId)
    const found = worldbook.entries.find(e => e.title === '码头仓库')
    results.steps.s6 = {
      success: !!found,
      entryFound: !!found,
      totalEntries: worldbook.entries.length,
    }
  } catch (e) {
    results.steps.s6 = { success: false, error: e.message }
  }

  return results
})()
