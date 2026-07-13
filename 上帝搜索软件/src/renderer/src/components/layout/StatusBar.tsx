import { useAppStore } from '../../stores/appStore'
import { useSearchStore } from '../../stores/searchStore'

function StatusBar() {
  const statusText = useAppStore(s => s.statusText)
  const indexProgress = useAppStore(s => s.indexProgress)
  const resultCount = useSearchStore(s => s.results.length)

  return (
    <div style={{
      height: 'var(--statusbar-height)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 12px',
      background: 'var(--bg-secondary)',
      backdropFilter: 'blur(20px)',
      WebkitBackdropFilter: 'blur(20px)',
      borderTop: '1px solid var(--border-secondary)',
      flexShrink: 0,
      fontSize: 'var(--font-size-xs)',
      color: 'var(--text-tertiary)',
      userSelect: 'none',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <span>{resultCount > 0 ? `${resultCount} 个结果` : statusText}</span>
        {indexProgress > 0 && indexProgress < 100 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{
              width: 80, height: 3, background: 'var(--bg-tertiary)', borderRadius: 2, overflow: 'hidden'
            }}>
              <div style={{
                width: `${indexProgress}%`, height: '100%',
                background: 'var(--color-accent)', borderRadius: 2,
                transition: 'width 0.3s ease',
              }}/>
            </div>
            <span>索引 {Math.round(indexProgress)}%</span>
          </div>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span>CPU</span>
        <span>MEM</span>
        <span>GPU</span>
      </div>
    </div>
  )
}

export default StatusBar
