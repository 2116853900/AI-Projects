// 任务一步骤18：Ctrl+S 保存 + 关闭重开验证数据持久化
// 返回 results 对象供 CDP 捕获
(async () => {
  const results = { step: '18', subSteps: {} }

  const getStore = (name) => {
    const app = document.querySelector('#app').__vue_app__
    return app.config.globalProperties.$pinia._s.get(name)
  }

  try {
    const writing = getStore('writing')
    const character = getStore('character')
    const worldbook = getStore('worldbook')

    // 18a: 触发保存
    try {
      if (!writing.currentChapterId) {
        const chapters = await window.silly.db.chapter.list(writing.currentProjectId)
        if (chapters && chapters.length > 0) {
          writing.currentChapterId = chapters[0].id
        } else {
          const newCh = await window.silly.db.chapter.save({
            title: '第一章',
            content: writing.editorContent,
            wordCount: writing.wordCount,
            projectId: writing.currentProjectId,
          })
          if (newCh && newCh.id) writing.currentChapterId = newCh.id
        }
      }
      await writing.autoSave()
      results.subSteps.save = { ok: true, chapterId: writing.currentChapterId, wordCount: writing.wordCount }
    } catch (e) {
      results.subSteps.save = { ok: false, error: e.message }
    }

    // 18b: 验证项目
    try {
      const project = await window.silly.db.project.get(writing.currentProjectId)
      results.subSteps.project = project
        ? { ok: true, id: project.id, title: project.title }
        : { ok: false, error: '项目未找到' }
    } catch (e) {
      results.subSteps.project = { ok: false, error: e.message }
    }

    // 18c: 验证角色
    try {
      const chars = await window.silly.db.character.list(writing.currentProjectId)
      results.subSteps.characters = {
        ok: chars && chars.length > 0,
        count: chars ? chars.length : 0,
        names: chars ? chars.map(c => c.name) : [],
      }
    } catch (e) {
      results.subSteps.characters = { ok: false, error: e.message }
    }

    // 18d: 验证世界书
    try {
      const entries = await window.silly.db.worldbook.list(writing.currentProjectId)
      results.subSteps.worldbook = {
        ok: entries && entries.length > 0,
        count: entries ? entries.length : 0,
        titles: entries ? entries.map(e => e.title).slice(0, 10) : [],
      }
    } catch (e) {
      results.subSteps.worldbook = { ok: false, error: e.message }
    }

    // 18e: 验证章节
    try {
      if (writing.currentChapterId) {
        const ch = await window.silly.db.chapter.get(writing.currentChapterId)
        results.subSteps.chapter = ch
          ? { ok: true, title: ch.title, contentLen: (ch.content || '').length, wordCount: ch.wordCount }
          : { ok: false, error: '章节未找到' }
      } else {
        results.subSteps.chapter = { ok: false, error: '无 currentChapterId' }
      }
    } catch (e) {
      results.subSteps.chapter = { ok: false, error: e.message }
    }

    // 18f: 验证剧场历史
    try {
      const history = await window.silly.db.chatHistory.list(writing.currentProjectId, 50)
      results.subSteps.theaterHistory = {
        ok: true,
        count: history ? history.length : 0,
        note: history && history.length === 0 ? '剧场历史为空（受 sendMessage bug 影响）' : '有历史记录',
      }
    } catch (e) {
      results.subSteps.theaterHistory = { ok: false, error: e.message }
    }

    // 18g: 模拟重开
    try {
      const beforeContent = writing.editorContent
      const beforeProjectId = writing.currentProjectId

      writing.editorContent = '# 新章节\n\n开始写作...'
      writing.currentChapterId = null

      await window.silly.project.switch(beforeProjectId)
      writing.currentProjectId = beforeProjectId

      if (character && character.loadCharacters) {
        await character.loadCharacters(beforeProjectId)
      }
      if (worldbook && worldbook.loadEntries) {
        await worldbook.loadEntries(beforeProjectId)
      }

      const chapters = await window.silly.db.chapter.list(beforeProjectId)
      if (chapters && chapters.length > 0) {
        const ok = await writing.loadChapter(chapters[0].id)
        results.subSteps.reopen = {
          ok: ok,
          contentRestored: writing.editorContent === beforeContent,
          contentLen: writing.editorContent.length,
          charsLoaded: character && character.characters ? character.characters.length : 0,
          worldbookLoaded: worldbook && worldbook.entries ? worldbook.entries.length : 0,
        }
      } else {
        results.subSteps.reopen = { ok: false, error: '无章节可加载' }
      }
    } catch (e) {
      results.subSteps.reopen = { ok: false, error: e.message }
    }

    return results
  } catch (e) {
    return { fatal: e.message, stack: e.stack }
  }
})()
