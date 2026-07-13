import { useEffect, useCallback } from 'react'
import { useSettingsStore } from '../stores/settingsStore'
import type { Theme } from '../types'

export function useTheme() {
  const { settings, updateSettings } = useSettingsStore()

  const applyTheme = useCallback((theme: Theme) => {
    const root = document.documentElement
    if (theme === 'system') {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
      root.setAttribute('data-theme', prefersDark ? 'dark' : 'light')
    } else {
      root.setAttribute('data-theme', theme)
    }
  }, [])

  const setTheme = useCallback((theme: Theme) => {
    updateSettings({ theme })
    applyTheme(theme)
  }, [updateSettings, applyTheme])

  const toggleTheme = useCallback(() => {
    const current = settings.theme
    const next: Theme = current === 'light' ? 'dark' : current === 'dark' ? 'system' : 'light'
    setTheme(next)
  }, [settings.theme, setTheme])

  useEffect(() => {
    applyTheme(settings.theme)

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = () => {
      if (settings.theme === 'system') {
        applyTheme('system')
      }
    }
    mediaQuery.addEventListener('change', handler)
    return () => mediaQuery.removeEventListener('change', handler)
  }, [settings.theme, applyTheme])

  return { theme: settings.theme, setTheme, toggleTheme }
}
