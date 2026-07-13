import { ButtonHTMLAttributes, forwardRef } from 'react'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'secondary', size = 'md', style, children, ...props }, ref) => {
    const baseStyle: React.CSSProperties = {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 'var(--space-sm)',
      fontFamily: 'var(--font-family)',
      fontWeight: 500,
      border: '1px solid transparent',
      borderRadius: 'var(--radius-md)',
      cursor: 'pointer',
      transition: 'all var(--transition-fast)',
      outline: 'none',
      userSelect: 'none',
      whiteSpace: 'nowrap',
      position: 'relative',
      overflow: 'hidden',
      ...(size === 'sm' && { padding: '4px 12px', fontSize: 'var(--font-size-sm)', height: 28 }),
      ...(size === 'md' && { padding: '6px 16px', fontSize: 'var(--font-size-md)', height: 36 }),
      ...(size === 'lg' && { padding: '8px 24px', fontSize: 'var(--font-size-lg)', height: 44 }),
      ...(variant === 'primary' && {
        background: 'var(--color-accent)',
        color: '#ffffff',
        border: 'none',
      }),
      ...(variant === 'secondary' && {
        background: 'var(--bg-secondary)',
        color: 'var(--text-primary)',
        border: '1px solid var(--border-primary)',
      }),
      ...(variant === 'ghost' && {
        background: 'transparent',
        color: 'var(--text-secondary)',
      }),
      ...(variant === 'danger' && {
        background: 'var(--color-error)',
        color: '#ffffff',
        border: 'none',
      }),
      ...style,
    }

    return (
      <button
        ref={ref}
        style={baseStyle}
        onMouseEnter={(e) => {
          const target = e.currentTarget
          target.style.transform = 'scale(1.03)'
        }}
        onMouseLeave={(e) => {
          const target = e.currentTarget
          target.style.transform = 'scale(1)'
        }}
        onMouseDown={(e) => {
          const target = e.currentTarget
          target.style.transform = 'scale(0.97)'
        }}
        onMouseUp={(e) => {
          const target = e.currentTarget
          target.style.transform = 'scale(1.03)'
        }}
        {...props}
      >
        {children}
      </button>
    )
  }
)

Button.displayName = 'Button'
export default Button
