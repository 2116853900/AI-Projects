// 清空当前项目所有遗留角色卡
(async () => {
  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  const characterStore = pinia._s.get('character')
  const chars = characterStore?.characters || []
  const ids = chars.map(c => c.id)

  let deleted = 0
  let failed = 0
  for (const id of ids) {
    try {
      await window.silly.db.character.delete(id)
      deleted++
    } catch (e) {
      failed++
    }
  }
  await characterStore.loadCharacters()

  return JSON.stringify({
    totalBefore: chars.length,
    deleted,
    failed,
    totalAfter: characterStore.characters.length,
  })
})()
