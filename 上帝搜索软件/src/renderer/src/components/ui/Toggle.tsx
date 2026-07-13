interface ToggleProps {
  checked: boolean
  onChange: (checked: boolean) => void
  labelLeft?: string
  labelRight?: string
  disabled?: boolean
}

function Toggle({ checked, onChange, labelLeft, labelRight, disabled }: ToggleProps) {
  return (
    <button
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 'var(--space-sm)',
        background: 'none',
        border: 'none',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        fontFamily: 'var(--font-family)',
      }}
    >
      {labelLeft && (
        <span style={{
          fontSize: 'var(--font-size-sm)',
          color: checked ? 'var(--text-tertiary)' : 'var(--text-primary)',
          fontWeight: checked ? 400 : 500,
          transition: 'color var(--transition-fast)',
        }}>
          {labelLeft}
        </span>
      )}
      <div style={{
        width: 40, height: 22,
        borderRadius: 11,
        background: checked ? 'var(--color-accent)' : 'var(--border-primary)',
        position: 'relative',
        transition: 'background var(--transition-normal)',
      }}>
        <div style={{
          width: 18, height: 18,
          borderRadius: '50%',
          background: '#ffffff',
          position: 'absolute',
          top: 2,
          left: checked ? 20 : 2,
          transition: 'left var(--transition-normal)',
          boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
        }} />
      </div>
      {labelRight && (
        <span style={{
          fontSize: 'var(--font-size-sm)',
          color: checked ? 'var(--text-primary)' : 'var(--text-tertiary)',
          fontWeight: checked ? 500 : 400,
          transition: 'color var(--transition-fast)',
        }}>
          {labelRight}
        </span>
      )}
    </button>
  )
}

export default Toggle
