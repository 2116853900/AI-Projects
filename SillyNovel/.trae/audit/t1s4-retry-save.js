// 任务一步骤 4(重试): 批量保存角色 — 用 JSON 序列化去除响应式代理
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const character = pinia._s.get('character')

  const projectId = 'dda44eb3-64e0-4c2a-b3d9-cca9cf70c45a'

  try {
    // 获取 previewCharacters 的纯对象副本
    const previewChars = JSON.parse(JSON.stringify(character.distillState?.previewCharacters || []))
    const previewIds = previewChars.map(c => c.id)

    // 直接通过 IPC 保存每个角色
    let savedCount = 0
    for (const char of previewChars) {
      try {
        // 确保 projectId 设置
        char.projectId = projectId
        await window.silly.db.character.save(char)
        savedCount++
      } catch (e) {
        // 尝试其他保存方式
        try {
          await window.silly.character.save(char)
          savedCount++
        } catch (e2) {
          // 忽略
        }
      }
    }

    await character.loadCharacters(projectId)

    return {
      success: savedCount > 0,
      savedCount,
      totalCharacters: character.characters.length,
      characterNames: character.characters.map(c => c.name),
      error: savedCount === 0 ? '保存失败' : null,
    }
  } catch (e) {
    return { success: false, error: e.message, stack: e.stack?.substring(0, 500) }
  }
})()
