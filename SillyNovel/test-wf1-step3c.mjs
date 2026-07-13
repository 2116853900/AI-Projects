// 工作流一 步骤3c: 保存蒸馏结果并验证
(async () => {
  const result = { step: 3, name: '从文本蒸馏角色', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const characterStore = pinia._s.get('character')

    // 步骤 3.1: 蒸馏结果摘要
    const preview = window.__distillResult || []
    result.stages.previewCount = preview.length
    result.stages.previewNames = preview.map(c => c.name)
    result.stages.previewSummaries = preview.map(c => {
      const persona = c.coreSetting || c.background || c.keywords?.join('/') || ''
      return { name: c.name, role: c.role, persona: (persona || '').slice(0, 80) }
    })
    result.stages.elapsedMs = window.__distillStartTime ? Date.now() - window.__distillStartTime : 0

    // 步骤 3.2: 保存所有蒸馏结果（模拟点击"导入选中"）
    const ids = preview.map(c => c.id)
    await characterStore.saveDistillResults(ids)
    result.stages.savedIds = ids

    // 等待保存完成
    await new Promise(r => setTimeout(r, 2000))

    // 步骤 3.3: 验证角色库
    await characterStore.loadCharacters()
    const chars = characterStore.characters || []
    const names = chars.map(c => c.name)
    const has林晚 = names.some(n => n === '林晚')
    const has小陈 = names.some(n => n === '小陈')

    result.stages.savedCharCount = chars.length
    result.stages.savedNames = names
    result.passed = chars.length >= 2 && has林晚 && has小陈
    result.details = `蒸馏 ${preview.length} 个角色（${preview.map(c=>c.name).join(', ')}），保存后角色库 ${chars.length} 个。林晚=${has林晚}, 小陈=${has小陈}`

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
