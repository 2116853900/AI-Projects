import { useState } from 'react'

interface TooltipProps {
  content: string
  children: React.ReactNode
}

function Tooltip({ content, children }: TooltipProps) {
  const [visible, setVisible] = useState(false)
  const [pos, setPos] = useState({ x: 0, y: 0 })

  return (
    <div
      style={{ position: 'relative', display: 'inline-flex' }}
      onMouseEnter={(e) => {
        setVisible(true)
        const rect = e.currentTarget.getBoundingClientRect()
        setPos({ x: rect.left + rect.width / 2, y: rect.top - 8 })
      }}
      onMouseLeave={() => setVisible(false)}
    >
      {children}
      {visible && (
        <div style={{
          position: 'fixed',
          left: pos.x,
          top: pos.y,
          transform: 'translate(-50%, -100%)',
          background: 'var(--text-primary)',
          color: 'var(--bg-primary)',
          padding: '4px 10px',
          fontSize: 'var(--font-size-xs)',
          borderRadius: 'var(--radius-sm)',
          whiteSpace: 'nowrap',
          zIndex: 'var(--z-tooltip)',
          pointerEvents: 'none',
          boxShadow: 'var(--shadow-md)',
        }}>
          {content}
        </div>
      )}
    </div>
  )
}

export default Tooltip
