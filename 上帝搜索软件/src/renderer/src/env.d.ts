/// <reference types="vite/client" />

import type { FileItem, SearchOptions } from './types'

interface ImportMetaEnv {
  readonly VITE_DEV_SERVER_URL: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface FileInfo {
  name: string
  path: string
  size: number
  dateModified: number
  dateCreated: number
  isDirectory: boolean
  extension: string
  isHidden: boolean
}

interface DriveInfo {
  name: string
  path: string
  type: string
  freeSpace: number
  totalSpace: number
}

interface FileOperationResult {
  success: number
  failed: number
  errors: string[]
}

interface ListDirectoryResult {
  error: string | null
  files: FileInfo[]
}

interface ElectronAPI {
  minimize: () => Promise<void>
  maximize: () => Promise<void>
  close: () => Promise<void>
  isMaximized: () => Promise<boolean>
  getVersion: () => Promise<string>
  getPath: (name: string) => Promise<string>
  openExternal: (url: string) => Promise<void>
  showItemInFolder: (path: string) => Promise<void>
  openPath: (path: string) => Promise<string>
  openDirectoryDialog: () => Promise<string | null>
  getPowerState: () => Promise<{ onBattery: boolean; isCharging: boolean }>
  setAutoStart: (enable: boolean) => Promise<void>
  getAutoStart: () => Promise<boolean>
  listDirectory: (path: string) => Promise<ListDirectoryResult>
  getDrives: () => Promise<DriveInfo[]>
  getFileInfo: (path: string) => Promise<FileInfo | null>
  fileExists: (path: string) => Promise<boolean>
  copyFiles: (sources: string[], dest: string) => Promise<FileOperationResult>
  moveFiles: (sources: string[], dest: string) => Promise<FileOperationResult>
  deleteFiles: (paths: string[]) => Promise<FileOperationResult>
  renameFile: (oldPath: string, newName: string) => Promise<boolean>
  createFolder: (parentPath: string, folderName: string) => Promise<string | null>
  openFile: (path: string) => Promise<void>
  openInExplorer: (path: string) => Promise<void>
  showProperties: (path: string) => Promise<void>
  getFileIcon: (path: string, size: 'small' | 'large') => Promise<string | null>
  searchFiles: (options: SearchOptions) => Promise<FileItem[]>
  getSearchSuggestions: (keyword: string) => Promise<string[]>
  isSearchAvailable: () => Promise<boolean>
  isSearchFallback: () => Promise<boolean>
  contentSearchInit: (options: { indexPath: string; memoryMB: number; threads: number }) => Promise<boolean>
  contentSearchAddDir: (dirPath: string) => Promise<number>
  contentSearch: (query: string, maxResults: number) => Promise<Array<{file_path: string; file_name: string; score: number; snippet: string; size_bytes: number; modified_ts: number}>>
  contentSearchStats: () => Promise<{num_docs: number; num_segments: number; index_size_bytes: number}>
  contentSearchCommit: () => Promise<void>
  on: (channel: string, callback: (...args: unknown[]) => void) => () => void
  once: (channel: string, callback: (...args: unknown[]) => void) => void
  invoke: (channel: string, ...args: unknown[]) => Promise<unknown>
  send: (channel: string, ...args: unknown[]) => void
  removeAllListeners: (channel: string) => void
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}
