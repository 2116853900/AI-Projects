// 直接查询 DB 检查角色保存情况
(async () => {
  // 1. 通过 IPC 查询角色列表
  const chars = await window.silly.db.character.list()

  // 2. 查询所有项目
  const projects = await window.silly.db.project.list()

  // 3. 检查蒸馏返回的角色结构（再次蒸馏获取）
  // 跳过蒸馏，直接检查 DB

  return JSON.stringify({
    charCount: chars.length,
    chars: chars.map(c => ({
      id: c.id,
      name: c.name,
      projectId: c.projectId,
      role: c.role,
      isDeleted: c.isDeleted,
    })),
    projectCount: projects.length,
    projects: projects.map(p => ({ id: p.id, name: p.name })),
  }, null, 2)
})()
