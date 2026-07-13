import { useEffect, useState } from 'react'
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Layout from '@/components/Layout'
import MediaLibrary from '@/components/MediaLibrary'
import TaskPanel from '@/components/TaskPanel'
import StyleWorkspace from '@/components/StyleWorkspace'
import SettingsPanel from '@/components/SettingsPanel'
import PromptAnalyzer from '@/components/PromptAnalyzer'
import RenamePreviewModal from '@/components/RenamePreviewModal'
import { useAppStore } from '@/stores/appStore'
import { useWebSocket } from '@/hooks/useWebSocket'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 2, staleTime: 3000 } } })

function AppContent() {
  const theme = useAppStore((s) => s.theme)
  const renamePreviews = useAppStore((s) => s.renamePreviews)
  const promptAnalysis = useAppStore((s) => s.promptAnalysis)

  useWebSocket()

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  const [showPreviewModal, setShowPreviewModal] = useState(false)
  const [tab, setTab] = useState<'workspace' | 'settings' | 'prompt'>('workspace')

  return (
    <Layout>
      <PanelGroup direction="horizontal" autoSaveId="vidsage-main-layout-v2">
        {/* 左侧面板 - 媒体库 */}
        <Panel defaultSize={17} minSize={12} maxSize={28} className="panel-left">
          <MediaLibrary />
        </Panel>
        <PanelResizeHandle className="resize-handle" />

        {/* 中间面板 - 任务面板 */}
        <Panel defaultSize={56} minSize={35}>
          <TaskPanel />
        </Panel>
        <PanelResizeHandle className="resize-handle" />

        {/* 右侧面板 - 工作区（多Tab） */}
        <Panel defaultSize={27} minSize={18} maxSize={38} className="panel-right">
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            {/* Tab 切换栏 */}
            <div style={{
              display: 'flex', borderBottom: '1px solid var(--border-color)', flexShrink: 0,
              background: 'var(--bg-secondary)', padding: '0 12px',
            }}>
              <button onClick={() => setTab('workspace')} style={tabBtnStyle(tab === 'workspace')}>
                🎨 工作区
              </button>
              <button onClick={() => setTab('prompt')} style={tabBtnStyle(tab === 'prompt', !!promptAnalysis)}>
                📝 提示词
              </button>
              <button onClick={() => setTab('settings')} style={tabBtnStyle(tab === 'settings')}>
                ⚙️ 设置
              </button>
            </div>

            {/* Tab 内容 */}
            <div style={{ flex: 1, overflow: 'auto' }}>
              {tab === 'workspace' && <StyleWorkspace onPreviewAll={() => setShowPreviewModal(true)} />}
              {tab === 'prompt' && <PromptAnalyzer />}
              {tab === 'settings' && <SettingsPanel />}
            </div>
          </div>
        </Panel>
      </PanelGroup>

      {showPreviewModal && renamePreviews.length > 0 && (
        <RenamePreviewModal onClose={() => setShowPreviewModal(false)} />
      )}
    </Layout>
  )
}

function tabBtnStyle(active: boolean, hasDot?: boolean) {
  return {
    padding: '8px 12px', fontSize: 12, fontWeight: active ? 600 : 400,
    cursor: 'pointer', border: 'none', background: 'transparent',
    color: active ? 'var(--accent)' : 'var(--text-muted)',
    borderBottom: active ? '2px solid var(--accent)' : '2px solid transparent',
    transition: 'all var(--transition-fast)',
    position: 'relative' as const,
  }
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppContent />
    </QueryClientProvider>
  )
}
