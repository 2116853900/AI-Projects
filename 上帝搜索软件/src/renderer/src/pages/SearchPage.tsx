import { useEffect, useRef } from 'react'
import { TitleBar, StatusBar, Sidebar, PanelContainer } from '../components/layout'
import { useSettingsStore } from '../stores/settingsStore'

function SearchPage() {
  const settings = useSettingsStore(s => s.settings)
  const initialized = useRef(false)

  useEffect(() => {
    // Only initialize content search once on mount
    if (initialized.current) return
    initialized.current = true

    const initContentSearch = async () => {
      try {
        const indexPath = await window.electronAPI?.getPath('userData')
        if (!indexPath) return
        const { indexMemoryLimitMB, indexThreads } = settings
        await window.electronAPI?.contentSearchInit({
          indexPath: indexPath + '/content-index',
          memoryMB: indexMemoryLimitMB,
          threads: indexThreads,
        })
        const homeDir = await window.electronAPI?.getPath('home')
        if (homeDir) {
          await window.electronAPI?.contentSearchAddDir(homeDir + '/Documents')
          await window.electronAPI?.contentSearchAddDir(homeDir + '/Downloads')
        }
        window.electronAPI?.contentSearchCommit()
      } catch {
        console.warn('Content search initialization skipped')
      }
    }
    initContentSearch()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="app-container">
      <TitleBar />
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', minHeight: 0 }}>
        <Sidebar />
        <PanelContainer />
      </div>
      <StatusBar />
    </div>
  )
}

export default SearchPage
