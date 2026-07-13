// 检查 character IPC API
(async () => {
  const dbChar = window.silly.db.character
  const charApi = window.silly.character

  return {
    dbCharacter: dbChar ? Object.keys(dbChar) : null,
    characterApi: charApi ? Object.keys(charApi) : null,
  }
})()
