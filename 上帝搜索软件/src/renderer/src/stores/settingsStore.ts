import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Settings } from '../types'

function getDefaultThreads(): number {
  try {
    const cpus = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4
    return Math.max(4, Math.min(32, cpus * 2))
  } catch {
    return 4
  }
}

function getDefaultMemoryLimitMB(): number {
  try {
    // Default to 2GB, reasonable for most systems
    return 2048
  } catch {
    return 1024
  }
}

const defaultSettings: Settings = {
  theme: 'system',
  accentColor: '#0078D4',
  fontSize: 14,
  thumbnailSize: 128,
  indexDirectories: [],
  excludePatterns: ['**/node_modules/**', '**/AppData/**', '**/.git/**'],
  gpuAcceleration: true,
  indexThreads: getDefaultThreads(),
  indexMemoryLimitMB: getDefaultMemoryLimitMB(),
  startOnBoot: false,
  minimizeToTray: true,
  shortcuts: {
    'global-search': 'Ctrl+Shift+F'
  }
}

interface SettingsState {
  settings: Settings
  updateSettings: (partial: Partial<Settings>) => void
  resetSettings: () => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      settings: { ...defaultSettings },
      updateSettings: (partial) => set((s) => ({ settings: { ...s.settings, ...partial } })),
      resetSettings: () => set({ settings: { ...defaultSettings } })
    }),
    { name: 'settings-storage' }
  )
)
