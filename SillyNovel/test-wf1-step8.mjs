// 工作流一 步骤8: 写作编辑器输入开头
(async () => {
  const result = { step: 8, name: '写作编辑器输入开头', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const writingStore = pinia._s.get('writing')

    // 切换到写作编辑器
    const writerBtn = document.querySelector('[title="写作编辑器"]')
    if (writerBtn) {
      writerBtn.click()
      await new Promise(r => setTimeout(r, 1500))
    }
    result.stages.hash = location.hash

    // 设置编辑器内容
    const content = '午夜。码头仓库。林晚蹲下身，用手电筒照向地面。一道暗红色的拖痕延伸向阴影深处。'
    writingStore.setEditorContent(content)

    // 等待内容更新和字数计算
    await new Promise(r => setTimeout(r, 2000))

    // 验证内容已设置
    const currentContent = writingStore.editorContent
    const wordCount = writingStore.wordCount

    result.stages.contentLength = currentContent?.length || 0
    result.stages.wordCount = wordCount
    result.stages.contentPreview = currentContent?.slice(0, 50)

    result.passed = !!(currentContent && currentContent.includes('林晚') && currentContent.includes('码头仓库') && wordCount > 0)
    result.details = `内容已设置: ${currentContent?.length || 0} 字符, wordCount=${wordCount}`
  } catch (e) {
    result.details = '异常: ' + e.message
  }
  return JSON.stringify(result)
})()
