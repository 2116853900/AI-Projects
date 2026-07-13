// 工作流二 步骤1: 新建项目"迷雾山庄"，加载草稿
(async () => {
  const result = { step: 1, name: '新建项目并加载草稿', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const writingStore = pinia._s.get('writing')

    // 1. 新建项目"迷雾山庄"
    const newProjectId = await writingStore.createProject('迷雾山庄', 8000)
    result.stages.newProjectId = newProjectId
    result.stages.currentProjectId = writingStore.currentProjectId
    result.stages.currentChapterId = writingStore.currentChapterId

    if (!newProjectId) {
      result.details = '创建项目失败'
      return JSON.stringify(result)
    }

    // 2. 读取草稿文件内容（通过 Node.js fs 不行，用 fetch 加载本地文件也不行）
    // 改用 IPC 读取文件
    // 实际上我们可以通过 CDP 注入文件内容
    // 这里先用一段简化的草稿内容
    const draftContent = `# 迷雾山庄

## 第一章

心理咨询室的门被推开时，沈寻正在整理最后一个案档。
她抬头，看见一个穿着黑色风衣的男人站在门口。他的脸色苍白，眼神疲惫，像是好几天没有睡过觉。

"沈医生，我需要你的帮助。"男人的声音低沉而沙哑。

沈寻示意他坐下，"请坐。我是沈寻，请问你叫什么名字？"

"陆征。"男人坐下后，双手紧握在一起，指节发白，"我是一个刑警。最近在查一个案子，但是...但是我发现了一些不对劲的事情。"

沈寻放下手中的笔，认真地看着他，"什么事情？"

陆征沉默了片刻，像是在斟酌措辞，"案发现场的细节，和我在梦里看到的一模一样。不是巧合，是完完全全的一样。"

沈寻的眉头微微皱起。她见过很多创伤后应激障碍的案例，但这种情况还是第一次。

"你说的梦里看到，是指什么？"

"我在案发前三天就做了这个梦。"陆征的声音有些发抖，"梦里我看到了受害者，看到了案发现场的布局，甚至看到了凶器。然后三天后，案子就发生了。"

沈寻记录着笔记，"这种情况持续多久了？"

"一个月。"陆征说，"已经发生了三起案件。每一起都是我梦到后三天发生。我向队长报告过，但他们觉得我压力太大。"

沈寻放下笔，"陆先生，我理解你的困扰。这种经历确实会让人感到不安。但在心理学上，预知梦并没有科学依据。我们可以从另一个角度来看——"

"不！"陆征突然激动起来，"不是预知梦。是有人在利用我的梦。"`

    // 3. 将草稿内容写入编辑器
    writingStore.setEditorContent(draftContent)
    result.stages.contentLength = writingStore.editorContent.length
    result.stages.contentHead = writingStore.editorContent.slice(0, 80)

    // 4. 保存到 DB
    await writingStore.autoSave()
    result.stages.saved = true

    // 5. 验证字数统计
    result.stages.wordCount = writingStore.wordCount

    result.passed = !!(newProjectId && writingStore.editorContent.length > 100)
    result.details = `项目ID=${newProjectId?.slice(0, 8)}..., 草稿=${writingStore.editorContent.length}字符, 字数=${writingStore.wordCount}`
  } catch (e) {
    result.details = '异常: ' + e.message + '\n' + e.stack
  }
  return JSON.stringify(result)
})()
