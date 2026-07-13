// 工作流一 步骤11: 生成 3 个分支
(async () => {
  const result = { step: 11, name: '生成3个分支', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const writingStore = pinia._s.get('writing')

    // 获取当前编辑器内容作为续写上下文
    const content = writingStore.editorContent || ''
    if (!content) {
      result.details = '编辑器内容为空'
      return JSON.stringify(result)
    }
    result.stages.contentLength = content.length
    result.stages.contentTail = content.slice(-100)

    // 调用 generateBranches 生成 3 个分支
    result.stages.branchStart = true
    const branches = await writingStore.generateBranches(content)
    result.stages.branchCount = branches?.length || 0
    result.stages.storeBranchCount = writingStore.branches?.length || 0

    // 记录每个分支的预览
    if (branches && branches.length > 0) {
      result.stages.branches = branches.map((b, i) => ({
        index: i,
        id: b.id,
        title: b.title,
        contentLength: b.content?.length || 0,
        contentPreview: (b.content || '').slice(0, 80),
      }))
    }

    // 验证：生成了 3 个分支，内容不为空，方向各不相同
    const allNotEmpty = branches?.every(b => b.content && b.content.length > 0) || false
    const allDifferent = branches?.length >= 3
      ? branches[0].content !== branches[1].content
        && branches[1].content !== branches[2].content
        && branches[0].content !== branches[2].content
      : false

    result.passed = !!(branches && branches.length >= 3 && allNotEmpty && allDifferent)
    result.details = `生成 ${branches?.length || 0} 个分支, 全部非空=${allNotEmpty}, 内容各不相同=${allDifferent}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }
  return JSON.stringify(result)
})()
