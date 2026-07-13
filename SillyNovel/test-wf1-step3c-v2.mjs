// 工作流一 步骤3c-v2: 通过修复后的 saveDistillResults 保存蒸馏结果
(async () => {
  const result = { step: 3, name: '从文本蒸馏角色', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const characterStore = pinia._s.get('character')

    // 获取蒸馏结果（已在 window.__distillResult）
    const preview = window.__distillResult || []
    result.stages.previewCount = preview.length
    result.stages.previewNames = preview.map(c => c.name)
    result.stages.previewIds = preview.map(c => c.id)  // 验证 id 是否已生成
    result.stages.previewHasId = preview.every(c => !!c.id)
    result.stages.elapsedMs = window.__distillStartTime ? Date.now() - window.__distillStartTime : 0

    // 通过修复后的 saveDistillResults 保存（会自动设置 projectId 并深拷贝）
    const ids = preview.map(c => c.id)
    await characterStore.saveDistillResults(ids)
    result.stages.savedIds = ids

    // 等待保存完成
    await new Promise(r => setTimeout(r, 2000))

    // 验证角色库
    await characterStore.loadCharacters()
    const chars = characterStore.characters || []
    const names = chars.map(c => c.name)
    const has林晚 = names.some(n => n === '林晚')
    const has小陈 = names.some(n => n === '小陈')

    result.stages.savedCharCount = chars.length
    result.stages.savedNames = names
    result.stages.savedProjectIds = chars.map(c => c.projectId)
    result.passed = chars.length >= 2 && has林晚 && has小陈
    result.details = `蒸馏 ${preview.length} 个角色（id 已生成: ${result.stages.previewHasId}），保存后角色库 ${chars.length} 个。林晚=${has林晚}, 小陈=${has小陈}`

    // 清理 window 上的临时变量
    delete window.__distillPromise
    delete window.__distillResult
    delete window.__distillDone
    delete window.__distillError
    delete window.__distillStartTime
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }
  return JSON.stringify(result)
})()
