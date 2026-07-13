// 任务一步骤 1: 新建项目"暗夜追踪"
(async () => {
  const result = await window.silly.project.create({ name: '暗夜追踪', targetWords: 8000 })
  return { createResult: result }
})()
