import { useNavigate } from 'react-router-dom'
import { useSettingsStore } from '../stores/settingsStore'
import { useAppStore } from '../stores/appStore'
import { Select, Slider, Toggle, Button } from '../components/ui'
import type { Theme } from '../types'

function SettingsPage() {
  const navigate = useNavigate()
  const { settings, updateSettings, resetSettings } = useSettingsStore()
  const setStatusText = useAppStore(s => s.setStatusText)

  const themeOptions = [
    { label: '跟随系统', value: 'system' },
    { label: '浅色', value: 'light' },
    { label: '深色', value: 'dark' },
  ]

  const accentColorOptions = [
    { label: '默认蓝', value: '#0078D4' },
    { label: '翠绿', value: '#10893E' },
    { label: '橙红', value: '#E81123' },
    { label: '紫色', value: '#881798' },
    { label: '青色', value: '#038387' },
  ]

  const thumbnailSizeOptions = [
    { label: '96px (小)', value: '96' },
    { label: '128px (中)', value: '128' },
    { label: '192px (大)', value: '192' },
  ]

  return (
    <div className="app-container" style={{ display: 'flex', flexDirection: 'column' }}>
      <div style={{
        height: 'var(--titlebar-height)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 20px',
        background: 'var(--bg-secondary)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        borderBottom: '1px solid var(--border-secondary)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button onClick={() => navigate('/')} style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'var(--text-secondary)', fontSize: 16, padding: 4,
            borderRadius: 'var(--radius-sm)',
          }}>
            ←
          </button>
          <h2 style={{ fontSize: 'var(--font-size-lg)', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
            设置
          </h2>
        </div>
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: '24px 32px', maxWidth: 700 }}>
        <SettingsSection title="外观">
          <SettingsRow label="主题">
            <Select
              options={themeOptions}
              value={settings.theme}
              onChange={(v) => updateSettings({ theme: v as Theme })}
              style={{ width: 160 }}
            />
          </SettingsRow>
          <SettingsRow label="主题色">
            <div style={{ display: 'flex', gap: 8 }}>
              {accentColorOptions.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => updateSettings({ accentColor: opt.value })}
                  title={opt.label}
                  style={{
                    width: 28, height: 28,
                    borderRadius: '50%',
                    background: opt.value,
                    border: settings.accentColor === opt.value ? '2px solid var(--text-primary)' : '2px solid transparent',
                    cursor: 'pointer',
                    transition: 'all var(--transition-fast)',
                    boxShadow: settings.accentColor === opt.value ? '0 0 0 3px rgba(var(--color-accent-rgb), 0.3)' : 'none',
                  }}
                />
              ))}
            </div>
          </SettingsRow>
          <SettingsRow label="字体大小">
            <Slider
              min={11} max={18} step={1}
              value={settings.fontSize}
              onChange={(v) => updateSettings({ fontSize: v })}
              formatValue={(v) => `${v}px`}
            />
          </SettingsRow>
          <SettingsRow label="缩略图尺寸">
            <Select
              options={thumbnailSizeOptions}
              value={String(settings.thumbnailSize)}
              onChange={(v) => updateSettings({ thumbnailSize: parseInt(v) as 96 | 128 | 192 })}
              style={{ width: 160 }}
            />
          </SettingsRow>
        </SettingsSection>

        <SettingsSection title="索引管理">
          <SettingsRow label="索引目录">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
              {settings.indexDirectories.length === 0 && (
                <div style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)' }}>
                  尚未添加索引目录，点击下方按钮添加
                </div>
              )}
              {settings.indexDirectories.map(dir => (
                <div key={dir} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '6px 12px', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)',
                  fontSize: 'var(--font-size-sm)',
                }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{dir}</span>
                  <button onClick={() => {
                    updateSettings({ indexDirectories: settings.indexDirectories.filter(d => d !== dir) })
                  }} style={{
                    background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)',
                    fontSize: 14, padding: '0 4px',
                  }}>✕</button>
                </div>
              ))}
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  const dir = await window.electronAPI?.openDirectoryDialog()
                  if (dir && !settings.indexDirectories.includes(dir)) {
                    updateSettings({ indexDirectories: [...settings.indexDirectories, dir] })
                    setStatusText(`已添加索引目录: ${dir}`)
                  }
                }}
              >
                + 添加目录
              </Button>
            </div>
          </SettingsRow>
          <SettingsRow label="排除模式">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: '100%' }}>
              <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginBottom: 4 }}>
                使用 glob 模式，每行一个
              </div>
              <textarea
                value={settings.excludePatterns.join('\n')}
                onChange={(e) => updateSettings({ excludePatterns: (e.target as HTMLTextAreaElement).value.split('\n').filter(Boolean) })}
                style={{
                  width: '100%', minHeight: 80,
                  padding: '8px 12px',
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-primary)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: 'var(--font-size-sm)',
                  fontFamily: 'monospace',
                  resize: 'vertical',
                }}
              />
            </div>
          </SettingsRow>
          <SettingsRow label="">
            <Button variant="secondary" size="sm" onClick={() => setStatusText('开始重建索引...')}>
              重建索引
            </Button>
          </SettingsRow>
        </SettingsSection>

        <SettingsSection title="高级硬件设置">
          <SettingsRow label="GPU 加速">
            <Toggle
              checked={settings.gpuAcceleration}
              onChange={(v) => updateSettings({ gpuAcceleration: v })}
            />
          </SettingsRow>
          <SettingsRow label="索引线程数">
            <Slider
              min={4} max={32} step={2}
              value={settings.indexThreads}
              onChange={(v) => updateSettings({ indexThreads: v })}
              formatValue={(v) => `${v} 线程`}
            />
          </SettingsRow>
          <SettingsRow label="索引内存上限">
            <Slider
              min={1024} max={16384} step={1024}
              value={settings.indexMemoryLimitMB}
              onChange={(v) => updateSettings({ indexMemoryLimitMB: v })}
              formatValue={(v) => `${(v / 1024).toFixed(0)} GB`}
            />
          </SettingsRow>
        </SettingsSection>

        <SettingsSection title="快捷键">
          <SettingsRow label="全局搜索">
            <code style={{
              padding: '4px 12px', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)',
              fontSize: 'var(--font-size-sm)', fontFamily: 'monospace', color: 'var(--text-secondary)',
              border: '1px solid var(--border-primary)',
            }}>
              {settings.shortcuts['global-search'] || 'Ctrl+Shift+F'}
            </code>
          </SettingsRow>
        </SettingsSection>

        <SettingsSection title="通用">
          <SettingsRow label="开机启动">
            <Toggle
              checked={settings.startOnBoot}
              onChange={(v) => updateSettings({ startOnBoot: v })}
            />
          </SettingsRow>
          <SettingsRow label="关闭时最小化到托盘">
            <Toggle
              checked={settings.minimizeToTray}
              onChange={(v) => updateSettings({ minimizeToTray: v })}
            />
          </SettingsRow>
          <SettingsRow label="">
            <Button variant="danger" size="sm" onClick={resetSettings}>
              重置所有设置
            </Button>
          </SettingsRow>
        </SettingsSection>
      </div>
    </div>
  )
}

function SettingsSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 28 }}>
      <h3 style={{
        fontSize: 'var(--font-size-md)',
        fontWeight: 600,
        color: 'var(--text-primary)',
        marginBottom: 16,
        paddingBottom: 8,
        borderBottom: '1px solid var(--border-secondary)',
      }}>
        {title}
      </h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {children}
      </div>
    </div>
  )
}

function SettingsRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: label ? 'center' : 'flex-start',
      gap: 16,
    }}>
      {label && (
        <div style={{
          width: 120,
          flexShrink: 0,
          fontSize: 'var(--font-size-sm)',
          color: 'var(--text-secondary)',
          textAlign: 'right',
        }}>
          {label}
        </div>
      )}
      <div style={{ flex: 1 }}>
        {children}
      </div>
    </div>
  )
}

export default SettingsPage
