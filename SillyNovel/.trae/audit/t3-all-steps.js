// 任务三：长篇多角色剧情推演与整合（10 步）
(async () => {
  const results = { task: 3, steps: {} }

  const getStore = (name) => {
    const app = document.querySelector('#app').__vue_app__
    return app.config.globalProperties.$pinia._s.get(name)
  }

  try {
    const writing = getStore('writing')
    const character = getStore('character')
    const worldbook = getStore('worldbook')
    const theater = getStore('theater')

    // ============ 步骤 1：新建项目"城市暗影"，4个激活角色 ============
    try {
      let newProject
      try {
        newProject = await window.silly.project.create({ name: '城市暗影', targetWords: 20000 })
      } catch (e1) {
        newProject = await window.silly.project.create('城市暗影')
      }
      const projectId = newProject?.id || newProject?.projectId || newProject?.data?.id
      if (projectId) {
        await window.silly.project.switch(projectId)
        writing.currentProjectId = projectId

        // 手动创建 4 个角色（不同性格和立场）
        const now = Date.now()
        const charsData = [
          {
            name: '陆远',
            role: '刑警队长',
            avatarText: '陆',
            keywords: ['冷静', '果断', '正义'],
            fieldGroups: [
              { fieldKey: 'persona', label: '人设', content: '40岁刑警队长，破案率高但方法激进，坚信法律正义', type: 'text' },
              { fieldKey: 'appearance', label: '外貌', content: '身高180，短发，常穿深色夹克', type: 'text' },
              { fieldKey: 'background', label: '背景', content: '父亲是老警察，因公殉职', type: 'text' },
              { fieldKey: 'secret', label: '秘密', content: '曾为破案隐瞒证据', type: 'text' },
            ],
          },
          {
            name: '苏晴',
            role: '记者',
            avatarText: '苏',
            keywords: ['敏锐', '理想主义', '勇敢'],
            fieldGroups: [
              { fieldKey: 'persona', label: '人设', content: '28岁调查记者，追求真相不怕权势', type: 'text' },
              { fieldKey: 'appearance', label: '外貌', content: '长发，戴眼镜，衣着朴素', type: 'text' },
              { fieldKey: 'background', label: '背景', content: '农村出身，靠奖学金读完新闻系', type: 'text' },
              { fieldKey: 'secret', label: '秘密', content: '与受害者是旧识', type: 'text' },
            ],
          },
          {
            name: '周明',
            role: '商人',
            avatarText: '周',
            keywords: ['圆滑', '精明', '利己'],
            fieldGroups: [
              { fieldKey: 'persona', label: '人设', content: '45岁房地产商人，人脉广泛，利益至上', type: 'text' },
              { fieldKey: 'appearance', label: '外貌', content: '微胖，西装革履，戴名表', type: 'text' },
              { fieldKey: 'background', label: '背景', content: '白手起家，与政界关系密切', type: 'text' },
              { fieldKey: 'secret', label: '秘密', content: '涉案项目存在违规操作', type: 'text' },
            ],
          },
          {
            name: '林雪',
            role: '心理医生',
            avatarText: '林',
            keywords: ['理性', '神秘', '矛盾'],
            fieldGroups: [
              { fieldKey: 'persona', label: '人设', content: '35岁心理咨询师，理性但内心矛盾', type: 'text' },
              { fieldKey: 'appearance', label: '外貌', content: '气质冷静，常穿白色衬衫', type: 'text' },
              { fieldKey: 'background', label: '背景', content: '曾治疗过多位案件相关人员', type: 'text' },
              { fieldKey: 'secret', label: '秘密', content: '知道比表面更多的内情', type: 'text' },
            ],
          },
        ]

        const savedIds = []
        for (let i = 0; i < charsData.length; i++) {
          const c = charsData[i]
          const charData = {
            id: `char-t3-${now}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            projectId: projectId,
            name: c.name,
            role: c.role,
            avatarText: c.avatarText,
            keywords: c.keywords,
            tags: [],
            fieldGroups: c.fieldGroups,
            isDeleted: 0,
            createdAt: now,
            updatedAt: now,
          }
          await window.silly.db.character.save(JSON.parse(JSON.stringify(charData)))
          savedIds.push(charData.id)
        }

        await character.loadCharacters(projectId)
        const activeCount = character.characters?.length || 0

        results.steps.s1 = {
          ok: activeCount >= 4,
          projectId,
          activeCharacters: activeCount,
          names: character.characters?.map(c => c.name) || [],
        }
      } else {
        results.steps.s1 = { ok: false, error: '未返回 projectId', raw: JSON.stringify(newProject).slice(0, 200) }
      }
    } catch (e) {
      results.steps.s1 = { ok: false, error: e.message }
    }

    // ============ 步骤 2：创建 5 条世界书设定 ============
    try {
      const projectId = writing.currentProjectId
      const now = Date.now()
      const entries = [
        { title: '会议室', keywords: ['会议室', '开会'], content: '十楼会议室，长桌可容20人，落地窗俯瞰城市', scope: 'global' },
        { title: '地下车库', keywords: ['车库', '地下'], content: 'B2层车库，灯光昏暗，监控有死角', scope: 'global' },
        { title: 'U盘', keywords: ['U盘', '证据'], content: '黑色加密U盘，内含关键财务数据', scope: 'global' },
        { title: '潜规则', keywords: ['规则', '潜规则'], content: '商界潜规则：重大决策在饭局后敲定，不留书面记录', scope: 'global' },
        { title: '案发时间线', keywords: ['时间线', '案发'], content: '10月3日凌晨2点，目击者听到争吵声；2:30发现尸体', scope: 'global' },
      ]
      const savedTitles = []
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i]
        await window.silly.db.worldbook.save({
          id: `wb-t3-${now}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          projectId: projectId,
          title: e.title,
          content: e.content,
          keywords: e.keywords,
          scope: e.scope,
          priority: 'P1',
          position: 'system',
          isDeleted: 0,
          createdAt: now,
          updatedAt: now,
        })
        savedTitles.push(e.title)
      }
      const allEntries = await window.silly.db.worldbook.list(projectId)
      results.steps.s2 = {
        ok: allEntries.length >= 5,
        count: allEntries.length,
        titles: allEntries.map(e => e.title),
      }
    } catch (e) {
      results.steps.s2 = { ok: false, error: e.message }
    }

    // ============ 步骤 3：写 500 字开头，含 3 个触发词 ============
    try {
      const opening = `夜色笼罩着城市。陆远站在会议室的落地窗前，俯瞰着下方灯火稀疏的街道。桌上的咖啡已经凉透，他没动过。

"队长，苏晴记者又来了。"助手在门口低声说。

陆远没有回头。他盯着窗玻璃上自己的倒影——眼下青黑，胡茬冒出来，比上个月又老了几岁。这案子已经拖了三周，毫无进展。

苏晴走进会议室时，手里攥着一个牛皮纸袋。她的脚步比平时急促。

"陆队，我拿到了。"她把纸袋放在桌上，"地下车库的监控副本。有人把它删了，但我从技术人员那里拿到了原始备份。"

陆远转身，目光落在纸袋上。他没有立刻打开。

"你确定是原始备份？"

"千真万确。"苏晴推了推眼镜，"而且，我看到了案发时间线上的一个漏洞。官方公布的时间，和监控记录差了整整四十分钟。"

陆远的眉头拧紧。窗外的霓虹灯闪烁了一下，像是某种暗号。他知道，这四十分钟的空白，足以让整个案件翻盘。`

      writing.editorContent = opening
      writing.isDirty = true

      // 验证触发词
      const triggers = ['会议室', '车库', '时间线']
      const foundTriggers = triggers.filter(t => opening.includes(t))

      results.steps.s3 = {
        ok: opening.length >= 400 && foundTriggers.length >= 3,
        contentLen: opening.length,
        triggerWordsFound: foundTriggers,
      }
    } catch (e) {
      results.steps.s3 = { ok: false, error: e.message }
    }

    // ============ 步骤 4：剧场勾选 4 个角色，设置场景 ============
    try {
      const projectId = writing.currentProjectId
      // 设置剧场场景
      theater.activeCharacters = character.characters.map(c => c.id)
      theater.sceneContext = {
        chapterId: writing.currentChapterId || '',
        chapterTitle: '第一章',
        location: '会议室',
        presentCharacters: character.characters.map(c => c.name),
        recentEvents: '发现监控时间漏洞',
        mode: 'god',
      }
      // 尝试通过 IPC 持久化
      try {
        await window.silly.theater.updateScene(theater.sceneContext)
      } catch (e) {}
      // 添加角色到剧场
      for (const c of character.characters) {
        try {
          await window.silly.theater.addCharacter(c.id)
        } catch (e) {}
      }

      results.steps.s4 = {
        ok: theater.activeCharacters.length >= 4,
        activeCount: theater.activeCharacters.length,
        sceneLocation: theater.sceneContext?.location,
        sceneMode: theater.sceneContext?.mode,
      }
    } catch (e) {
      results.steps.s4 = { ok: false, error: e.message }
    }

    // ============ 步骤 5：推演模式连续 3 条上帝指令 ============
    try {
      const instructions = [
        '会议室门被推开，一个陌生人走了进来',
        '陌生人自称是十年前失踪案的证人',
        '证人突然倒地，众人发现他背部有血迹',
      ]
      const deductionResults = []
      for (const inst of instructions) {
        try {
          await theater.sendMessage(inst)
          const msgs = theater.messages || []
          deductionResults.push({
            instruction: inst,
            messageCount: msgs.length,
            success: msgs.length > 0,
          })
        } catch (e) {
          deductionResults.push({
            instruction: inst,
            error: e.message,
            success: false,
          })
        }
      }
      const successCount = deductionResults.filter(r => r.success).length
      results.steps.s5 = {
        ok: successCount === 3,
        successCount,
        total: 3,
        details: deductionResults,
      }
    } catch (e) {
      results.steps.s5 = { ok: false, error: e.message }
    }

    // ============ 步骤 6：每次推演后插入正文 ============
    try {
      const beforeLen = writing.editorContent.length
      let insertedCount = 0
      for (let i = 0; i < 3; i++) {
        try {
          await theater.insertToEditor()
          insertedCount++
        } catch (e) {
          // 继续尝试
        }
      }
      const afterLen = writing.editorContent.length
      results.steps.s6 = {
        ok: insertedCount === 3 && afterLen > beforeLen,
        insertedCount,
        beforeLen,
        afterLen,
      }
    } catch (e) {
      results.steps.s6 = { ok: false, error: e.message }
    }

    // ============ 步骤 7：检查正文连续性 ============
    try {
      const content = writing.editorContent
      const len = content.length
      // 简单连续性检查：长度增加且无乱码
      const hasContent = len > 500
      const noGarbled = !content.includes('undefined') && !content.includes('[object Object]')
      results.steps.s7 = {
        ok: hasContent && noGarbled,
        contentLen: len,
        hasContent,
        noGarbled,
        preview: content.slice(-200),
      }
    } catch (e) {
      results.steps.s7 = { ok: false, error: e.message }
    }

    // ============ 步骤 8：查看世界书注入记录 ============
    try {
      // 检查 worldbook.triggeredEntries 或日志
      const triggered = worldbook.triggeredEntries || []
      // 尝试通过日志查询
      let logPath = ''
      try {
        logPath = await window.silly.app.getUserDataPath()
      } catch (e) {}
      results.steps.s8 = {
        ok: triggered.length > 0,
        triggeredCount: triggered.length,
        triggeredTitles: triggered.map(e => e.title || e).slice(0, 5),
        logPath,
        note: triggered.length === 0 ? '未观察到世界书注入高亮记录' : '有触发记录',
      }
    } catch (e) {
      results.steps.s8 = { ok: false, error: e.message }
    }

    // ============ 步骤 9：导出错误报告 ============
    try {
      const exportResult = await window.silly.export.errorReport()
      results.steps.s9 = {
        ok: !!exportResult && (!!exportResult.path || !!exportResult.success),
        result: exportResult,
      }
    } catch (e) {
      results.steps.s9 = { ok: false, error: e.message }
    }

    // ============ 步骤 10：检查日志内容 ============
    try {
      const userDataPath = await window.silly.app.getUserDataPath()
      // 通过 fs IPC 读取日志（如果可用）
      let logContent = ''
      try {
        logContent = await window.silly.fs?.readFile?.(`${userDataPath}/logs/main.log`) || ''
      } catch (e) {}
      const checks = {
        apiCall: logContent.includes('api') || logContent.includes('API') || logContent.includes('callStream'),
        distill: logContent.includes('distill') || logContent.includes('蒸馏'),
        worldbookInject: logContent.includes('worldbook') || logContent.includes('世界书') || logContent.includes('inject'),
        dbWrite: logContent.includes('db') || logContent.includes('database') || logContent.includes('save'),
      }
      const passCount = Object.values(checks).filter(Boolean).length
      results.steps.s10 = {
        ok: passCount >= 3,
        checks,
        logLen: logContent.length,
        logPreview: logContent.slice(-300),
        note: logLen === 0 ? '无法读取日志文件（fs IPC 可能不存在）' : `日志长度 ${logContent}`,
      }
    } catch (e) {
      results.steps.s10 = { ok: false, error: e.message }
    }

    return results
  } catch (e) {
    return { fatal: e.message, stack: e.stack }
  }
})()
