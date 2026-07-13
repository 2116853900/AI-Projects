// 工作流一 步骤12: {{char:林晚}} 占位符续写
(async () => {
  const result = { step: 12, name: '占位符续写', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const writingStore = pinia._s.get('writing')

    // 1. 记录原始内容长度
    const originalContent = writingStore.editorContent || ''
    result.stages.originalLength = originalContent.length

    // 2. 在文末添加 {{char:林晚}} 占位符
    const placeholder = '{{char:林晚}}'
    const newContent = originalContent + '\n\n' + placeholder
    writingStore.setEditorContent(newContent)
    result.stages.placeholderAdded = true
    result.stages.contentWithPlaceholder = writingStore.editorContent.slice(-50)

    // 3. 调用续写（包含占位符的上下文）
    result.stages.continueStart = true
    const generatedText = await writingStore.continueWriting()
    result.stages.generatedLength = generatedText?.length || 0
    result.stages.generatedPreview = (generatedText || '').slice(0, 150)

    // 4. 检查生成后的编辑器内容
    const finalContent = writingStore.editorContent || ''
    result.stages.finalLength = finalContent.length

    // 5. 验证：生成内容中不保留 {{char:林晚}} 占位符
    const placeholderInGenerated = generatedText?.includes(placeholder) || false
    const placeholderInFinal = finalContent.includes(placeholder)
    result.stages.placeholderInGenerated = placeholderInGenerated
    result.stages.placeholderInFinal = placeholderInFinal

    // 6. 验证：生成内容包含"林晚"（占位符被正确展开为角色出场描写）
    const hasLinWan = (generatedText || '').includes('林晚')
    result.stages.hasLinWan = hasLinWan

    result.passed = !!(
      generatedText && generatedText.length > 0
      && !placeholderInGenerated
      && !placeholderInFinal
      && hasLinWan
    )
    result.details = `生成 ${generatedText?.length || 0} 字符, 占位符已清除=${!placeholderInFinal}, 包含"林晚"=${hasLinWan}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }
  return JSON.stringify(result)
})()
