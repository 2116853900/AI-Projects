// 工作流一 步骤5: 检查世界书房自动生成的条目
(async () => {
  const result = { step: 5, name: '检查世界书自动生成条目', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const worldbookStore = pinia._s.get('worldbook')

    // 进入世界书房
    const wbBtn = document.querySelector('[title="世界书房"]')
    if (wbBtn) {
      wbBtn.click()
      await new Promise(r => setTimeout(r, 1500))
    }

    // 加载世界书条目
    await worldbookStore.loadEntries()
    const entries = worldbookStore.entries || []

    result.stages.entryCount = entries.length
    result.stages.entries = entries.map(e => ({
      id: e.id?.slice(0, 20),
      title: e.title,
      keywords: e.keywords,
      groupLabel: e.groupLabel,
      priority: e.priority,
    }))

    // 检查是否有林晚/小陈相关条目
    const has林晚 = entries.some(e => e.title?.includes('林晚') || (e.keywords || '').includes('林晚'))
    const has小陈 = entries.some(e => e.title?.includes('小陈') || (e.keywords || '').includes('小陈'))

    result.passed = entries.length >= 2 && (has林晚 || has小陈)
    result.details = `世界书 ${entries.length} 条目。林晚相关=${has林晚}, 小陈相关=${has小陈}`
  } catch (e) {
    result.details = '异常: ' + e.message
  }
  return JSON.stringify(result)
})()
