// 检查 window.silly 的实际 API 命名空间和方法
(async () => {
  const api = {}
  const namespaces = Object.keys(window.silly || {})
  api.namespaces = namespaces
  api.methods = {}
  for (const ns of namespaces) {
    const obj = window.silly[ns]
    if (obj && typeof obj === 'object') {
      api.methods[ns] = Object.keys(obj).filter(k => typeof obj[k] === 'function')
    }
  }
  // 同时检查 store 中的方法
  const getStore = (name) => {
    const app = document.querySelector('#app').__vue_app__
    return app.config.globalProperties.$pinia._s.get(name)
  }
  const stores = {}
  for (const name of ['writing', 'character', 'worldbook', 'style', 'theater', 'project', 'config']) {
    const s = getStore(name)
    if (s) {
      stores[name] = Object.keys(s).filter(k => typeof s[k] === 'function').slice(0, 30)
    }
  }
  api.stores = stores
  return api
})()
