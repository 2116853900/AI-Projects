interface ViewToggleProps {
  mode: 'grid' | 'list'
  onChange: (mode: 'grid' | 'list') => void
}

function ViewToggle({ mode, onChange }: ViewToggleProps) {
  return (
    <div style={{
      display: 'flex',
      background: 'var(--bg-tertiary)',
      borderRadius: 'var(--radius-sm)',
      padding: 2,
      gap: 2,
    }}>
      <ViewButton
        active={mode === 'grid'}
        onClick={() => onChange('grid')}
        title="宫格视图"
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
          <rect x="1" y="1" width="6" height="6" rx="1" />
          <rect x="9" y="1" width="6" height="6" rx="1" />
          <rect x="1" y="9" width="6" height="6" rx="1" />
          <rect x="9" y="9" width="6" height="6" rx="1" />
        </svg>
      </ViewButton>
      <ViewButton
        active={mode === 'list'}
        onClick={() => onChange('list')}
        title="列表视图"
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
          <rect x="1" y="2" width="14" height="2" rx="1" />
          <rect x="1" y="7" width="14" height="2" rx="1" />
          <rect x="1" y="12" width="14" height="2" rx="1" />
        </svg>
      </ViewButton>
    </div>
  )
}

function ViewButton({ active, onClick, title, children }: {
  active: boolean; onClick: () => void; title: string; children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 28, height: 24,
        background: active ? 'var(--bg-primary)' : 'transparent',
        border: 'none',
        borderRadius: 'var(--radius-sm)',
        cursor: 'pointer',
        color: active ? 'var(--text-primary)' : 'var(--text-tertiary)',
        transition: 'all var(--transition-fast)',
      }}
    >
      {children}
    </button>
  )
}

export default ViewToggle
