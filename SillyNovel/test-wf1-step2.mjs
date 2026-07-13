// 工作流一 步骤2: 保存 API 设置并验证
(async () => {
  const result = { step: 2, name: '保存 API 设置', passed: false, details: '' }

  try {
    // 确保在设置页面
    if (!location.hash.includes('settings')) {
      const settingsBtn = document.querySelector('[title="设置"]')
      if (settingsBtn) settingsBtn.click()
      await new Promise(r => setTimeout(r, 1500))
    }

    // 读取当前输入值（NaiveUI input 元素）
    const inputs = document.querySelectorAll('.n-input__input-el')
    const endpoint = inputs[0]?.value
    const apiKey = inputs[1]?.value
    const model = inputs[2]?.value

    result.configValues = {
      endpoint,
      apiKey: apiKey ? apiKey.slice(0, 10) + '...' : null,
      model
    }

    // 点击"保存设置"按钮
    const saveBtn = Array.from(document.querySelectorAll('button'))
      .find(b => b.textContent?.trim() === '保存设置')
    if (!saveBtn) {
      result.details = '找不到保存设置按钮'
      return JSON.stringify(result)
    }
    saveBtn.click()

    // 等待保存完成
    await new Promise(r => setTimeout(r, 2000))

    // 通过 IPC 验证设置是否保存成功（使用 settings.get 而非 getAll）
    const apiConfig = await window.silly.settings.get('apiConfig')

    result.passed = !!(apiConfig && apiConfig.endpoint === endpoint
                      && apiConfig.model === model && apiConfig.apiKey)
    result.details = `保存后读取: endpoint=${apiConfig?.endpoint}, model=${apiConfig?.model}, apiKey存在=${!!apiConfig?.apiKey}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }

  return JSON.stringify(result)
})()
