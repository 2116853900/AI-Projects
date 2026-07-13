// 任务一步骤 4(修复): 用正确格式保存角色
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const character = pinia._s.get('character')

  const projectId = 'dda44eb3-64e0-4c2a-b3d9-cca9cf70c45a'
  const previews = JSON.parse(JSON.stringify(character.distillState?.previewCharacters || []))

  let savedCount = 0
  const errors = []

  for (const char of previews) {
    try {
      const now = Date.now()
      const charData = {
        id: `char-${now}-${Math.random().toString(36).slice(2, 8)}`,
        projectId: projectId,
        name: char.name,
        role: char.role || '',
        avatarText: char.avatarText || char.name?.charAt(0) || '?',
        keywords: char.keywords || [],
        tags: char.tags || [],
        fieldGroups: char.fieldGroups || [],
        isDeleted: 0,
        createdAt: now,
        updatedAt: now,
      }
      await window.silly.db.character.save(charData)
      savedCount++
      // 短暂延迟确保 ID 唯一
      await new Promise(r => setTimeout(r, 10))
    } catch (e) {
      errors.push({ name: char.name, error: e.message })
    }
  }

  // 重新加载角色
  await character.loadCharacters(projectId)

  return {
    success: savedCount > 0,
    savedCount,
    totalCharacters: character.characters.length,
    characterNames: character.characters.map(c => c.name),
    errors,
  }
})()
