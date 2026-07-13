// 任务三 Part A：步骤 1-4（非 LLM 依赖）
(async () => {
  const results = { task: 3, part: 'A', steps: {} }

  const getStore = (name) => {
    const app = document.querySelector('#app').__vue_app__
    return app.config.globalProperties.$pinia._s.get(name)
  }

  try {
    const writing = getStore('writing')
    const character = getStore('character')
    const worldbook = getStore('worldbook')
    const theater = getStore('theater')

    // 步骤 1：新建项目 + 4 角色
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

        const now = Date.now()
        const charsData = [
          { name: '陆远', role: '刑警队长', avatarText: '陆', keywords: ['冷静'],
            fieldGroups: [{fieldKey:'persona',label:'人设',content:'40岁刑警队长',type:'text'}] },
          { name: '苏晴', role: '记者', avatarText: '苏', keywords: ['敏锐'],
            fieldGroups: [{fieldKey:'persona',label:'人设',content:'28岁调查记者',type:'text'}] },
          { name: '周明', role: '商人', avatarText: '周', keywords: ['圆滑'],
            fieldGroups: [{fieldKey:'persona',label:'人设',content:'45岁房地产商人',type:'text'}] },
          { name: '林雪', role: '心理医生', avatarText: '林', keywords: ['理性'],
            fieldGroups: [{fieldKey:'persona',label:'人设',content:'35岁心理咨询师',type:'text'}] },
        ]
        for (let i = 0; i < charsData.length; i++) {
          const c = charsData[i]
          await window.silly.db.character.save(JSON.parse(JSON.stringify({
            id: `char-t3-${now}-${i}-${Math.random().toString(36).slice(2,6)}`,
            projectId, name: c.name, role: c.role, avatarText: c.avatarText,
            keywords: c.keywords, tags: [], fieldGroups: c.fieldGroups,
            isDeleted: 0, createdAt: now, updatedAt: now,
          })))
        }
        await character.loadCharacters(projectId)
        results.steps.s1 = {
          ok: (character.characters?.length || 0) >= 4,
          projectId,
          activeCharacters: character.characters?.length || 0,
          names: character.characters?.map(c => c.name) || [],
        }
      } else {
        results.steps.s1 = { ok: false, raw: JSON.stringify(newProject).slice(0,200) }
      }
    } catch (e) {
      results.steps.s1 = { ok: false, error: e.message }
    }

    // 步骤 2：5 条世界书
    try {
      const projectId = writing.currentProjectId
      const now = Date.now()
      const entries = [
        { title: '会议室', keywords: ['会议室','开会'], content: '十楼会议室，长桌可容20人' },
        { title: '地下车库', keywords: ['车库','地下'], content: 'B2层车库，灯光昏暗' },
        { title: 'U盘', keywords: ['U盘','证据'], content: '黑色加密U盘，内含关键财务数据' },
        { title: '潜规则', keywords: ['规则','潜规则'], content: '商界潜规则：重大决策在饭局后敲定' },
        { title: '案发时间线', keywords: ['时间线','案发'], content: '10月3日凌晨2点，目击者听到争吵声' },
      ]
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i]
        await window.silly.db.worldbook.save({
          id: `wb-t3-${now}-${i}-${Math.random().toString(36).slice(2,6)}`,
          projectId, title: e.title, content: e.content, keywords: e.keywords,
          scope: 'global', priority: 'P1', position: 'system',
          isDeleted: 0, createdAt: now, updatedAt: now,
        })
      }
      const all = await window.silly.db.worldbook.list(projectId)
      results.steps.s2 = {
        ok: all.length >= 5,
        count: all.length,
        titles: all.map(e => e.title),
      }
    } catch (e) {
      results.steps.s2 = { ok: false, error: e.message }
    }

    // 步骤 3：500 字开头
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
      const triggers = ['会议室', '车库', '时间线']
      const found = triggers.filter(t => opening.includes(t))
      results.steps.s3 = {
        ok: opening.length >= 400 && found.length >= 3,
        contentLen: opening.length,
        triggerWordsFound: found,
      }
    } catch (e) {
      results.steps.s3 = { ok: false, error: e.message }
    }

    // 步骤 4：剧场场景设置
    try {
      theater.activeCharacters = character.characters.map(c => c.id)
      theater.sceneContext = {
        chapterId: writing.currentChapterId || '',
        chapterTitle: '第一章',
        location: '会议室',
        presentCharacters: character.characters.map(c => c.name),
        recentEvents: '发现监控时间漏洞',
        mode: 'god',
      }
      try { await window.silly.theater.updateScene(theater.sceneContext) } catch (e) {}
      results.steps.s4 = {
        ok: theater.activeCharacters.length >= 4,
        activeCount: theater.activeCharacters.length,
        sceneLocation: theater.sceneContext?.location,
        sceneMode: theater.sceneContext?.mode,
      }
    } catch (e) {
      results.steps.s4 = { ok: false, error: e.message }
    }

    return results
  } catch (e) {
    return { fatal: e.message, stack: e.stack }
  }
})()
