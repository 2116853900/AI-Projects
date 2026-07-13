// 工作流一 步骤3: 从文本蒸馏角色
// 流程: 设置剪贴板 → 点击"一键蒸馏"按钮 → 等待 LLM 蒸馏完成 → 点击"导入选中" → 验证角色卡
(async () => {
  const result = { step: 3, name: '从文本蒸馏角色', passed: false, details: '', stages: {} }

  try {
    // 蒸馏文本（步骤3 要求的林晚法医段落）
    const distillText = `林晚将镊子放下，摘下口罩。她看着解剖台上的无名女尸，眉头微蹙。"死因不是窒息。"她忽然开口，声音冷静得像在播报天气预报。"颈部勒痕是死后造成的。凶手在掩饰什么。"助手小陈递过报告："林医生，家属认领了，说死者生前有抑郁症。"林晚冷笑一声："抑郁症不会让人在死后再被绳子勒一次。"`

    // 步骤 3.1: 设置剪贴板
    await navigator.clipboard.writeText(distillText)
    result.stages.clipboard = 'ok'

    // 步骤 3.2: 确保在角色工坊页面
    if (!location.hash.includes('characters')) {
      const charsBtn = document.querySelector('[title="角色工坊"]')
      if (charsBtn) charsBtn.click()
      await new Promise(r => setTimeout(r, 1500))
    }
    result.stages.navigate = location.hash

    // 步骤 3.3: 点击"一键蒸馏"按钮
    const distillBtn = Array.from(document.querySelectorAll('button'))
      .find(b => b.textContent?.includes('一键蒸馏'))
    if (!distillBtn) {
      result.details = '找不到"一键蒸馏"按钮'
      return JSON.stringify(result)
    }
    distillBtn.click()
    result.stages.clicked = 'ok'

    // 步骤 3.4: 等待蒸馏对话框出现（最长 90 秒，LLM 调用）
    let dialogFound = false
    const startTime = Date.now()
    while (Date.now() - startTime < 90000) {
      await new Promise(r => setTimeout(r, 2000))
      // 检查 NaiveUI 对话框是否出现（标题"蒸馏完成"）
      const dialogTitle = Array.from(document.querySelectorAll('.n-dialog-title, .n-modal__title'))
        .find(el => el.textContent?.includes('蒸馏完成'))
      if (dialogTitle) {
        dialogFound = true
        break
      }
      // 检查是否有错误消息
      const errorMsg = Array.from(document.querySelectorAll('.n-message'))
        .find(el => el.textContent?.includes('蒸馏失败') || el.textContent?.includes('错误'))
      if (errorMsg) {
        result.details = '蒸馏失败: ' + errorMsg.textContent
        result.stages.elapsed = Date.now() - startTime
        return JSON.stringify(result)
      }
    }
    result.stages.dialogFound = dialogFound
    result.stages.elapsed = Date.now() - startTime

    if (!dialogFound) {
      result.details = '90 秒内未出现蒸馏完成对话框'
      return JSON.stringify(result)
    }

    // 步骤 3.5: 读取对话框中的角色卡预览
    const dialogBody = document.querySelector('.n-dialog__content, .n-modal__content, .n-dialog-content')
    const charNames = []
    if (dialogBody) {
      // 角色名在 div 中（font-weight: 600）
      const nameEls = dialogBody.querySelectorAll('div[style*="font-weight: 600"]')
      nameEls.forEach(el => {
        const name = el.textContent?.trim()
        if (name) charNames.push(name)
      })
    }
    result.stages.previewNames = charNames

    // 步骤 3.6: 点击"导入选中"按钮
    const importBtn = Array.from(document.querySelectorAll('button'))
      .find(b => b.textContent?.includes('导入选中'))
    if (!importBtn) {
      result.details = '找不到"导入选中"按钮'
      return JSON.stringify(result)
    }
    importBtn.click()

    // 等待保存完成
    await new Promise(r => setTimeout(r, 3000))

    // 步骤 3.7: 验证角色库中是否出现林晚、小陈
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const characterStore = pinia._s.get('character')
    await characterStore.loadCharacters()
    const chars = characterStore.characters || []
    const names = chars.map(c => c.name)
    const has林晚 = names.some(n => n === '林晚')
    const has小陈 = names.some(n => n === '小陈')

    result.stages.savedCharCount = chars.length
    result.stages.savedNames = names
    result.passed = chars.length >= 2 && has林晚 && has小陈
    result.details = `蒸馏保存 ${chars.length} 个角色: ${names.join(', ')}。林晚=${has林晚}, 小陈=${has小陈}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }

  return JSON.stringify(result)
})()
