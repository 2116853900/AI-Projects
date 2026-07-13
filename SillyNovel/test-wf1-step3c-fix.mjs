// 工作流一 步骤3c-fix: 手动深拷贝蒸馏结果后保存
(async () => {
  const result = { step: 3, name: '从文本蒸馏角色', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const characterStore = pinia._s.get('character')

    // 重新执行蒸馏（因为之前的 window.__distillResult 已被清理）
    const distillText = `林晚将镊子放下，摘下口罩。她看着解剖台上的无名女尸，眉头微蹙。"死因不是窒息。"她忽然开口，声音冷静得像在播报天气预报。"颈部勒痕是死后造成的。凶手在掩饰什么。"助手小陈递过报告："林医生，家属认领了，说死者生前有抑郁症。"林晚冷笑一声："抑郁症不会让人在死后再被绳子勒一次。"`

    // 直接调用 IPC 蒸馏（绕过 store 的 reactive 包装）
    const rawResult = await window.silly.character.distill(distillText)
    const preview = rawResult?.characters || []
    result.stages.previewCount = preview.length
    result.stages.previewNames = preview.map(c => c.name)

    if (preview.length === 0) {
      result.details = '蒸馏未返回角色'
      return JSON.stringify(result)
    }

    // 深拷贝去除任何 reactive 代理，然后逐个保存
    let saved = 0
    for (const char of preview) {
      try {
        const plain = JSON.parse(JSON.stringify(char))
        await window.silly.db.character.save(plain)
        saved++
      } catch (e) {
        result.stages.saveError = (result.stages.saveError || '') + `${char.name}: ${e.message}; `
      }
    }
    result.stages.savedCount = saved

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
    result.passed = chars.length >= 2 && has林晚 && has小陈
    result.details = `蒸馏 ${preview.length} 个角色（${preview.map(c=>c.name).join(', ')}），保存 ${saved} 个。角色库现有 ${chars.length} 个。林晚=${has林晚}, 小陈=${has小陈}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }
  return JSON.stringify(result)
})()
