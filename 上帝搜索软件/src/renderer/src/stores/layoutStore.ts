import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { PanelState, TabState } from '../types'

function createTabIdCounter() {
  let counter = Date.now()
  return () => `tab-${++counter}`
}
function createPanelIdCounter() {
  let counter = Date.now() + 1000000
  return () => `panel-${++counter}`
}

const genTabId = createTabIdCounter()
const genPanelId = createPanelIdCounter()

function createDefaultTab(path = '::{20D04FE0-3AEA-1069-A2D8-08002B30309D}', title = '此电脑'): TabState {
  return {
    id: genTabId(),
    title,
    path,
    scrollPosition: 0,
    selectedFiles: [],
    sortBy: 'name',
    sortOrder: 'asc',
    viewMode: 'grid'
  }
}

interface LayoutState {
  panels: PanelState[]
  maxPanels: number
  addPanel: (path?: string, title?: string) => void
  removePanel: (panelId: string) => void
  addTab: (panelId: string, path?: string, title?: string) => void
  removeTab: (panelId: string, tabId: string) => void
  setActiveTab: (panelId: string, tabId: string) => void
  moveTab: (fromPanelId: string, toPanelId: string, tabId: string) => void
  reorderTab: (panelId: string, fromIndex: number, toIndex: number) => void
  updateTabState: (panelId: string, tabId: string, updates: Partial<TabState>) => void
  setPanelWidth: (panelId: string, width: number) => void
  getActiveTab: (panelId: string) => TabState | undefined
  closeOtherTabs: (panelId: string, tabId: string) => void
  closeTabsToRight: (panelId: string, tabId: string) => void
}

function createDefaultPanels(): PanelState[] {
  const tab1 = createDefaultTab()
  const tab2 = createDefaultTab()
  const tab3 = createDefaultTab()
  return [
    { id: genPanelId(), tabs: [tab1], activeTabId: tab1.id, width: 250 },
    { id: genPanelId(), tabs: [tab2], activeTabId: tab2.id, width: 450 },
    { id: genPanelId(), tabs: [tab3], activeTabId: tab3.id, width: 400 }
  ]
}

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set, get) => ({
      panels: createDefaultPanels(),
      maxPanels: 5,
      addPanel: (path, title) =>
        set((s) => {
          if (s.panels.length >= s.maxPanels) return s
          const tab = createDefaultTab(path, title)
          return {
            panels: [
              ...s.panels,
              { id: genPanelId(), tabs: [tab], activeTabId: tab.id, width: 350 }
            ]
          }
        }),
      removePanel: (panelId) =>
        set((s) => ({ panels: s.panels.filter((p) => p.id !== panelId) })),
      addTab: (panelId, path, title) =>
        set((s) => ({
          panels: s.panels.map((p) => {
            if (p.id !== panelId) return p
            const tab = createDefaultTab(path, title)
            return { ...p, tabs: [...p.tabs, tab], activeTabId: tab.id }
          })
        })),
      removeTab: (panelId, tabId) =>
        set((s) => ({
          panels: s.panels.map((p) => {
            if (p.id !== panelId) return p
            const newTabs = p.tabs.filter((t) => t.id !== tabId)
            if (newTabs.length === 0) return p
            const newActiveId =
              p.activeTabId === tabId ? newTabs[newTabs.length - 1].id : p.activeTabId
            return { ...p, tabs: newTabs, activeTabId: newActiveId }
          })
        })),
      setActiveTab: (panelId, tabId) =>
        set((s) => ({
          panels: s.panels.map((p) => (p.id === panelId ? { ...p, activeTabId: tabId } : p))
        })),
      moveTab: (fromPanelId, toPanelId, tabId) =>
        set((s) => {
          const fromPanel = s.panels.find((p) => p.id === fromPanelId)
          if (!fromPanel) return s
          const tab = fromPanel.tabs.find((t) => t.id === tabId)
          if (!tab) return s
          return {
            panels: s.panels.map((p) => {
              if (p.id === fromPanelId) {
                const newTabs = p.tabs.filter((t) => t.id !== tabId)
                if (newTabs.length === 0) return p
                const newActiveId = p.activeTabId === tabId ? newTabs[newTabs.length - 1].id : p.activeTabId
                return { ...p, tabs: newTabs, activeTabId: newActiveId }
              }
              if (p.id === toPanelId) {
                return { ...p, tabs: [...p.tabs, { ...tab }], activeTabId: tab.id }
              }
              return p
            })
          }
        }),
      reorderTab: (panelId, fromIndex, toIndex) =>
        set((s) => ({
          panels: s.panels.map((p) => {
            if (p.id !== panelId) return p
            const newTabs = [...p.tabs]
            const [moved] = newTabs.splice(fromIndex, 1)
            newTabs.splice(toIndex, 0, moved)
            return { ...p, tabs: newTabs }
          })
        })),
      updateTabState: (panelId, tabId, updates) =>
        set((s) => ({
          panels: s.panels.map((p) => {
            if (p.id !== panelId) return p
            return {
              ...p,
              tabs: p.tabs.map((t) => (t.id === tabId ? { ...t, ...updates } : t))
            }
          })
        })),
      setPanelWidth: (panelId, width) =>
        set((s) => ({
          panels: s.panels.map((p) => (p.id === panelId ? { ...p, width } : p))
        })),
      getActiveTab: (panelId) => {
        const panel = get().panels.find((p) => p.id === panelId)
        if (!panel) return undefined
        return panel.tabs.find((t) => t.id === panel.activeTabId)
      },
      closeOtherTabs: (panelId, tabId) =>
        set((s) => ({
          panels: s.panels.map((p) => {
            if (p.id !== panelId) return p
            const tab = p.tabs.find((t) => t.id === tabId)
            if (!tab) return p
            return { ...p, tabs: [tab], activeTabId: tabId }
          })
        })),
      closeTabsToRight: (panelId, tabId) =>
        set((s) => ({
          panels: s.panels.map((p) => {
            if (p.id !== panelId) return p
            const idx = p.tabs.findIndex((t) => t.id === tabId)
            if (idx === -1) return p
            const newTabs = p.tabs.slice(0, idx + 1)
            return { ...p, tabs: newTabs, activeTabId: tabId }
          })
        }))
    }),
    { name: 'layout-storage' }
  )
)
