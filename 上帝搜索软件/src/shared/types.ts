export interface FileItem {
  name: string
  path: string
  size: number
  dateModified: number
  dateCreated: number
  isDirectory: boolean
  extension: string
  icon?: string
}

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

export interface ContentSearchResult {
  file_path: string
  file_name: string
  score: number
  snippet: string
  size_bytes: number
  modified_ts: number
}

export interface ContentIndexStats {
  num_docs: number
  num_segments: number
  index_size_bytes: number
}

export interface ContentSearchInitOptions {
  indexPath: string
  memoryMB: number
  threads: number
}
