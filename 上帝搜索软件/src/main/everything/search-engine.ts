import { everythingClient } from './everything-client'
import type { EverythingQuery, EverythingResult } from './everything-client'
import type { FileItem } from '../../shared/types'

const FILE_TYPE_MAP: Record<string, string[]> = {
  video: ['mp4', 'mkv', 'mov', 'avi', 'wmv', 'flv', 'webm', 'm4v', 'mpg', 'mpeg', '3gp'],
  document: ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'pdf', 'txt', 'md', 'rtf', 'odt', 'csv', 'json', 'xml', 'log'],
  folder: [],
  application: ['exe', 'lnk', 'msi', 'bat', 'cmd', 'ps1'],
  archive: ['zip', 'rar', '7z', 'tar', 'gz', 'xz', 'bz2', 'iso']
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

const SORT_MAP: Record<string, string> = {
  name: 'name',
  path: 'path',
  size: 'size',
  dateModified: 'dateModified'
}

class SearchEngine {
  isAvailable(): boolean {
    return everythingClient.isAvailable()
  }

  isFallback(): boolean {
    return everythingClient.isFallbackActive()
  }

  async searchFiles(options: SearchOptions): Promise<FileItem[]> {
    const query = this.buildQuery(options)
    const rawResults = await everythingClient.search(query)
    return this.transformResults(rawResults, options)
  }

  private buildQuery(options: SearchOptions): EverythingQuery {
    let search = options.keyword || '*'

    if (options.fileType && options.fileType !== 'all') {
      if (options.fileType === 'folder') {
        search = `folder: ${search}`
      } else {
        const extensions = FILE_TYPE_MAP[options.fileType]
        if (extensions && extensions.length > 0) {
          const extFilter = extensions.map(ext => `*.${ext}`).join('|')
          search = `ext:${extFilter} ${search}`
        }
      }
    }

    if (options.customExtensions && options.customExtensions.length > 0) {
      const extFilter = options.customExtensions.map(ext => `*.${ext}`).join('|')
      search = `ext:${extFilter} ${search}`
    }

    if (options.sizeMin !== undefined) {
      search = `size:>${options.sizeMin} ${search}`
    }
    if (options.sizeMax !== undefined) {
      search = `size:<${options.sizeMax} ${search}`
    }

    if (options.dateFrom) {
      const dateStr = this.formatEverythingDate(new Date(options.dateFrom))
      search = `datemodified:>=${dateStr} ${search}`
    }
    if (options.dateTo) {
      const dateStr = this.formatEverythingDate(new Date(options.dateTo))
      search = `datemodified:<=${dateStr} ${search}`
    }

    if (options.searchPath) {
      search = `"${options.searchPath}" ${search}`
    }

    return {
      search: search.trim(),
      maxResults: options.maxResults || 500,
      sort: SORT_MAP[options.sortBy || 'name'] as EverythingQuery['sort'],
      ascending: options.sortOrder === 'asc',
      matchPath: false,
      matchCase: false
    }
  }

  private transformResults(raw: EverythingResult[], _options: SearchOptions): FileItem[] {
    return raw.map(r => ({
      name: r.name,
      path: r.fullPath,
      size: r.size,
      dateModified: r.dateModified,
      dateCreated: r.dateCreated,
      isDirectory: (r.attributes & 0x10) !== 0,
      extension: r.name.lastIndexOf('.') > 0 ? r.name.split('.').pop()?.toLowerCase() || '' : '',
      icon: undefined
    }))
  }

  private formatEverythingDate(date: Date): string {
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const d = String(date.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }

  async getSuggestions(keyword: string): Promise<string[]> {
    if (!keyword) return []
    const results = await this.searchFiles({ keyword, maxResults: 10, sortBy: 'name', sortOrder: 'asc' })
    return results.map(r => r.name)
  }
}

export const searchEngine = new SearchEngine()
export default SearchEngine
