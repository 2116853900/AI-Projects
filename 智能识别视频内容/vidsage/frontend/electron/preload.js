const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('vidsage', {
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  },

  app: {
    getVersion: () => ipcRenderer.invoke('app:getVersion'),
    getBackendUrl: () => ipcRenderer.invoke('app:getBackendUrl'),
  },

  dialog: {
    openDirectory: () => ipcRenderer.invoke('dialog:openDirectory'),
    openOutputDirectory: () => ipcRenderer.invoke('dialog:openOutputDirectory'),
  },

  on: (channel, callback) => {
    const validChannels = ['backend:status', 'app:update-available']
    if (validChannels.includes(channel)) {
      const subscription = (_event, ...args) => callback(...args)
      ipcRenderer.on(channel, subscription)
      return () => {
        ipcRenderer.removeListener(channel, subscription)
      }
    }
  },

  send: (channel, data) => {
    const validChannels = ['analysis:start', 'analysis:cancel', 'settings:save']
    if (validChannels.includes(channel)) {
      ipcRenderer.send(channel, data)
    }
  },

  invoke: (channel, data) => {
    const validChannels = ['dialog:openFile', 'dialog:openDirectory', 'dialog:openOutputDirectory', 'file:getInfo']
    if (validChannels.includes(channel)) {
      return ipcRenderer.invoke(channel, data)
    }
    return Promise.reject(new Error(`Invalid channel: ${channel}`))
  },
})
