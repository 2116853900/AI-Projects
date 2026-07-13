import { create } from 'zustand'
import type { SearchQuery, FileItem } from '../types'

export interface ContentSearchResult {
  file_path: string
  file_name: string
  score: number
  snippet: string
  size_bytes: number
  modified_ts: number
}

interface SearchState {
  query: SearchQuery
  results: FileItem[]
  isSearching: boolean
  suggestions: string[]
  contentResults: ContentSearchResult[]
  isContentSearching: boolean
  setQuery: (query: Partial<SearchQuery>) => void
  setResults: (results: FileItem[]) => void
  setIsSearching: (searching: boolean) => void
  setSuggestions: (suggestions: string[]) => void
  setContentResults: (results: ContentSearchResult[]) => void
  setIsContentSearching: (searching: boolean) => void
  clearSearch: () => void
}

const defaultQuery: SearchQuery = {
  keyword: '',
  mode: 'filename',
  fileType: 'all',
  searchScope: 'global'
}

export const useSearchStore = create<SearchState>()((set) => ({
  query: { ...defaultQuery },
  results: [],
  isSearching: false,
  suggestions: [],
  contentResults: [],
  isContentSearching: false,
  setQuery: (partial) => set((s) => ({ query: { ...s.query, ...partial } })),
  setResults: (results) => set({ results }),
  setIsSearching: (isSearching) => set({ isSearching }),
  setSuggestions: (suggestions) => set({ suggestions }),
  setContentResults: (contentResults) => set({ contentResults }),
  setIsContentSearching: (isContentSearching) => set({ isContentSearching }),
  clearSearch: () => set({ query: { ...defaultQuery }, results: [], suggestions: [], contentResults: [] })
}))
