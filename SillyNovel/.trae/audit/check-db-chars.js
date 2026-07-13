// 检查 DB 中的角色数据
(async () => {
  const projectId = 'dda44eb3-64e0-4c2a-b3d9-cca9cf70c45a'

  // 尝试不同方式查询角色
  let chars1 = []
  try { chars1 = await window.silly.db.character.list(projectId) } catch(e) {}

  let chars2 = []
  try { chars2 = await window.silly.db.character.list() } catch(e) {}

  let chars3 = []
  try { chars3 = await window.silly.db.character.list('default-project') } catch(e) {}

  return {
    byProjectId: { count: chars1?.length || 0, names: (chars1||[]).map(c=>c.name) },
    all: { count: chars2?.length || 0, names: (chars2||[]).map(c=>({name:c.name, projectId:c.projectId})) },
    defaultProject: { count: chars3?.length || 0, names: (chars3||[]).map(c=>c.name) },
  }
})()
