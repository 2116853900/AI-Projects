// 任务一步骤 3: 蒸馏角色
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const character = pinia._s.get('character')
  const writing = pinia._s.get('writing')

  const projectId = 'dda44eb3-64e0-4c2a-b3d9-cca9cf70c45a'

  // 蒸馏文本
  const distillText = `林晚将镊子放下，摘下口罩。她看着解剖台上的无名女尸，眉头微蹙。"死因不是窒息。"她忽然开口，声音冷静得像在播报天气预报。"颈部勒痕是死后造成的。凶手在掩饰什么。"助手小陈递过报告："林医生，家属认领了，说死者生前有抑郁症。"林晚冷笑一声："抑郁症不会让人在死后再被绳子勒一次。"`

  // 检查 character store 方法
  const methods = Object.keys(character).filter(k => typeof character[k] === 'function')

  // 检查 distillState
  const distillState = character.distillState

  return {
    methods,
    distillState,
    charactersCount: character.characters?.length || 0,
  }
})()
