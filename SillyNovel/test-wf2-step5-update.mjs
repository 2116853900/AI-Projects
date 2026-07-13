// 工作流二 步骤5补充: 更新"悬疑大师风"的 sampleText 为完整3组示例对话
(async () => {
  const result = { step: '5补充', name: '更新风格卡示例', passed: false, details: '', stages: {} }
  try {
    const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
    const styleStore = pinia._s.get('style')
    await styleStore.loadStyleCards()
    const card = styleStore.styleCards.find(s => s.name === '悬疑大师风')
    if (!card) {
      result.details = '找不到风格卡'
      return JSON.stringify(result)
    }

    card.sampleText = `用户:写一段悬疑场景
助理:门开了。没有声音。走廊尽头亮着一盏灯，灯下没有人。他屏住呼吸，往前走了三步。地板吱呀响了一声。像是某种信号。
用户:继续
助理:他停下来。身后传来第二个声音——不是地板，是呼吸。有人在他背后。他没有回头。他知道，一旦回头，就再也转不回来了。
用户:再写一段
助理:雨停了。窗外的霓虹灯一闪一闪，像垂死之人最后的心跳。桌上的咖啡凉了，杯壁上凝着水珠。她看了一眼手表。凌晨三点。距离约定的时间已经过去了两个小时。`

    await styleStore.saveStyleCard(card)
    result.stages.updatedSampleTextLength = card.sampleText.length
    result.stages.hasThreeGroups = (card.sampleText.match(/助理:/g) || []).length >= 3

    result.passed = !!result.stages.hasThreeGroups
    result.details = `sampleText 更新为 ${card.sampleText.length} 字符, 含 ${result.stages.hasThreeGroups ? 3 : 0} 组示例`
  } catch (e) {
    result.details = '异常: ' + e.message
  }
  return JSON.stringify(result)
})()
