import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import SearchBar from '../search/SearchBar'

function TitleBar() {
  const navigate = useNavigate()
  const [isMaximized, setIsMaximized] = useState(false)

  useEffect(() => {
    window.electronAPI?.isMaximized().then(setIsMaximized)
    const unsub = window.electronAPI?.on('window:maximized', () => setIsMaximized(true))
    const unsub2 = window.electronAPI?.on('window:unmaximized', () => setIsMaximized(false))
    return () => { unsub?.(); unsub2?.() }
  }, [])

  return (
    <div style={{
      height: 'var(--titlebar-height)',
      display: 'flex',
      alignItems: 'center',
      padding: '0 8px',
      background: 'var(--bg-secondary)',
      backdropFilter: 'blur(20px)',
      WebkitBackdropFilter: 'blur(20px)',
      borderBottom: '1px solid var(--border-secondary)',
      flexShrink: 0,
      gap: 12,
    }}>
      <div className="window-drag-region" style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        paddingLeft: 12,
        flexShrink: 0,
        userSelect: 'none',
      }}>
        <svg width="22" height="22" viewBox="0 0 32 32" fill="none">
          <rect width="32" height="32" rx="8" fill="var(--color-accent)"/>
          <path d="M8 16 L14 8 L20 12 L24 16 L20 20 L14 24 L8 16Z" fill="rgba(255,255,255,0.9)"/>
        </svg>
        <span style={{
          fontSize: 'var(--font-size-lg)',
          fontWeight: 600,
          background: 'linear-gradient(135deg, var(--color-accent), var(--color-accent-light))',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
        }}>
          上帝搜索
        </span>
      </div>

      <div className="window-drag-region" style={{ flex: 1, display: 'flex', justifyContent: 'center', maxWidth: 700, margin: '0 auto' }}>
        <SearchBar />
      </div>

      <div className="window-no-drag" style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
        <button
          className="window-no-drag"
          onClick={() => navigate('/settings')}
          style={{
            width: 36, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center',
            borderRadius: 'var(--radius-sm)', color: 'var(--text-secondary)',
            background: 'transparent', border: 'none', cursor: 'pointer',
            transition: 'all var(--transition-fast)',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-hover)'; e.currentTarget.style.color = 'var(--text-primary)' }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-secondary)' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
          </svg>
        </button>
        <WindowButton onClick={() => window.electronAPI?.minimize()}>
          <svg width="10" height="10" viewBox="0 0 10 10"><rect y="4" width="10" height="1" fill="currentColor"/></svg>
        </WindowButton>
        <WindowButton onClick={() => window.electronAPI?.maximize()}>
          {isMaximized ? (
            <svg width="10" height="10" viewBox="0 0 10 10"><rect x="1" y="2" width="8" height="7" fill="none" stroke="currentColor" strokeWidth="1"/><rect x="0" y="0" width="8" height="7" fill="var(--bg-secondary)" stroke="currentColor" strokeWidth="1"/></svg>
          ) : (
            <svg width="10" height="10" viewBox="0 0 10 10"><rect x="0.5" y="0.5" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="1"/></svg>
          )}
        </WindowButton>
        <WindowButton onClick={() => window.electronAPI?.close()} hoverColor="var(--color-error)">
          <svg width="10" height="10" viewBox="0 0 10 10"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" strokeWidth="1.5"/></svg>
        </WindowButton>
      </div>
    </div>
  )
}

function WindowButton({ children, onClick, hoverColor = 'var(--bg-hover)' }: {
  children: React.ReactNode
  onClick: () => void
  hoverColor?: string
}) {
  return (
    <button
      onClick={onClick}
      style={{
        width: 36, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center',
        borderRadius: 'var(--radius-sm)', color: 'var(--text-secondary)',
        background: 'transparent', border: 'none', cursor: 'pointer',
        transition: 'all var(--transition-fast)',
      }}
      onMouseEnter={e => { e.currentTarget.style.background = hoverColor; e.currentTarget.style.color = 'var(--text-primary)' }}
      onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-secondary)' }}
    >
      {children}
    </button>
  )
}

export default TitleBar
