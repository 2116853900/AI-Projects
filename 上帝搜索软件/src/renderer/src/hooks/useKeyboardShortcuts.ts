import { useEffect, useRef } from 'react'

export function useKeyboardShortcuts(handlers: Record<string, () => void>) {
  const handlersRef = useRef(handlers)
  handlersRef.current = handlers

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      for (const [key, fn] of Object.entries(handlersRef.current)) {
        const parts = key.toLowerCase().split('+')
        const ctrl = parts.includes('ctrl')
        const shift = parts.includes('shift')
        const alt = parts.includes('alt')
        const mainKey = parts.filter(p => !['ctrl', 'shift', 'alt'].includes(p))[0]

        if (
          e.ctrlKey === ctrl &&
          e.shiftKey === shift &&
          e.altKey === alt &&
          e.key.toLowerCase() === mainKey
        ) {
          e.preventDefault()
          fn()
          break
        }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])
}
