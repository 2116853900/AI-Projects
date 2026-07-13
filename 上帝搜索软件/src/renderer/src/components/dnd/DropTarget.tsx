import { useState, useCallback } from 'react'

interface DropTargetProps {
  onDrop: (paths: string[], operation: 'copy' | 'move' | 'shortcut') => void
  children: React.ReactNode
  acceptTypes?: string[]
  style?: React.CSSProperties
}

function DropTarget({ onDrop, children, acceptTypes: _acceptTypes, style }: DropTargetProps) {
  const [isOver, setIsOver] = useState(false)
  const [showMenu, setShowMenu] = useState(false)
  const [menuPos, setMenuPos] = useState({ x: 0, y: 0 })
  const [pendingPaths, setPendingPaths] = useState<string[]>([])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = 'copy'
    if (!isOver) setIsOver(true)
  }, [isOver])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsOver(false)
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsOver(false)

    let paths: string[] = []

    if (e.dataTransfer.files.length > 0) {
      for (let i = 0; i < e.dataTransfer.files.length; i++) {
        const file = e.dataTransfer.files[i]
        paths.push((file as any).path || file.name)
      }
    }

    if (paths.length === 0) {
      const textData = e.dataTransfer.getData('text/plain')
      if (textData) {
        paths = textData.split('\n').filter(Boolean)
      }
    }

    if (paths.length === 0) return

    setPendingPaths(paths)
    setMenuPos({ x: e.clientX, y: e.clientY })
    setShowMenu(true)
  }, [])

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{
        position: 'relative',
        ...style,
        ...(isOver && {
          boxShadow: 'inset 0 0 0 2px var(--color-accent), 0 0 15px rgba(var(--color-accent-rgb), 0.3)',
          background: 'rgba(var(--color-accent-rgb), 0.05)',
        }),
      }}
    >
      {children}
      {showMenu && (
        <div
          onClick={() => setShowMenu(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 9998,
          }}
        >
          <div style={{
            position: 'fixed',
            left: menuPos.x,
            top: menuPos.y,
            background: 'var(--bg-primary)',
            backdropFilter: 'blur(30px)',
            WebkitBackdropFilter: 'blur(30px)',
            border: '1px solid var(--border-primary)',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-lg)',
            padding: 4,
            minWidth: 160,
            zIndex: 9999,
          }}>
            <DropMenuItem onClick={() => { onDrop(pendingPaths, 'move'); setShowMenu(false) }} label="移动到此处" />
            <DropMenuItem onClick={() => { onDrop(pendingPaths, 'copy'); setShowMenu(false) }} label="复制到此处" />
            <DropMenuItem onClick={() => { onDrop(pendingPaths, 'shortcut'); setShowMenu(false) }} label="创建快捷方式" />
            <div style={{ height: 1, background: 'var(--border-secondary)', margin: '4px 8px' }} />
            <DropMenuItem onClick={() => setShowMenu(false)} label="取消" />
          </div>
        </div>
      )}
    </div>
  )
}

function DropMenuItem({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      style={{
        width: '100%', textAlign: 'left',
        padding: '6px 12px', background: 'transparent', border: 'none',
        borderRadius: 'var(--radius-sm)', cursor: 'pointer',
        fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)',
        fontFamily: 'var(--font-family)',
      }}
      onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-hover)' }}
      onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
    >
      {label}
    </button>
  )
}

export default DropTarget
