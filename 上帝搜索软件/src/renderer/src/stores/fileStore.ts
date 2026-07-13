import { create } from 'zustand'
import type { FileItem } from '../types'

interface FileState {
  currentPath: string
  files: FileItem[]
  selectedFiles: string[]
  clipboard: { files: string[]; operation: 'copy' | 'cut' } | null
  setCurrentPath: (path: string) => void
  setFiles: (files: FileItem[]) => void
  toggleSelect: (path: string) => void
  selectRange: (from: number, to: number) => void
  selectAll: () => void
  clearSelection: () => void
  setClipboard: (clipboard: FileState['clipboard']) => void
}

export const useFileStore = create<FileState>()((set, get) => ({
  currentPath: '',
  files: [],
  selectedFiles: [],
  clipboard: null,
  setCurrentPath: (currentPath) => set({ currentPath }),
  setFiles: (files) => set({ files, selectedFiles: [] }),
  toggleSelect: (path) =>
    set((s) => ({
      selectedFiles: s.selectedFiles.includes(path)
        ? s.selectedFiles.filter((p) => p !== path)
        : [...s.selectedFiles, path]
    })),
  selectRange: (from, to) => {
    const { files } = get()
    const start = Math.min(from, to)
    const end = Math.max(from, to)
    const paths = files.slice(start, end + 1).map((f) => f.path)
    set({ selectedFiles: paths })
  },
  selectAll: () => set((s) => ({ selectedFiles: s.files.map((f) => f.path) })),
  clearSelection: () => set({ selectedFiles: [] }),
  setClipboard: (clipboard) => set({ clipboard })
}))
