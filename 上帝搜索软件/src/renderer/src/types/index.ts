// Re-export FileItem from shared types to avoid duplication
export type { FileItem, SearchOptions as SharedSearchOptions } from '../../../shared/types'

export interface SearchOptions {
  keyword: string
  fileType?: string
  customExtensions?: string[]
  sizeMin?: number
  sizeMax?: number
  dateFrom?: number
  dateTo?: number
  searchPath?: string
  maxResults?: number
  sortBy?: 'name' | 'path' | 'size' | 'dateModified'
  sortOrder?: 'asc' | 'desc'
}

export interface SearchQuery {
  keyword: string
  mode: 'filename' | 'content'
  fileType: string
  sizeMin?: number
  sizeMax?: number
  dateFrom?: number
  dateTo?: number
  searchScope: 'global' | 'current-panel' | 'specific-folder'
  specificFolder?: string
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
}

export interface TabState {
  id: string
  title: string
  path: string
  scrollPosition: number
  selectedFiles: string[]
  sortBy: 'name' | 'path' | 'dateModified' | 'size'
  sortOrder: 'asc' | 'desc'
  viewMode: 'grid' | 'list'
}

export interface PanelState {
  id: string
  tabs: TabState[]
  activeTabId: string
  width: number
}

export type Theme = 'light' | 'dark' | 'system'

export interface Settings {
  theme: Theme
  accentColor: string
  fontSize: number
  thumbnailSize: 96 | 128 | 192
  indexDirectories: string[]
  excludePatterns: string[]
  gpuAcceleration: boolean
  indexThreads: number
  indexMemoryLimitMB: number
  startOnBoot: boolean
  minimizeToTray: boolean
  shortcuts: Record<string, string>
}

export type FileOperation = 'copy' | 'move' | 'shortcut'

export interface DriveInfo {
  name: string
  path: string
  type: string
  freeSpace: number
  totalSpace: number
}
