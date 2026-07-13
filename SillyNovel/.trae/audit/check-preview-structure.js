// 检查 previewCharacters 完整结构
(async () => {
  const app = document.querySelector('#app').__vue_app__
  const pinia = app.config.globalProperties.$pinia
  const character = pinia._s.get('character')

  const previews = JSON.parse(JSON.stringify(character.distillState?.previewCharacters || []))

  return {
    count: previews.length,
    previews: previews.map(c => ({
      id: c.id,
      name: c.name,
      allKeys: Object.keys(c),
      fieldGroups: c.fieldGroups ? Object.keys(c.fieldGroups) : null,
      fieldGroupsSample: c.fieldGroups ? JSON.stringify(c.fieldGroups).substring(0, 500) : null,
      hasFields: !!c.fields,
      fieldsKeys: c.fields ? Object.keys(c.fields) : null,
      projectId: c.projectId,
    })),
  }
})()
