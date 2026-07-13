import { useState } from 'react'
import { useLayoutStore } from '../../stores/layoutStore'
import ContextMenu, { type ContextMenuItem } from '../ui/ContextMenu'
import type { PanelState, TabState } from '../../types'

function TabBar({ panel }: { panel: PanelState }) {
  const addTab = useLayoutStore(s => s.addTab)
  const removeTab = useLayoutStore(s => s.removeTab)
  const setActiveTab = useLayoutStore(s => s.setActiveTab)
  const closeOtherTabs = useLayoutStore(s => s.closeOtherTabs)
  const closeTabsToRight = useLayoutStore(s => s.closeTabsToRight)
  const reorderTab = useLayoutStore(s => s.reorderTab)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; tabId: string } | null>(null)
  const [dragTabId, setDragTabId] = useState<string | null>(null)

  const handleTabContextMenu = (e: React.MouseEvent, tabId: string) => {
    e.preventDefault()
    setContextMenu({ x: e.clientX, y: e.clientY, tabId })
  }

  const getContextMenuItems = (tabId: string): ContextMenuItem[] => {
    const tabsCount = panel.tabs.length
    const tabIndex = panel.tabs.findIndex(t => t.id === tabId)
    return [
      { label: '新建标签页', onClick: () => addTab(panel.id) },
      { label: '', separator: true },
      { label: '关闭标签页', onClick: () => removeTab(panel.id, tabId), disabled: tabsCount <= 1 },
      { label: '关闭其他标签页', onClick: () => closeOtherTabs(panel.id, tabId), disabled: tabsCount <= 1 },
      { label: '关闭右侧标签页', onClick: () => closeTabsToRight(panel.id, tabId), disabled: tabIndex >= tabsCount - 1 },
    ]
  }

  const handleDragStart = (tabId: string) => {
    setDragTabId(tabId)
  }

  const handleDragOver = (e: React.DragEvent, targetId: string) => {
    e.preventDefault()
    if (dragTabId && dragTabId !== targetId) {
      const fromIndex = panel.tabs.findIndex(t => t.id === dragTabId)
      const toIndex = panel.tabs.findIndex(t => t.id === targetId)
      if (fromIndex !== -1 && toIndex !== -1) {
        reorderTab(panel.id, fromIndex, toIndex)
      }
    }
  }

  return (
    <>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        background: 'var(--bg-tertiary)',
        borderBottom: '1px solid var(--border-secondary)',
        minHeight: 34,
        overflow: 'hidden',
      }}>
        <div style={{
          flex: 1,
          display: 'flex',
          overflowX: 'auto',
          overflowY: 'hidden',
          scrollbarWidth: 'none',
        }}>
          {panel.tabs.map(tab => (
            <TabItem
              key={tab.id}
              tab={tab}
              isActive={tab.id === panel.activeTabId}
              onClick={() => setActiveTab(panel.id, tab.id)}
              onContextMenu={(e) => handleTabContextMenu(e, tab.id)}
              onClose={() => removeTab(panel.id, tab.id)}
              canClose={panel.tabs.length > 1}
              onDragStart={() => handleDragStart(tab.id)}
              onDragOver={(e) => handleDragOver(e, tab.id)}
            />
          ))}
        </div>
        <button
          onClick={() => addTab(panel.id)}
          style={{
            flexShrink: 0,
            width: 28, height: 28,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'transparent', border: 'none', cursor: 'pointer',
            color: 'var(--text-tertiary)', borderRadius: 'var(--radius-sm)',
            fontSize: 16,
            margin: '0 4px',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-hover)' }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
        >
          +
        </button>
      </div>
      {contextMenu && (
        <ContextMenu
          items={getContextMenuItems(contextMenu.tabId)}
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
        />
      )}
    </>
  )
}

function TabItem({
  tab, isActive, onClick, onContextMenu, onClose, canClose, onDragStart, onDragOver
}: {
  tab: TabState
  isActive: boolean
  onClick: () => void
  onContextMenu: (e: React.MouseEvent) => void
  onClose: () => void
  canClose: boolean
  onDragStart: () => void
  onDragOver: (e: React.DragEvent) => void
}) {
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onClick={onClick}
      onContextMenu={onContextMenu}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        padding: '0 8px 0 12px',
        height: 32,
        minWidth: 100,
        maxWidth: 200,
        background: isActive ? 'var(--bg-primary)' : 'transparent',
        borderRight: '1px solid var(--border-secondary)',
        cursor: 'pointer',
        userSelect: 'none',
        flexShrink: 0,
        transition: 'background var(--transition-fast)',
        fontSize: 'var(--font-size-sm)',
        color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
        fontFamily: 'var(--font-family)',
      }}
    >
      <span style={{
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        flex: 1,
      }}>
        {tab.title}
      </span>
      {canClose && (
        <button
          onClick={(e) => { e.stopPropagation(); onClose() }}
          style={{
            width: 18, height: 18,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'transparent', border: 'none', cursor: 'pointer',
            color: 'var(--text-tertiary)', borderRadius: 'var(--radius-sm)',
            fontSize: 10,
            flexShrink: 0,
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-hover)' }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
        >
          ✕
        </button>
      )}
    </div>
  )
}

export default TabBar
