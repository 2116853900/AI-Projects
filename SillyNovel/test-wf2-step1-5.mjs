// 工作流二 步骤1-5: 新建项目+蒸馏+保存+提取设定+新建风格卡
(async () => {
  const result = { steps: {} }
  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  const writingStore = pinia._s.get('writing')
  const characterStore = pinia._s.get('character')
  const worldbookStore = pinia._s.get('worldbook')
  const styleStore = pinia._s.get('style')

  // ========== 步骤1: 新建项目"迷雾山庄"，加载草稿 ==========
  const step1 = { step: 1, name: '新建项目并加载草稿', passed: false, details: '', stages: {} }
  try {
    const newProjectId = await writingStore.createProject('迷雾山庄', 8000)
    step1.stages.newProjectId = newProjectId
    step1.stages.currentChapterId = writingStore.currentChapterId

    // 草稿内容（从 UI/迷雾山庄.txt 加载，这里用精简版）
    const draftContent = `心理咨询室的门被推开时，沈寻正在整理最后一个案例档案。她抬头看了一眼来人——三十出头的男人，西装笔挺但领口松开了两颗扣子，眼底带着连续失眠特有的青灰色。他站在门口，像是犹豫要不要进来。

"周先生？"沈寻放下文件夹，"请坐。"

周衍在沙发上坐下，双手交握，指节用力到发白。沉默了很久。

"我做了一个梦。"他终于开口，声音沙哑，"连续七天，完全相同的梦。"

沈寻拿起笔，等待他继续。

"我站在一栋老房子前面。灰色的砖墙，三层楼，窗户全部漆黑。门口挂着一块木牌，写着'迷雾山庄'。"周衍的喉结滚动了一下，"每次梦里我都在往房子里面走。走到二楼最里面的房间。门虚掩着。推开之后——"

他停住了。

"你看到了什么？"沈寻问。

"我不知道。"周衍抬起头，眼神有些涣散，"每次推到一半的时候，我就会醒。但昨天晚上……门又往里面多推开了一点。我看到了房间里有一只手。女人的手。手腕上戴着一串翡翠珠子。"

沈寻的笔在纸上顿了一下。"周先生，你以前去过这个地方吗？迷雾山庄？"

"没有。我从来没有听说过这个名字。"

"那翡翠珠子呢？有什么印象吗？"

周衍摇头，然后又迟疑了。"我母亲有一条类似的。但她三年前去世了。"`

    writingStore.setEditorContent(draftContent)
    await writingStore.autoSave()
    step1.stages.contentLength = writingStore.editorContent.length
    step1.stages.wordCount = writingStore.wordCount

    step1.passed = !!(newProjectId && writingStore.editorContent.length > 100)
    step1.details = `项目ID=${newProjectId?.slice(0, 8)}..., 草稿=${writingStore.editorContent.length}字符, 字数=${writingStore.wordCount}`
  } catch (e) {
    step1.details = '异常: ' + e.message
  }
  result.steps.step1 = step1

  if (!step1.passed) return JSON.stringify(result)

  // ========== 步骤2: 蒸馏角色 ==========
  const step2 = { step: 2, name: '蒸馏角色', passed: false, details: '', stages: {} }
  try {
    const text = writingStore.editorContent
    step2.stages.textLength = text.length

    // 调用蒸馏
    const distillResult = await window.silly.character.distill(text, 'deepseek-chat')
    step2.stages.distillSuccess = distillResult?.success
    step2.stages.characterCount = distillResult?.characters?.length || 0
    step2.stages.characterNames = (distillResult?.characters || []).map(c => c.name)

    if (distillResult?.success && distillResult.characters?.length > 0) {
      // 保存到 store 的 previewCharacters
      characterStore.distillState.previewCharacters = distillResult.characters
      step2.stages.previewSet = true
    }

    step2.passed = !!(distillResult?.success && (distillResult?.characters?.length || 0) >= 2)
    step2.details = `蒸馏出 ${distillResult?.characters?.length || 0} 个角色: ${step2.stages.characterNames.join(', ')}`
  } catch (e) {
    step2.details = '异常: ' + e.message + '\n' + e.stack
  }
  result.steps.step2 = step2

  if (!step2.passed) return JSON.stringify(result)

  // ========== 步骤3: 添加秘密并保存 ==========
  const step3 = { step: 3, name: '添加秘密并保存', passed: false, details: '', stages: {} }
  try {
    // 为第一个角色添加秘密
    const chars = characterStore.distillState.previewCharacters
    if (chars.length > 0) {
      const firstChar = chars[0]
      firstChar.secret = '隐藏着十六年前在地下室目睹母亲死亡的创伤记忆'
      step3.stages.modifiedChar = firstChar.name
      step3.stages.secret = firstChar.secret
    }

    // 批量保存所有蒸馏的角色
    const allIds = chars.map(c => c.id)
    await characterStore.saveDistillResults(allIds)
    await characterStore.loadCharacters()
    step3.stages.savedCount = characterStore.characters.length
    step3.stages.savedNames = characterStore.characters.map(c => c.name)

    step3.passed = !!(characterStore.characters.length >= 2)
    step3.details = `保存 ${characterStore.characters.length} 个角色: ${step3.stages.savedNames.join(', ')}`
  } catch (e) {
    step3.details = '异常: ' + e.message + '\n' + e.stack
  }
  result.steps.step3 = step3

  if (!step3.passed) return JSON.stringify(result)

  // ========== 步骤4: 从文本提取设定 ==========
  const step4 = { step: 4, name: '从文本提取设定', passed: false, details: '', stages: {} }
  try {
    const text = writingStore.editorContent
    const beforeCount = (await window.silly.db.worldbook.list(writingStore.currentProjectId)).length
    step4.stages.beforeCount = beforeCount

    const extractCount = await worldbookStore.extractFromText(text, writingStore.currentProjectId)
    step4.stages.extractedCount = extractCount

    await worldbookStore.loadEntries(writingStore.currentProjectId)
    const afterCount = worldbookStore.entries.length
    step4.stages.afterCount = afterCount
    step4.stages.newTitles = worldbookStore.entries.slice(beforeCount).map(e => e.title)

    step4.passed = !!(extractCount > 0 || afterCount > beforeCount)
    step4.details = `提取 ${extractCount} 条, 总计 ${afterCount} 条, 新增: ${step4.stages.newTitles.join(', ')}`
  } catch (e) {
    step4.details = '异常: ' + e.message + '\n' + e.stack
  }
  result.steps.step4 = step4

  if (!step4.passed) return JSON.stringify(result)

  // ========== 步骤5: 新建风格卡"悬疑大师风" ==========
  const step5 = { step: 5, name: '新建风格卡', passed: false, details: '', stages: {} }
  try {
    // 先检查是否已存在"悬疑大师风"
    await styleStore.loadStyleCards()
    let styleCard = styleStore.styleCards.find(s => s.name === '悬疑大师风')

    if (!styleCard) {
      // 创建新风格卡
      styleCard = styleStore.createEmptyStyleCard()
      styleCard.name = '悬疑大师风'
      styleCard.description = '句子短促、多用比喻、结尾留悬念'
      styleCard.sampleText = `用户:写一段悬疑场景
助理:门开了。没有声音。走廊尽头亮着一盏灯，灯下没有人。他屏住呼吸，往前走了三步。地板吱呀响了一声。像是某种信号。
用户:继续
助理:他停下来。身后传来第二个声音——不是地板，是呼吸。有人在他背后。他没有回头。他知道，一旦回头，就再也转不回来了。
用户:再写一段
助理:雨停了。窗外的霓虹灯一闪一闪，像垂死之人最后的心跳。桌上的咖啡凉了，杯壁上凝着水珠。她看了一眼手表。凌晨三点。距离约定的时间已经过去了两个小时。`
      await styleStore.saveStyleCard(styleCard)
      step5.stages.created = true
    } else {
      step5.stages.alreadyExists = true
    }

    step5.stages.styleCardId = styleCard.id
    step5.stages.styleCardName = styleCard.name
    step5.stages.sampleTextLength = styleCard.sampleText?.length || 0

    // 验证风格卡出现在列表中
    await styleStore.loadStyleCards()
    const found = styleStore.styleCards.find(s => s.name === '悬疑大师风')
    step5.stages.foundInList = !!found

    step5.passed = !!found
    step5.details = `风格卡"悬疑大师风"已${step5.stages.created ? '新建' : '存在'}, sampleText=${step5.stages.sampleTextLength}字符`
  } catch (e) {
    step5.details = '异常: ' + e.message + '\n' + e.stack
  }
  result.steps.step5 = step5

  return JSON.stringify(result)
})()
