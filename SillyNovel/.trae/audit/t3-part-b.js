// 任务三 Part B：步骤 5-10（剧场推演 + 日志，带超时）
(async () => {
  const results = { task: 3, part: 'B', steps: {} }

  const getStore = (name) => {
    const app = document.querySelector('#app').__vue_app__
    return app.config.globalProperties.$pinia._s.get(name)
  }

  // 带超时的 Promise 包装
  const withTimeout = (promise, ms, label) => {
    return Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error(`超时 ${ms}ms: ${label}`)), ms)),
    ])
  }

  try {
    const writing = getStore('writing')
    const character = getStore('character')
    const worldbook = getStore('worldbook')
    const theater = getStore('theater')

    // 步骤 5：推演模式连续 3 条上帝指令
    try {
      const instructions = [
        '会议室门被推开，一个陌生人走了进来',
        '陌生人自称是十年前失踪案的证人',
        '证人突然倒地，众人发现他背部有血迹',
      ]
      const deductionResults = []
      for (const inst of instructions) {
        const beforeMsgs = (theater.messages || []).length
        try {
          await withTimeout(theater.sendMessage(inst), 30000, `sendMessage: ${inst.slice(0,10)}`)
          const afterMsgs = (theater.messages || []).length
          deductionResults.push({
            instruction: inst,
            success: afterMsgs > beforeMsgs,
            addedMessages: afterMsgs - beforeMsgs,
          })
        } catch (e) {
          deductionResults.push({
            instruction: inst,
            success: false,
            error: e.message,
          })
        }
      }
      const successCount = deductionResults.filter(r => r.success).length
      results.steps.s5 = {
        ok: successCount === 3,
        successCount,
        details: deductionResults,
      }
    } catch (e) {
      results.steps.s5 = { ok: false, error: e.message }
    }

    // 步骤 6：每次推演后插入正文
    try {
      const beforeLen = writing.editorContent.length
      let insertedCount = 0
      const errors = []
      for (let i = 0; i < 3; i++) {
        try {
          await withTimeout(theater.insertToEditor(), 10000, `insertToEditor ${i+1}`)
          insertedCount++
        } catch (e) {
          errors.push(e.message)
        }
      }
      const afterLen = writing.editorContent.length
      results.steps.s6 = {
        ok: insertedCount === 3 && afterLen > beforeLen,
        insertedCount,
        beforeLen,
        afterLen,
        errors: errors.slice(0, 3),
      }
    } catch (e) {
      results.steps.s6 = { ok: false, error: e.message }
    }

    // 步骤 7：检查正文连续性
    try {
      const content = writing.editorContent
      const len = content.length
      const hasContent = len > 400
      const noGarbled = !content.includes('undefined') && !content.includes('[object Object]')
      results.steps.s7 = {
        ok: hasContent && noGarbled,
        contentLen: len,
        preview: content.slice(-200),
      }
    } catch (e) {
      results.steps.s7 = { ok: false, error: e.message }
    }

    // 步骤 8：世界书注入记录
    try {
      const triggered = worldbook.triggeredEntries || []
      results.steps.s8 = {
        ok: triggered.length > 0,
        triggeredCount: triggered.length,
        triggeredTitles: Array.isArray(triggered) ? triggered.map(e => e.title || e).slice(0, 5) : [],
        note: triggered.length === 0 ? '未观察到注入记录' : '有触发记录',
      }
    } catch (e) {
      results.steps.s8 = { ok: false, error: e.message }
    }

    // 步骤 9：导出错误报告
    try {
      const exportResult = await withTimeout(
        window.silly.export.errorReport(),
        30000,
        'export.errorReport'
      )
      results.steps.s9 = {
        ok: !!exportResult && (!!exportResult.path || !!exportResult.success || !!exportResult.zipPath),
        result: exportResult ? JSON.stringify(exportResult).slice(0, 300) : null,
      }
    } catch (e) {
      results.steps.s9 = { ok: false, error: e.message }
    }

    // 步骤 10：检查日志内容
    try {
      const userDataPath = await window.silly.app.getUserDataPath()
      let logContent = ''
      // 尝试多种日志路径
      const logPaths = [
        `${userDataPath}/logs/main.log`,
        `${userDataPath}/logs/app.log`,
        `${userDataPath}/main.log`,
      ]
      for (const p of logPaths) {
        try {
          logContent = await window.silly.fs?.readFile?.(p) || ''
          if (logContent) break
        } catch (e) {}
      }
      const checks = {
        apiCall: /api|API|callStream|deepseek/i.test(logContent),
        distill: /distill|蒸馏/i.test(logContent),
        worldbookInject: /worldbook|世界书|inject/i.test(logContent),
        dbWrite: /db|database|save|INSERT|UPDATE/i.test(logContent),
      }
      const passCount = Object.values(checks).filter(Boolean).length
      results.steps.s10 = {
        ok: passCount >= 3,
        checks,
        logLen: logContent.length,
        logPreview: logContent ? logContent.slice(-300) : '(空)',
        userDataPath,
      }
    } catch (e) {
      results.steps.s10 = { ok: false, error: e.message }
    }

    return results
  } catch (e) {
    return { fatal: e.message, stack: e.stack }
  }
})()
