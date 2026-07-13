import { contextBridge, ipcRenderer } from 'electron'

const electronAPI = {
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),

  getVersion: () => ipcRenderer.invoke('app:getVersion'),
  getPath: (name: string) => ipcRenderer.invoke('app:getPath', name),

  openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),
  showItemInFolder: (path: string) => ipcRenderer.invoke('shell:showItemInFolder', path),
  openPath: (path: string) => ipcRenderer.invoke('shell:openPath', path),

  openDirectoryDialog: () => ipcRenderer.invoke('dialog:openDirectory'),

  getPowerState: () => ipcRenderer.invoke('system:getPowerState'),
  setAutoStart: (enable: boolean) => ipcRenderer.invoke('app:setAutoStart', enable),
  getAutoStart: () => ipcRenderer.invoke('app:getAutoStart'),

  searchFiles: (options: any) => ipcRenderer.invoke('search:files', options),
  getSearchSuggestions: (keyword: string) => ipcRenderer.invoke('search:suggestions', keyword),
  isSearchAvailable: () => ipcRenderer.invoke('search:isAvailable'),
  isSearchFallback: () => ipcRenderer.invoke('search:isFallback'),

  contentSearchInit: (options: { indexPath: string; memoryMB: number; threads: number }) =>
    ipcRenderer.invoke('search:contentInit', options),
  contentSearchAddDir: (dirPath: string) => ipcRenderer.invoke('search:contentAddDir', dirPath),
  contentSearch: (query: string, maxResults: number) =>
    ipcRenderer.invoke('search:contentSearch', query, maxResults),
  contentSearchStats: () => ipcRenderer.invoke('search:contentStats'),
  contentSearchCommit: () => ipcRenderer.invoke('search:contentCommit'),

  listDirectory: (path: string) => ipcRenderer.invoke('fs:listDirectory', path),
  getDrives: () => ipcRenderer.invoke('fs:getDrives'),
  getFileInfo: (path: string) => ipcRenderer.invoke('fs:getFileInfo', path),
  fileExists: (path: string) => ipcRenderer.invoke('fs:exists', path),
  copyFiles: (sources: string[], dest: string) => ipcRenderer.invoke('fs:copy', sources, dest),
  moveFiles: (sources: string[], dest: string) => ipcRenderer.invoke('fs:move', sources, dest),
  deleteFiles: (paths: string[]) => ipcRenderer.invoke('fs:delete', paths),
  renameFile: (oldPath: string, newName: string) => ipcRenderer.invoke('fs:rename', oldPath, newName),
  createFolder: (parentPath: string, folderName: string) => ipcRenderer.invoke('fs:createFolder', parentPath, folderName),
  openFile: (path: string) => ipcRenderer.invoke('fs:openFile', path),
  openInExplorer: (path: string) => ipcRenderer.invoke('fs:openInExplorer', path),
  showProperties: (path: string) => ipcRenderer.invoke('fs:showProperties', path),
  getFileIcon: (path: string, size: 'small' | 'large') => ipcRenderer.invoke('fs:getFileIcon', path, size),

  on: (channel: string, callback: (...args: unknown[]) => void) => {
    const validChannels = ['window:maximized', 'window:unmaximized', 'system:theme-changed', 'theme:system-changed', 'file:progress', 'power:state-changed']
    if (validChannels.includes(channel)) {
      const subscription = (_event: Electron.IpcRendererEvent, ...args: unknown[]) => callback(...args)
      ipcRenderer.on(channel, subscription)
      return () => { ipcRenderer.removeListener(channel, subscription) }
    }
    return () => {}
  },
  once: (channel: string, callback: (...args: unknown[]) => void) => {
    const validChannels = ['app:ready']
    if (validChannels.includes(channel)) {
      ipcRenderer.once(channel, (_event, ...args) => callback(...args))
    }
  },
}

contextBridge.exposeInMainWorld('electronAPI', electronAPI)

export type ElectronAPI = typeof electronAPI
