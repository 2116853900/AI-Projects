// 直接查询 style:list IPC
(async () => {
  const result = await window.silly.style.list()
  return JSON.stringify({
    count: result?.length || 0,
    cards: (result || []).map(c => ({ id: c.id?.slice(0, 12), name: c.name, projectId: c.projectId })),
  }, null, 2)
})()
