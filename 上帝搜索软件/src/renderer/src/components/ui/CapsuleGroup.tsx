interface CapsuleOption {
  label: string
  value: string
}

interface CapsuleGroupProps {
  options: CapsuleOption[]
  value: string
  onChange: (value: string) => void
  size?: 'sm' | 'md'
}

function CapsuleGroup({ options, value, onChange, size = 'md' }: CapsuleGroupProps) {
  return (
    <div style={{
      display: 'flex',
      gap: 'var(--space-xs)',
      padding: 'var(--space-xs)',
      background: 'var(--bg-tertiary)',
      borderRadius: 'var(--radius-full)',
      flexWrap: 'wrap',
    }}>
      {options.map((opt) => {
        const active = value === opt.value
        return (
          <button
            key={opt.value}
            onClick={() => onChange(opt.value)}
            style={{
              padding: size === 'sm' ? '2px 12px' : '4px 16px',
              fontSize: size === 'sm' ? 'var(--font-size-xs)' : 'var(--font-size-sm)',
              borderRadius: 'var(--radius-full)',
              border: 'none',
              cursor: 'pointer',
              background: active ? 'var(--color-accent)' : 'transparent',
              color: active ? '#ffffff' : 'var(--text-secondary)',
              fontWeight: active ? 500 : 400,
              transition: 'all var(--transition-fast)',
              whiteSpace: 'nowrap',
              fontFamily: 'var(--font-family)',
            }}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}

export default CapsuleGroup
