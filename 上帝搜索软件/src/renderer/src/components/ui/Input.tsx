import { InputHTMLAttributes, forwardRef, useState } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  variant?: 'default' | 'search'
  onClear?: () => void
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ variant = 'default', onClear, style, ...props }, ref) => {
    const [focused, setFocused] = useState(false)
    const [hovered, setHovered] = useState(false)
    const hasValue = props.value && String(props.value).length > 0

    const containerStyle: React.CSSProperties = {
      position: 'relative',
      display: 'inline-flex',
      alignItems: 'center',
      width: '100%',
      height: variant === 'search' ? 40 : 32,
      background: 'var(--bg-secondary)',
      border: `1px solid ${focused ? 'var(--color-accent)' : 'var(--border-primary)'}`,
      borderRadius: variant === 'search' ? 'var(--radius-full)' : 'var(--radius-md)',
      transition: 'all var(--transition-normal)',
      boxShadow: focused
        ? '0 0 0 3px rgba(var(--color-accent-rgb), 0.15), 0 0 12px rgba(var(--color-accent-rgb), 0.1)'
        : hovered
          ? '0 0 0 1px rgba(var(--color-accent-rgb), 0.08)'
          : 'none',
      ...style,
    }

    const inputStyle: React.CSSProperties = {
      flex: 1,
      height: '100%',
      padding: variant === 'search' ? '0 16px' : '0 12px',
      background: 'transparent',
      border: 'none',
      outline: 'none',
      color: 'var(--text-primary)',
      fontSize: 'var(--font-size-md)',
      fontFamily: 'var(--font-family)',
    }

    return (
      <div style={containerStyle}>
        {variant === 'search' && (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-tertiary)" strokeWidth="2" strokeLinecap="round" style={{ marginLeft: 14, flexShrink: 0 }}>
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
        )}
        <input
          ref={ref}
          style={inputStyle}
          onFocus={(e) => { setFocused(true); props.onFocus?.(e) }}
          onBlur={(e) => { setFocused(false); props.onBlur?.(e) }}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          {...props}
        />
        {hasValue && onClear && (
          <button
            onClick={onClear}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              padding: '0 12px 0 4px', display: 'flex', alignItems: 'center',
              color: 'var(--text-tertiary)', fontSize: 14, lineHeight: 1,
            }}
          >
            ✕
          </button>
        )}
      </div>
    )
  }
)

Input.displayName = 'Input'
export default Input
