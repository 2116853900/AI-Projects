import { useEffect, useRef, useState } from 'react'

export interface ContextMenuItem {
  label: string
  icon?: string
  shortcut?: string
  disabled?: boolean
  danger?: boolean
  separator?: boolean
  onClick?: () => void
  children?: ContextMenuItem[]
}

interface ContextMenuProps {
  items: ContextMenuItem[]
  x: number
  y: number
  onClose: () => void
}

function ContextMenu({ items, x, y, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)
  const [subMenu, setSubMenu] = useState<{ items: ContextMenuItem[]; x: number; y: number } | null>(null)
  const [position, setPosition] = useState({ x, y })

  useEffect(() => {
    const menuEl = menuRef.current
    if (menuEl) {
      const rect = menuEl.getBoundingClientRect()
      let newX = x
      let newY = y
      if (x + rect.width > window.innerWidth) newX = x - rect.width
      if (y + rect.height > window.innerHeight) newY = y - rect.height
      setPosition({ x: newX, y: newY })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x, y, items])

  useEffect(() => {
    const handleClick = () => onClose()
    const timer = setTimeout(() => {
      document.addEventListener('click', handleClick)
      document.addEventListener('contextmenu', handleClick)
    }, 0)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('click', handleClick)
      document.removeEventListener('contextmenu', handleClick)
    }
  }, [onClose])

  return (
    <>
      <div
        ref={menuRef}
        style={{
          position: 'fixed',
          left: position.x,
          top: position.y,
          zIndex: 'var(--z-dropdown)',
          minWidth: 220,
          background: 'var(--bg-primary)',
          backdropFilter: 'blur(30px) saturate(180%)',
          WebkitBackdropFilter: 'blur(30px) saturate(180%)',
          border: '1px solid var(--border-primary)',
          borderRadius: 'var(--radius-md)',
          padding: '4px',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        {items.map((item, i) => {
          if (item.separator) {
            return (
              <div
                key={i}
                style={{
                  height: 1,
                  background: 'var(--border-secondary)',
                  margin: '4px 8px',
                }}
              />
            )
          }

          return (
            <button
              key={i}
              disabled={item.disabled}
              onClick={() => {
                item.onClick?.()
                if (!item.children) onClose()
              }}
              onMouseEnter={() => {
                if (item.children) {
                  const el = menuRef.current?.children[i] as HTMLElement
                  if (el) {
                    const rect = el.getBoundingClientRect()
                    setSubMenu({ items: item.children, x: rect.right, y: rect.top })
                  }
                } else {
                  setSubMenu(null)
                }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                padding: '6px 12px',
                fontSize: 'var(--font-size-sm)',
                color: item.danger ? 'var(--color-error)' : item.disabled ? 'var(--text-tertiary)' : 'var(--text-primary)',
                background: 'transparent',
                border: 'none',
                borderRadius: 'var(--radius-sm)',
                cursor: item.disabled ? 'not-allowed' : 'pointer',
                fontFamily: 'var(--font-family)',
                transition: 'background var(--transition-fast)',
              }}
              onMouseOver={(e) => {
                if (!item.disabled) e.currentTarget.style.background = 'var(--bg-hover)'
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.background = 'transparent'
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {item.icon && <span>{item.icon}</span>}
                {item.label}
              </span>
              {item.shortcut && (
                <span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)', marginLeft: 24 }}>
                  {item.shortcut}
                </span>
              )}
              {item.children && <span style={{ marginLeft: 8, color: 'var(--text-tertiary)' }}>▶</span>}
            </button>
          )
        })}
      </div>
      {subMenu && (
        <ContextMenu
          items={subMenu.items}
          x={subMenu.x}
          y={subMenu.y}
          onClose={() => setSubMenu(null)}
        />
      )}
    </>
  )
}

export default ContextMenu
