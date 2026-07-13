import { useRef, useState, useCallback, useEffect } from 'react'

interface SliderProps {
  min?: number
  max?: number
  step?: number
  value: number
  onChange: (value: number) => void
  label?: string
  formatValue?: (value: number) => string
}

function Slider({ min = 0, max = 100, step = 1, value, onChange, label, formatValue }: SliderProps) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)

  const getValueFromPosition = useCallback((clientX: number) => {
    const track = trackRef.current
    if (!track) return value
    const rect = track.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    const raw = ratio * (max - min) + min
    return Math.round(raw / step) * step
  }, [max, min, step, value])

  useEffect(() => {
    if (!dragging) return

    const handleMove = (e: MouseEvent) => {
      const newVal = getValueFromPosition(e.clientX)
      onChange(newVal)
    }

    const handleUp = () => setDragging(false)

    document.addEventListener('mousemove', handleMove)
    document.addEventListener('mouseup', handleUp)
    return () => {
      document.removeEventListener('mousemove', handleMove)
      document.removeEventListener('mouseup', handleUp)
    }
  }, [dragging, getValueFromPosition, onChange])

  const handleMouseDown = (e: React.MouseEvent) => {
    setDragging(true)
    const newVal = getValueFromPosition(e.clientX)
    onChange(newVal)
  }

  return (
    <div style={{ width: '100%' }}>
      {(label || formatValue) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)' }}>
          <span>{label}</span>
          <span>{formatValue ? formatValue(value) : value}</span>
        </div>
      )}
      <div
        ref={trackRef}
        onMouseDown={handleMouseDown}
        style={{
          width: '100%',
          height: 4,
          background: 'var(--border-primary)',
          borderRadius: 2,
          position: 'relative',
          cursor: 'pointer',
        }}
      >
        <div style={{
          position: 'absolute',
          left: 0,
          top: 0,
          height: '100%',
          width: `${((value - min) / (max - min)) * 100}%`,
          background: 'var(--color-accent)',
          borderRadius: 2,
          transition: dragging ? 'none' : 'width var(--transition-fast)',
        }} />
        <div
          style={{
            position: 'absolute',
            left: `${((value - min) / (max - min)) * 100}%`,
            top: '50%',
            transform: 'translate(-50%, -50%)',
            width: 16,
            height: 16,
            borderRadius: '50%',
            background: 'var(--color-accent)',
            border: '2px solid #ffffff',
            boxShadow: 'var(--shadow-sm)',
            cursor: 'grab',
            transition: dragging ? 'none' : 'left var(--transition-fast)',
          }}
        />
      </div>
    </div>
  )
}

export default Slider
