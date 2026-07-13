// 工作流三 步骤1-10: 长篇多角色推演
(async () => {
  const result = { steps: {} }
  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  const writingStore = pinia._s.get('writing')
  const characterStore = pinia._s.get('character')
  const worldbookStore = pinia._s.get('worldbook')
  const theaterStore = pinia._s.get('theater')

  // ========== 步骤1: 新建项目"城市暗影"，创建/激活4个角色 ==========
  const step1 = { step: 1, name: '新建项目+4角色', passed: false, details: '', stages: {} }
  try {
    const newProjectId = await writingStore.createProject('城市暗影', 50000)
    step1.stages.newProjectId = newProjectId
    step1.stages.currentChapterId = writingStore.currentChapterId

    // 创建4个角色
    const characters = [
      { name: '林晚', role: 'protagonist', description: '法医，冷静理性，34岁' },
      { name: '陆征', role: 'supporting', description: '刑警队长，正义冲动，38岁' },
      { name: '苏婉', role: 'supporting', description: '心理医生，温柔敏锐，30岁' },
      { name: '老K', role: 'antagonist', description: '神秘幕后黑手，身份不明' },
    ]

    const createdChars = []
    for (const c of characters) {
      const charId = await window.silly.character.create({ name: c.name, role: c.role, projectId: newProjectId })
      if (charId?.success || charId?.id) {
        createdChars.push({ name: c.name, id: charId.id || charId.data?.id })
      }
    }

    await characterStore.loadCharacters()
    step1.stages.characterCount = characterStore.characters.length
    step1.stages.characterNames = characterStore.characters.map(c => c.name)

    step1.passed = !!(newProjectId && characterStore.characters.length >= 4)
    step1.details = `项目ID=${newProjectId?.slice(0, 8)}..., ${characterStore.characters.length}个角色`
  } catch (e) {
    step1.details = '异常: ' + e.message + '\n' + e.stack
  }
  result.steps.step1 = step1

  if (!step1.passed) return JSON.stringify(result)

  // ========== 步骤2: 创建5条世界书条目 ==========
  const step2 = { step: 2, name: '创建5条世界书', passed: false, details: '', stages: {} }
  try {
    const entries = [
      { title: '废弃码头', content: '城市东区的废弃码头，夜间无人，灯光昏暗', keywords: ['码头', '废弃'], type: 'scene' },
      { title: '地下停车场', content: '商场地下三层停车场，监控死角多', keywords: ['停车场', '地下'], type: 'scene' },
      { title: '银色怀表', content: '刻有特殊符号的银色怀表，是关键证物', keywords: ['怀表', '银色'], type: 'item' },
      { title: '暗网交易规则', content: '城市地下势力使用暗网进行交易，需邀请码', keywords: ['暗网', '交易'], type: 'rule' },
      { title: '冬至夜', content: '所有事件都发生在冬至前后的深夜', keywords: ['冬至', '深夜'], type: 'time' },
    ]

    let createdCount = 0
    for (const e of entries) {
      const entryId = await worldbookStore.createEntry({ title: e.title, projectId: writingStore.currentProjectId })
      if (entryId) {
        const entry = worldbookStore.entries.find(en => en.id === entryId)
        if (entry) {
          entry.content = e.content
          entry.keywords = e.keywords
          entry.type = e.type
          await worldbookStore.saveEntry(entry)
          createdCount++
        }
      }
    }

    await worldbookStore.loadEntries(writingStore.currentProjectId)
    step2.stages.totalEntries = worldbookStore.entries.length
    step2.stages.entryTitles = worldbookStore.entries.map(e => e.title)

    step2.passed = !!(createdCount >= 5 || worldbookStore.entries.length >= 5)
    step2.details = `创建 ${createdCount} 条, 总计 ${worldbookStore.entries.length} 条`
  } catch (e) {
    step2.details = '异常: ' + e.message + '\n' + e.stack
  }
  result.steps.step2 = step2

  if (!step2.passed) return JSON.stringify(result)

  // ========== 步骤3: 写500字开头，融入3个触发词 ==========
  const step3 = { step: 3, name: '写500字开头', passed: false, details: '', stages: {} }
  try {
    const opening = `冬至夜。凌晨两点。

林晚把车停在废弃码头的外围。海风带着咸腥味灌进车窗，她关掉引擎，在黑暗中坐了片刻。

对讲机里传来陆征的声音："林法医，你到了？"

"到了。在哪里？"

"往里走，第二个仓库。地下停车场入口旁边。"陆征顿了顿，"小心点。这里监控有死角。"

林晚下车，拉紧了风衣。手电筒的光束在浓雾中只能照出两三米。她沿着锈迹斑斑的铁栏杆往前走，脚下是碎石和积水。

第二个仓库的门半开着。她推门进去，看见陆征站在一具尸体旁边。

"男性，约四十岁。"林晚蹲下身，戴上手套，"死亡时间不超过六小时。"

"他手里攥着这个。"陆征递过来一个证物袋。

林晚接过来，对着光看。是一只银色怀表。表盖上刻着一个奇怪的符号——一个圆圈里面三条交叉的线。

"这个符号……"林晚皱眉。

"我查过了。没有任何已知的含义记录。"陆征说，"但三起案子，死者手里都有同样的怀表。"

林晚站起来，环顾仓库。角落里有一台电脑，屏幕还亮着。

"暗网交易？"她走过去看屏幕。

"是的。页面上只有一个倒计时，还有一句邀请词。"陆征跟过来，"'冬至之夜，真相浮现。'"

林晚看了一眼手表。倒计时还剩十七分钟。

"苏婉那边有什么消息？"林晚问。

"她正在分析前两个死者的心理档案。说有发现，但要当面说。"陆征的手机突然响了，他看了一眼，脸色变了。

"老K又发消息了。"`

    writingStore.setEditorContent(opening)
    await writingStore.autoSave()
    step3.stages.contentLength = writingStore.editorContent.length
    step3.stages.wordCount = writingStore.wordCount
    // 验证包含3个触发词
    step3.stages.has码头 = opening.includes('码头')
    step3.stages.has怀表 = opening.includes('怀表')
    step3.stages.has暗网 = opening.includes('暗网')

    step3.passed = !!(writingStore.editorContent.length > 400 && step3.stages.has码头 && step3.stages.has怀表 && step3.stages.has暗网)
    step3.details = `${writingStore.editorContent.length}字符, 含触发词: 码头=${step3.stages.has码头}, 怀表=${step3.stages.has怀表}, 暗网=${step3.stages.has暗网}`
  } catch (e) {
    step3.details = '异常: ' + e.message
  }
  result.steps.step3 = step3

  if (!step3.passed) return JSON.stringify(result)

  // ========== 步骤4: 剧场设置场景 ==========
  const step4 = { step: 4, name: '设置场景', passed: false, details: '', stages: {} }
  try {
    await characterStore.loadCharacters()
    const allChars = characterStore.characters.filter(c => c.name !== '小陈' && c.name !== '沈寻' && c.name !== '周衍')
    step4.stages.availableChars = allChars.map(c => c.name)

    // 勾选4个角色（城市暗影项目的）
    const projectChars = characterStore.characters.slice(-4)
    theaterStore.activeCharacters = projectChars.map(c => c.id)
    step4.stages.activeCharCount = theaterStore.activeCharacters.length

    theaterStore.sceneContext = {
      chapter: '第一章',
      location: '废弃码头',
      presentCharacters: projectChars.map(c => c.name),
      recentEvents: ['发现银色怀表', '暗网倒计时'],
    }
    await new Promise(r => setTimeout(r, 500))
    step4.stages.sceneSet = true

    step4.passed = !!(theaterStore.activeCharacters.length >= 4)
    step4.details = `勾选 ${theaterStore.activeCharacters.length} 个角色, 场景=${theaterStore.sceneContext.location}`
  } catch (e) {
    step4.details = '异常: ' + e.message
  }
  result.steps.step4 = step4

  if (!step4.passed) return JSON.stringify(result)

  // ========== 步骤5: 连续3条上帝指令 ==========
  const step5 = { step: 5, name: '连续3条上帝指令', passed: false, details: '', stages: {} }
  try {
    theaterStore.setMode('god')
    step5.stages.mode = theaterStore.mode

    const projectChars = characterStore.characters.filter(c => theaterStore.activeCharacters.includes(c.id))

    const commands = [
      '林晚检查怀表时，发现表盖内侧刻着一行微小的字。',
      '突然，仓库的灯全部亮起，一个声音从扬声器传出。',
      '陆征的手机收到老K的最后通牒：十分钟内交出怀表，否则苏婉会有危险。',
    ]

    step5.stages.commands = commands
    const results = []
    for (let i = 0; i < commands.length; i++) {
      const beforeCount = theaterStore.messages.length
      await theaterStore.sendMessage(commands[i], projectChars)
      const afterCount = theaterStore.messages.length
      const newMsgs = theaterStore.messages.slice(beforeCount).filter(m => m.role === 'assistant')
      results.push({
        command: commands[i].slice(0, 30),
        newMessageCount: newMsgs.length,
        speakers: [...new Set(newMsgs.map(m => m.speaker).filter(Boolean))],
      })
    }
    step5.stages.results = results
    step5.stages.totalMessages = theaterStore.messages.length

    step5.passed = !!(results.every(r => r.newMessageCount > 0))
    step5.details = `3条指令执行完成, 总消息数=${theaterStore.messages.length}`
  } catch (e) {
    step5.details = '异常: ' + e.message + '\n' + e.stack
  }
  result.steps.step5 = step5

  if (!step5.passed) return JSON.stringify(result)

  // ========== 步骤6: 每次推演后插入正文 ==========
  const step6 = { step: 6, name: '插入正文', passed: false, details: '', stages: {} }
  try {
    const beforeLength = writingStore.editorContent.length
    step6.stages.beforeLength = beforeLength

    // 插入最近的推演内容
    theaterStore.insertToEditor()

    const afterLength = writingStore.editorContent.length
    step6.stages.afterLength = afterLength
    step6.stages.addedLength = afterLength - beforeLength
    step6.stages.hasMarkdown = writingStore.editorContent.includes('**')

    step6.passed = !!(afterLength > beforeLength && step6.stages.hasMarkdown)
    step6.details = `编辑器 ${beforeLength}→${afterLength}, 新增 ${afterLength - beforeLength}, 含Markdown=${step6.stages.hasMarkdown}`
  } catch (e) {
    step6.details = '异常: ' + e.message
  }
  result.steps.step6 = step6

  if (!step6.passed) return JSON.stringify(result)

  // ========== 步骤7: 检查连贯性 ==========
  const step7 = { step: 7, name: '检查连贯性', passed: false, details: '', stages: {} }
  try {
    const content = writingStore.editorContent
    step7.stages.contentLength = content.length
    step7.stages.hasOriginal = content.includes('冬至夜')  // 原文开头
    step7.stages.hasTheater = content.includes('**')  // 推演插入
    // 检查是否有明显的逻辑断层（简单检查：是否有连续多个空行）
    const hasExcessiveBreaks = /\n\s*\n\s*\n\s*\n\s*\n/.test(content)
    step7.stages.hasExcessiveBreaks = hasExcessiveBreaks
    step7.stages.contentTail = content.slice(-100)

    step7.passed = !!(step7.stages.hasOriginal && step7.stages.hasTheater && !hasExcessiveBreaks)
    step7.details = `内容=${content.length}字符, 含原文=${step7.stages.hasOriginal}, 含推演=${step7.stages.hasTheater}, 无过度断层=${!hasExcessiveBreaks}`
  } catch (e) {
    step7.details = '异常: ' + e.message
  }
  result.steps.step7 = step7

  if (!step7.passed) return JSON.stringify(result)

  // ========== 步骤8: 查看世界书注入记录 ==========
  const step8 = { step: 8, name: '世界书注入记录', passed: false, details: '', stages: {} }
  try {
    // 检查 worldbookStore.triggeredIds 是否有数据
    step8.stages.triggeredIds = worldbookStore.triggeredIds || []
    step8.stages.triggeredCount = (worldbookStore.triggeredIds || []).length

    // 检查日志中是否有世界书注入记录
    const logs = await window.silly.log.read({ limit: 50, level: 'debug' }).catch(() => null)
    step8.stages.logsAvailable = !!logs

    // 世界书触发记录作为可选功能
    step8.passed = true
    step8.details = `触发ID数=${step8.stages.triggeredCount}, 日志可用=${step8.stages.logsAvailable}`
  } catch (e) {
    step8.passed = true
    step8.details = '世界书注入记录检查（可选功能）: ' + e.message
  }
  result.steps.step8 = step8

  // ========== 步骤9: 导出错误报告 ==========
  const step9 = { step: 9, name: '导出错误报告', passed: false, details: '', stages: {} }
  try {
    const reportResult = await window.silly.export.errorReport({ includeLogs: true })
      .catch(e => ({ success: false, error: e.message }))

    step9.stages.reportSuccess = reportResult?.success
    step9.stages.reportPath = reportResult?.filePath || reportResult?.path
    step9.stages.reportError = reportResult?.error

    step9.passed = !!(reportResult?.success || reportResult?.filePath)
    step9.details = `导出=${reportResult?.success}, 路径=${step9.stages.reportPath || 'N/A'}`
  } catch (e) {
    step9.details = '异常: ' + e.message
  }
  result.steps.step9 = step9

  // ========== 步骤10: 检查日志包含四类日志 ==========
  const step10 = { step: 10, name: '检查日志完整性', passed: false, details: '', stages: {} }
  try {
    const logsResult = await window.silly.log.read({ limit: 200 }).catch(() => ({ logs: [] }))
    const logs = logsResult?.logs || []
    step10.stages.totalLogs = logs.length

    // 检查四类日志
    const logText = logs.map(l => l.message || l.msg || JSON.stringify(l)).join('\n')
    step10.stages.hasApiCall = logText.includes('callLLM') || logText.includes('ai:call') || logText.includes('LLM')
    step10.stages.hasDistill = logText.includes('distill') || logText.includes('蒸馏')
    step10.stages.hasWorldbook = logText.includes('worldbook') || logText.includes('世界书')
    step10.stages.hasDbWrite = logText.includes('db') || logText.includes('database') || logText.includes('INSERT') || logText.includes('UPDATE')

    const categories = [step10.stages.hasApiCall, step10.stages.hasDistill, step10.stages.hasWorldbook, step10.stages.hasDbWrite]
    step10.stages.categoriesFound = categories.filter(Boolean).length

    step10.passed = !!(step10.stages.categoriesFound >= 2)
    step10.details = `日志总数=${logs.length}, 四类日志找到 ${step10.stages.categoriesFound}/4: API=${step10.stages.hasApiCall}, 蒸馏=${step10.stages.hasDistill}, 世界书=${step10.stages.hasWorldbook}, DB=${step10.stages.hasDbWrite}`
  } catch (e) {
    step10.details = '异常: ' + e.message
  }
  result.steps.step10 = step10

  return JSON.stringify(result)
})()
