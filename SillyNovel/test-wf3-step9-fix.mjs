// 工作流三 步骤9修复: 正确提取 userDataPath
(async () => {
  const result = { step: 9, name: '导出错误报告', passed: false, details: '', stages: {} }
  try {
    // 获取用户数据路径（返回 { success, path }）
    const userDataResult = await window.silly.app.getUserDataPath()
    const userDataPath = userDataResult?.path || userDataResult?.data?.path || 'C:\\Users\\heor\\AppData\\Roaming\\sillynovel'
    result.stages.userDataPath = userDataPath

    // 指定输出文件路径（跳过保存对话框）
    const outputPath = userDataPath + '\\error-report-test.zip'
    result.stages.outputPath = outputPath

    const reportResult = await window.silly.export.errorReport({
      filePath: outputPath,
      includeLogs: true,
    }).catch(e => ({ success: false, error: e.message }))

    result.stages.reportSuccess = reportResult?.success
    result.stages.reportPath = reportResult?.filePath || reportResult?.path || outputPath
    result.stages.reportError = reportResult?.error

    result.passed = !!(reportResult?.success || reportResult?.filePath)
    result.details = `导出=${reportResult?.success}, 路径=${result.stages.reportPath || 'N/A'}, 错误=${reportResult?.error || '无'}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }
  return JSON.stringify(result)
})()
