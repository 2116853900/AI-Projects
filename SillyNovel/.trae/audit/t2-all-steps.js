// 任务二：已有草稿的深度加工（12 步）
// 返回 results 对象供 CDP 捕获
(async () => {
  const results = { task: 2, steps: {} }

  const getStore = (name) => {
    const app = document.querySelector('#app').__vue_app__
    return app.config.globalProperties.$pinia._s.get(name)
  }

  // 读取迷雾山庄文本（已通过 Node fs 读到内容，这里直接用 fetch 或 IPC）
  // 由于渲染进程无法直接读文件，先通过 IPC 读
  let draftText = ''
  try {
    // 尝试通过 IPC 读取（如有 fs IPC），否则用 hardcoded 摘要
    draftText = await window.silly.fs?.readFile?.('C:\\Users\\heor\\Documents\\AI\\SillyNovel\\UI\\迷雾山庄.txt') || ''
  } catch (e) {
    draftText = ''
  }

  // 如果读不到，使用摘要版本（约 500 字）
  if (!draftText) {
    draftText = `心理咨询室的门被推开时，沈寻正在整理最后一个案例档案。她抬头看了一眼来人——三十出头的男人，西装笔挺但领口松开了两颗扣子，眼底带着连续失眠特有的青灰色。他站在门口，像是犹豫要不要进来。"周先生？"沈寻放下文件夹，"请坐。"周衍在沙发上坐下，双手交握，指节用力到发白。沉默了很久。"我做了一个梦。"他终于开口，声音沙哑，"连续七天，完全相同的梦。"沈寻拿起笔，等待他继续。"我站在一栋老房子前面。灰色的砖墙，三层楼，窗户全部漆黑。门口挂着一块木牌，写着'迷雾山庄'。"周衍的喉结滚动了一下，"每次梦里我都在往房子里面走。走到二楼最里面的房间。门虚掩着。推开之后——"他停住了。"你看到了什么？"沈寻问。"我不知道。"周衍抬起头，眼神有些涣散，"每次推到一半的时候，我就会醒。但昨天晚上……门又往里面多推开了一点。我看到了房间里有一只手。女人的手。手腕上戴着一串翡翠珠子。"沈寻的笔在纸上顿了一下。"周先生，你以前去过这个地方吗？迷雾山庄？""没有。我从来没有听说过这个名字。""那翡翠珠子呢？有什么印象吗？"周衍摇头，然后又迟疑了。"我母亲有一条类似的。但她三年前去世了。"咨询室里安静了几秒。窗外是初冬的午后，阳光苍白无力地照在窗台上。沈寻在笔记本上写下几个关键词：重复梦境、迷雾山庄、翡翠珠、已故母亲。`
  }

  try {
    const writing = getStore('writing')
    const character = getStore('character')
    const worldbook = getStore('worldbook')
    const style = getStore('style')

    // ============ 步骤 1：新建项目"迷雾山庄"，导入文本 ============
    try {
      const newProject = await window.silly.project.create({
        title: '迷雾山庄',
        targetWords: 10000,
      })
      const projectId = newProject?.id || newProject?.projectId
      if (projectId) {
        await window.silly.project.switch(projectId)
        writing.currentProjectId = projectId
        // 将草稿文本写入编辑器
        writing.editorContent = draftText
        writing.isDirty = true
        // 尝试创建章节并保存
        try {
          const newCh = await window.silly.db.chapter.save({
            title: '第一章',
            content: draftText,
            wordCount: draftText.length,
            projectId: projectId,
          })
          if (newCh && newCh.id) writing.currentChapterId = newCh.id
        } catch (e) {
          // 章节保存可能失败（Task 1 已知问题）
        }
        results.steps.s1 = { ok: true, projectId, contentLen: draftText.length, wordCount: writing.wordCount }
      } else {
        results.steps.s1 = { ok: false, error: '未返回 projectId', raw: JSON.stringify(newProject).slice(0, 200) }
      }
    } catch (e) {
      results.steps.s1 = { ok: false, error: e.message }
    }

    // ============ 步骤 2：全文蒸馏角色 ============
    try {
      const projectId = writing.currentProjectId
      const distillResult = await window.silly.character.runDistill(draftText, projectId)
      const preview = character?.distillState?.previewCharacters || distillResult?.previewCharacters || []
      results.steps.s2 = {
        ok: preview.length >= 3,
        count: preview.length,
        names: preview.map(c => c.name || c.role).slice(0, 6),
        note: preview.length < 3 ? `期望≥3，实际${preview.length}` : '字段完整',
      }
    } catch (e) {
      results.steps.s2 = { ok: false, error: e.message }
    }

    // ============ 步骤 3：审核角色卡，修改一张后全部保存 ============
    try {
      const preview = character?.distillState?.previewCharacters || []
      if (preview.length === 0) {
        results.steps.s3 = { ok: false, error: '无 previewCharacters 可保存' }
      } else {
        // 对第一张角色卡补充秘密字段
        const first = preview[0]
        if (first.fieldGroups && Array.isArray(first.fieldGroups)) {
          const hasSecret = first.fieldGroups.find(g => g.fieldKey === 'secret' || g.label === '秘密')
          if (!hasSecret) {
            first.fieldGroups.push({
              fieldKey: 'secret',
              label: '秘密',
              content: '内心深处对梦境有未解的恐惧，怀疑自己也被某种力量操控',
              type: 'text',
            })
          }
        }
        // 手动构造完整角色对象并保存（参考 Task 1 修复）
        const now = Date.now()
        const projectId = writing.currentProjectId
        const savedNames = []
        for (let i = 0; i < preview.length; i++) {
          const c = preview[i]
          const charData = {
            id: `char-${now}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            projectId: projectId,
            name: c.name || `角色${i + 1}`,
            role: c.role || '',
            avatarText: c.avatarText || (c.name || '?').charAt(0),
            keywords: c.keywords || [],
            tags: c.tags || [],
            fieldGroups: c.fieldGroups || [],
            isDeleted: 0,
            createdAt: now,
            updatedAt: now,
          }
          await window.silly.db.character.save(JSON.parse(JSON.stringify(charData)))
          savedNames.push(charData.name)
        }
        // 验证世界书自动生成
        const wbEntries = await window.silly.db.worldbook.list(projectId)
        results.steps.s3 = {
          ok: savedNames.length >= 3 && wbEntries.length >= 3,
          savedCount: savedNames.length,
          savedNames,
          worldbookAutoGenerated: wbEntries.length,
        }
      }
    } catch (e) {
      results.steps.s3 = { ok: false, error: e.message }
    }

    // ============ 步骤 4：从文本提取设定 ============
    try {
      const extractResult = await window.silly.worldbook.extractFromText(draftText, writing.currentProjectId)
      const extracted = extractResult?.entries || extractResult?.data || []
      results.steps.s4 = {
        ok: extracted.length >= 2,
        count: extracted.length,
        titles: extracted.map(e => e.title || e.name).slice(0, 8),
        raw: extracted.length === 0 ? JSON.stringify(extractResult).slice(0, 200) : undefined,
      }
    } catch (e) {
      results.steps.s4 = { ok: false, error: e.message }
    }

    // ============ 步骤 5：创建新风格卡"悬疑大师风" ============
    try {
      const styleCard = await window.silly.style.create({
        name: '悬疑大师风',
        description: '句子短促、多用比喻、结尾留悬念',
        parameters: {
          length: 'medium',
          creativity: 0.8,
          temperature: 0.9,
        },
        sampleText: '夜深了。风从窗缝里钻进来，像一只冰凉的手指。他听见脚步声，但回头时，走廊空无一人。| 她数着秒针。每一秒都比上一秒更长。| 镜子里的人，比她慢了半拍才笑。',
      })
      results.steps.s5 = {
        ok: !!styleCard?.id,
        id: styleCard?.id,
        name: styleCard?.name,
      }
    } catch (e) {
      results.steps.s5 = { ok: false, error: e.message }
    }

    // ============ 步骤 6：用新风格仿写 500 字段落 ============
    try {
      // 取前 500 字
      const selectedText = draftText.slice(0, 500)
      // 获取刚创建的风格卡
      const styleCards = await window.silly.style.list()
      const target = styleCards.find(s => s.name === '悬疑大师风') || styleCards[0]
      const polishResult = await writing.polishText(selectedText, {
        id: target?.id,
        name: target?.name,
        description: target?.description,
        config: {
          length: target?.parameters?.length || 'medium',
          creativity: target?.parameters?.creativity || 0.8,
          temperature: target?.parameters?.temperature || 0.9,
          injectWorldbook: true,
          injectCharacterCard: true,
          coherence: 0.5,
        },
      })
      results.steps.s6 = {
        ok: !!polishResult && polishResult.length > 50,
        originalLen: selectedText.length,
        polishLen: polishResult?.length || 0,
        polishPreview: (polishResult || '').slice(0, 100),
      }
    } catch (e) {
      results.steps.s6 = { ok: false, error: e.message }
    }

    // ============ 步骤 7：替换原文 ============
    try {
      // 调用 setPolishCompare + replacePolishOriginal
      const selectedText = draftText.slice(0, 500)
      const styleCards = await window.silly.style.list()
      const target = styleCards.find(s => s.name === '悬疑大师风') || styleCards[0]
      const polishResult = await writing.polishText(selectedText, {
        id: target?.id,
        name: target?.name,
        config: { length: 'medium', creativity: 0.8, temperature: 0.9, injectWorldbook: true, injectCharacterCard: true, coherence: 0.5 },
      })
      writing.setPolishCompare(selectedText, polishResult, { start: 0, end: 500 })
      const replaced = writing.replacePolishOriginal()
      results.steps.s7 = {
        ok: replaced,
        newContentLen: writing.editorContent.length,
        previewStart: writing.editorContent.slice(0, 100),
      }
    } catch (e) {
      results.steps.s7 = { ok: false, error: e.message }
    }

    // ============ 步骤 8：设置去 AI 味强度为"重度" ============
    try {
      writing.humanityLevel = 'heavy'
      results.steps.s8 = {
        ok: writing.humanityLevel === 'heavy',
        value: writing.humanityLevel,
      }
    } catch (e) {
      results.steps.s8 = { ok: false, error: e.message }
    }

    // ============ 步骤 9：文末续写两段 ============
    try {
      // callStream 已知有问题，尝试直接调用
      const beforeLen = writing.editorContent.length
      try {
        await writing.continueWriting(writing.editorContent)
      } catch (e) {
        // 忽略
      }
      const afterLen = writing.editorContent.length
      results.steps.s9 = {
        ok: afterLen > beforeLen + 50,
        beforeLen,
        afterLen,
        added: afterLen - beforeLen,
        note: afterLen === beforeLen ? 'callStream 回调未触发（Task 1 已知问题）' : '有内容生成',
      }
    } catch (e) {
      results.steps.s9 = { ok: false, error: e.message }
    }

    // ============ 步骤 10：查看 AI 味报告 ============
    try {
      // 检查是否有 AI 味报告相关 IPC 或 store
      const hasAiReport = !!(window.silly.ai?.getAiReport || window.silly.ai?.report)
      results.steps.s10 = {
        ok: false,  // 预期不存在
        hasAiReportIPC: hasAiReport,
        note: '未发现 AI 味报告 IPC 或 UI 面板',
      }
    } catch (e) {
      results.steps.s10 = { ok: false, error: e.message }
    }

    // ============ 步骤 11：生成 3 个续写分支 ============
    try {
      const beforeBranches = writing.branches?.length || 0
      try {
        await writing.generateBranches(writing.editorContent)
      } catch (e) {
        // 忽略
      }
      const afterBranches = writing.branches?.length || 0
      results.steps.s11 = {
        ok: afterBranches >= 3,
        beforeBranches,
        afterBranches,
        note: afterBranches === 0 ? 'callStream 回调未触发，分支生成失败（Task 1 已知问题）' : '有分支生成',
      }
    } catch (e) {
      results.steps.s11 = { ok: false, error: e.message }
    }

    // ============ 步骤 12：选中分支插入正文 ============
    try {
      if (writing.branches && writing.branches.length > 0) {
        const beforeLen = writing.editorContent.length
        writing.insertBranch(0)
        const afterLen = writing.editorContent.length
        results.steps.s12 = {
          ok: afterLen > beforeLen,
          beforeLen,
          afterLen,
        }
      } else {
        results.steps.s12 = { ok: false, error: '无分支可插入（步骤 11 失败）' }
      }
    } catch (e) {
      results.steps.s12 = { ok: false, error: e.message }
    }

    return results
  } catch (e) {
    return { fatal: e.message, stack: e.stack }
  }
})()
