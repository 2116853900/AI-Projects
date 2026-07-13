interface ProgressBarProps {
  progress: number
  label?: string
  showPercentage?: boolean
  size?: 'sm' | 'md'
  color?: string
}

function ProgressBar({ progress, label, showPercentage, size = 'md', color = 'var(--color-accent)' }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, progress))
  const height = size === 'sm' ? 3 : 5

  return (
    <div style={{ width: '100%' }}>
      {(label || showPercentage) && (
        <div style={{
          display: 'flex', justifyContent: 'space-between', marginBottom: 4,
          fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)',
        }}>
          <span>{label}</span>
          {showPercentage && <span>{Math.round(clamped)}%</span>}
        </div>
      )}
      <div style={{
        width: '100%',
        height,
        background: 'var(--bg-tertiary)',
        borderRadius: height / 2,
        overflow: 'hidden',
      }}>
        <div style={{
          width: `${clamped}%`,
          height: '100%',
          background: color,
          borderRadius: height / 2,
          transition: 'width 0.5s ease-out',
        }} />
      </div>
    </div>
  )
}

export default ProgressBar
