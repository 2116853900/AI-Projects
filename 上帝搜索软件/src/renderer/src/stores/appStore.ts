import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface AppState {
  isSettingsOpen: boolean
  sidebarCollapsed: boolean
  statusText: string
  indexProgress: number
  setSettingsOpen: (open: boolean) => void
  toggleSidebar: () => void
  setStatusText: (text: string) => void
  setIndexProgress: (progress: number) => void
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      isSettingsOpen: false,
      sidebarCollapsed: false,
      statusText: '就绪',
      indexProgress: 0,
      setSettingsOpen: (open) => set({ isSettingsOpen: open }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setStatusText: (text) => set({ statusText: text }),
      setIndexProgress: (progress) => set({ indexProgress: progress })
    }),
    {
      name: 'app-storage',
      partialize: (state) => ({ sidebarCollapsed: state.sidebarCollapsed }),
      // Don't persist transient UI state (statusText, indexProgress, isSettingsOpen)
    }
  )
)
