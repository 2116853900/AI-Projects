import { useEffect } from 'react'
import { useSettingsStore } from '../stores/settingsStore'
import { useTheme } from '../hooks/useTheme'

function hexToRgb(hex: string): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  if (!result) return '0, 120, 212'
  return `${parseInt(result[1]!, 16)}, ${parseInt(result[2]!, 16)}, ${parseInt(result[3]!, 16)}`
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useTheme()

  const accentColor = useSettingsStore((s) => s.settings.accentColor)
  const fontSize = useSettingsStore((s) => s.settings.fontSize)

  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--color-accent', accentColor)
    root.style.setProperty('--color-accent-rgb', hexToRgb(accentColor))
    root.style.setProperty('--font-size-md', `${fontSize}px`)
  }, [accentColor, fontSize])

  return <>{children}</>
}
