// 步骤 0: 检查 Pinia store 访问方式
const app = document.querySelector('#app').__vue_app__
const pinia = app.config.globalProperties.$pinia
const stores = {}
for (const [id, state] of Object.entries(pinia.state.value)) {
  stores[id] = Object.keys(state).slice(0, 30)
}
JSON.stringify({
  piniaExists: !!pinia,
  storeIds: Object.keys(stores),
  stores
})
