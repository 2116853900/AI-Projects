import { useCallback, useEffect, useRef } from 'react'
import { useLayoutStore } from '../../stores/layoutStore'
import { useFileStore } from '../../stores/fileStore'
import { useSearchStore } from '../../stores/searchStore'
import { FileList, ViewToggle } from '../files'
import ContentSearchResults from '../search/ContentSearchResults'
import { DropTarget } from '../dnd'
import TabBar from './TabBar'
import type { PanelState, FileItem } from '../../types'

function PanelContainer() {
  const panels = useLayoutStore(s => s.panels)
  const setPanelWidth = useLayoutStore(s => s.setPanelWidth)
  const draggingRef = useRef<{ panelId: string; startX: number; startWidth: number } | null>(null)

  const handleResizeStart = useCallback((panelId: string, e: React.MouseEvent) => {
    e.preventDefault()
    const panel = panels.find(p => p.id === panelId)
    if (!panel) return
    draggingRef.current = { panelId, startX: e.clientX, startWidth: panel.width }

    const handleMove = (ev: MouseEvent) => {
      if (!draggingRef.current) return
      const delta = ev.clientX - draggingRef.current.startX
      const newWidth = Math.max(180, draggingRef.current.startWidth + delta)
      setPanelWidth(draggingRef.current.panelId, newWidth)
    }
    const handleUp = () => {
      draggingRef.current = null
      document.removeEventListener('mousemove', handleMove)
      document.removeEventListener('mouseup', handleUp)
    }
    document.addEventListener('mousemove', handleMove)
    document.addEventListener('mouseup', handleUp)
  }, [panels, setPanelWidth])

  return (
    <div style={{
      flex: 1,
      display: 'flex',
      overflow: 'hidden',
      minHeight: 0,
    }}>
      {panels.map((panel, index) => (
        <div key={panel.id} style={{
          width: panel.width,
          minWidth: 180,
          display: 'flex',
          flexDirection: 'column',
          borderRight: index < panels.length - 1 ? '1px solid var(--border-secondary)' : 'none',
          overflow: 'hidden',
          transition: draggingRef.current ? 'none' : 'width var(--transition-normal)',
        }}>
          <TabBar panel={panel} />
          <PanelContent panel={panel} />
        </div>
      ))}
      {panels.map((panel, index) => (
        index < panels.length - 1 && (
          <div
            key={`resize-${panel.id}`}
            onMouseDown={(e) => handleResizeStart(panel.id, e)}
            style={{
              width: 4,
              cursor: 'col-resize',
              flexShrink: 0,
              background: 'transparent',
              transition: 'background var(--transition-fast)',
              position: 'relative',
              zIndex: 10,
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-accent)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
          />
        )
      ))}
    </div>
  )
}

function PanelContent({ panel }: { panel: PanelState }) {
  const activeTab = panel.tabs.find(t => t.id === panel.activeTabId)
  const files = useFileStore(s => s.files)
  const setFiles = useFileStore(s => s.setFiles)
  const query = useSearchStore(s => s.query)

  useEffect(() => {
    if (activeTab?.path && activeTab.path !== '::{20D04FE0-3AEA-1069-A2D8-08002B30309D}') {
      window.electronAPI?.listDirectory(activeTab.path).then(result => {
        if (result?.files) setFiles(result.files)
      })
    } else {
      window.electronAPI?.getDrives().then(drives => {
        const driveItems: FileItem[] = drives.map(d => ({
          name: d.name,
          path: d.path,
          size: d.totalSpace,
          dateModified: Date.now(),
          isDirectory: true,
          extension: '',
          icon: undefined
        }))
        setFiles(driveItems)
      })
    }
  }, [activeTab?.path, setFiles])

  if (query.mode === 'content' && query.keyword) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bg-tertiary)' }}>
        <ContentSearchResults />
      </div>
    )
  }

  return (
    <DropTarget
      onDrop={async (paths, operation) => {
        let targetDir = activeTab?.path || ''
        if (targetDir === '::{20D04FE0-3AEA-1069-A2D8-08002B30309D}') return
        switch (operation) {
          case 'copy':
            await window.electronAPI?.copyFiles(paths, targetDir)
            break
          case 'move':
            await window.electronAPI?.moveFiles(paths, targetDir)
            break
          case 'shortcut':
            break
        }
        if (activeTab?.path) {
          window.electronAPI?.listDirectory(activeTab.path).then(result => {
            if (result?.files) setFiles(result.files)
          })
        }
      }}
      style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bg-tertiary)' }}
    >
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '4px 12px',
        borderBottom: '1px solid var(--border-secondary)',
        minHeight: 30,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', overflow: 'hidden', flex: 1 }}>
          {activeTab && activeTab.path !== '::{20D04FE0-3AEA-1069-A2D8-08002B30309D}' && activeTab.path.split('\\').filter(Boolean).map((segment, i, arr) => (
            <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              {i > 0 && <span>›</span>}
              <span style={{ color: i === arr.length - 1 ? 'var(--text-primary)' : 'var(--text-tertiary)', fontWeight: i === arr.length - 1 ? 500 : 400, whiteSpace: 'nowrap' }}>{segment}</span>
            </span>
          ))}
          {activeTab?.path === '::{20D04FE0-3AEA-1069-A2D8-08002B30309D}' && <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>此电脑</span>}
        </div>
        <ViewToggle mode={activeTab?.viewMode || 'grid'} onChange={(mode) => {
          useLayoutStore.getState().updateTabState(panel.id, activeTab!.id, { viewMode: mode })
        }} />
      </div>
      <FileList panelId={panel.id} files={files} viewMode={activeTab?.viewMode || 'grid'} />
    </DropTarget>
  )
}

export default PanelContainer
