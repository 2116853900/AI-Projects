// 测试 LLM API 可用性
(async () => {
  try {
    const result = await window.silly.ai.call({
      type: 'continue-write',
      input: {
        text: '测试',
        context: '',
        projectId: 'dda44eb3-64e0-4c2a-b3d9-cca9cf70c45a',
      },
    })
    return {
      success: result.success,
      hasText: !!result.text,
      textPreview: (result.text || '').substring(0, 200),
      error: result.error,
    }
  } catch (e) {
    return { error: e.message, stack: e.stack?.substring(0, 500) }
  }
})()
