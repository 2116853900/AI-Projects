import { useState, useEffect, useCallback } from 'react'
import { useAppStore } from '../../stores/appStore'
import { useLayoutStore } from '../../stores/layoutStore'
import { DropTarget } from '../dnd'
import type { DriveInfo } from '../../types'

function Sidebar() {
  const collapsed = useAppStore(s => s.sidebarCollapsed)
  const toggleSidebar = useAppStore(s => s.toggleSidebar)
  const addPanel = useLayoutStore(s => s.addPanel)
  const [drives, setDrives] = useState<DriveInfo[]>([])
  const [favorites, setFavorites] = useState<string[]>([])
  const [quickAccessPaths, setQuickAccessPaths] = useState<Record<string, string>>({})

  useEffect(() => {
    window.electronAPI?.getDrives().then(setDrives)
    const stored = localStorage.getItem('favorites')
    if (stored) setFavorites(JSON.parse(stored))

    const resolvePaths = async () => {
      const paths: Record<string, string> = {}
      const keys = ['home', 'downloads', 'documents', 'music', 'pictures', 'videos', 'desktop']
      for (const key of keys) {
        try {
          paths[key] = await window.electronAPI?.getPath(key) || ''
        } catch {
          paths[key] = ''
        }
      }
      setQuickAccessPaths(paths)
    }
    resolvePaths()
  }, [])

  const width = collapsed ? 'var(--sidebar-collapsed-width)' : 'var(--sidebar-width)'

  const handleDrop = useCallback(async (paths: string[], targetDir: string, operation: 'copy' | 'move' | 'shortcut') => {
    if (!targetDir) return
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
  }, [])

  return (
    <div style={{
      width,
      minWidth: width,
      background: 'var(--bg-secondary)',
      backdropFilter: 'blur(20px)',
      WebkitBackdropFilter: 'blur(20px)',
      borderRight: '1px solid var(--border-secondary)',
      display: 'flex',
      flexDirection: 'column',
      transition: 'width var(--transition-normal)',
      overflow: 'hidden',
      userSelect: 'none',
    }}>
      <button onClick={toggleSidebar} style={{
        alignSelf: 'flex-end', padding: 8, margin: 4,
        background: 'transparent', border: 'none', cursor: 'pointer',
        color: 'var(--text-tertiary)', borderRadius: 'var(--radius-sm)',
      }}>
        {collapsed ? '☰' : '✕'}
      </button>

      {!collapsed && (
        <div style={{ flex: 1, overflow: 'auto', padding: '0 8px' }}>
          <SidebarSection title="快速访问">
            <SidebarItem icon="🏠" label="主目录" droppablePath={quickAccessPaths.home} onDrop={handleDrop} onClick={() => addPanel(quickAccessPaths.home, '主目录')} />
            <SidebarItem icon="🖥️" label="此电脑" onClick={() => {}} />
            <SidebarItem icon="📥" label="下载" droppablePath={quickAccessPaths.downloads} onDrop={handleDrop} onClick={() => addPanel(quickAccessPaths.downloads, '下载')} />
            <SidebarItem icon="📄" label="文档" droppablePath={quickAccessPaths.documents} onDrop={handleDrop} onClick={() => addPanel(quickAccessPaths.documents, '文档')} />
            <SidebarItem icon="🖼️" label="图片" droppablePath={quickAccessPaths.pictures} onDrop={handleDrop} onClick={() => addPanel(quickAccessPaths.pictures, '图片')} />
            <SidebarItem icon="🎵" label="音乐" droppablePath={quickAccessPaths.music} onDrop={handleDrop} onClick={() => addPanel(quickAccessPaths.music, '音乐')} />
            <SidebarItem icon="🎬" label="视频" droppablePath={quickAccessPaths.videos} onDrop={handleDrop} onClick={() => addPanel(quickAccessPaths.videos, '视频')} />
            <SidebarItem icon="💻" label="桌面" droppablePath={quickAccessPaths.desktop} onDrop={handleDrop} onClick={() => addPanel(quickAccessPaths.desktop, '桌面')} />
          </SidebarSection>

          <SidebarSection title="驱动器">
            {drives.map(d => (
              <SidebarItem key={d.path} icon="💾" label={`${d.name} (${d.type})`} droppablePath={d.path} onDrop={handleDrop} onClick={() => addPanel(d.path, d.name)} />
            ))}
          </SidebarSection>

          <SidebarSection title="收藏夹">
            {favorites.length === 0 && (
              <div style={{ padding: '4px 12px', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                拖拽文件夹到此处
              </div>
            )}
            {favorites.map(f => (
              <SidebarItem
                key={f}
                icon="⭐"
                label={f.split('\\').pop() || f}
                droppablePath={f}
                onDrop={handleDrop}
                onClick={() => addPanel(f)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  const updated = favorites.filter(item => item !== f)
                  setFavorites(updated)
                  localStorage.setItem('favorites', JSON.stringify(updated))
                }}
              />
            ))}
          </SidebarSection>

          <SidebarSection title="最近关闭的标签页">
            <div style={{ padding: '4px 12px', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
              暂无
            </div>
          </SidebarSection>
        </div>
      )}
    </div>
  )
}

function SidebarSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{
        fontSize: 'var(--font-size-xs)',
        fontWeight: 600,
        color: 'var(--text-tertiary)',
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
        padding: '8px 12px 4px',
      }}>
        {title}
      </div>
      {children}
    </div>
  )
}

function SidebarItem({ icon, label, onClick, onContextMenu, droppablePath, onDrop }: {
  icon: string
  label: string
  onClick: () => void
  onContextMenu?: (e: React.MouseEvent) => void
  droppablePath?: string
  onDrop?: (paths: string[], targetDir: string, operation: 'copy' | 'move' | 'shortcut') => void
}) {
  const button = (
    <button
      onClick={onClick}
      onContextMenu={onContextMenu}
      style={{
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 12px',
        background: 'transparent',
        border: 'none',
        borderRadius: 'var(--radius-md)',
        cursor: 'pointer',
        fontSize: 'var(--font-size-sm)',
        color: 'var(--text-secondary)',
        fontFamily: 'var(--font-family)',
        textAlign: 'left',
        transition: 'all var(--transition-fast)',
      }}
      onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-hover)'; e.currentTarget.style.color = 'var(--text-primary)' }}
      onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-secondary)' }}
    >
      <span style={{ fontSize: 16, width: 20, textAlign: 'center', flexShrink: 0 }}>{icon}</span>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
    </button>
  )

  if (droppablePath && onDrop) {
    return (
      <DropTarget
        onDrop={(paths, operation) => onDrop(paths, droppablePath, operation)}
      >
        {button}
      </DropTarget>
    )
  }

  return button
}

export default Sidebar
