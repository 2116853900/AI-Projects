import { useState, useEffect, useCallback } from 'react'
import type { FileItem } from '../../types'

interface PreviewPaneProps {
  file: FileItem | null
  onClose: () => void
}

function PreviewPane({ file, onClose }: PreviewPaneProps) {
  const [content, setContent] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const [imageScale, setImageScale] = useState(1)

  useEffect(() => {
    if (!file) return
    setLoading(true)
    setContent('')

    const ext = file.extension.toLowerCase()
    const isImage = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'].includes(ext)
    const isVideo = ['mp4', 'mkv', 'mov', 'avi', 'wmv', 'webm', 'flv'].includes(ext)
    const isText = ['txt', 'md', 'json', 'xml', 'csv', 'log', 'yml', 'yaml', 'ini', 'cfg', 'js', 'ts', 'tsx', 'jsx', 'css', 'html', 'py', 'rs', 'go'].includes(ext)

    if (isImage) {
      setContent(file.path)
    } else if (isVideo) {
      setContent(file.path)
    } else if (isText) {
      setContent(`文件路径: ${file.path}\n\n大小: ${formatSize(file.size)}\n修改时间: ${new Date(file.dateModified).toLocaleString('zh-CN')}\n\n(文本预览将在后续版本中支持)`)
    } else {
      setContent('')
    }
    setLoading(false)
  }, [file])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  if (!file) return null

  const ext = file.extension.toLowerCase()
  const isImage = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'].includes(ext)
  const isVideo = ['mp4', 'mkv', 'mov', 'avi', 'wmv', 'webm', 'flv'].includes(ext)

  return (
    <div style={{
      position: 'absolute',
      top: 0, right: 0,
      width: '40%',
      minWidth: 300,
      maxWidth: 600,
      height: '100%',
      background: 'var(--bg-primary)',
      backdropFilter: 'blur(40px) saturate(180%)',
      WebkitBackdropFilter: 'blur(40px) saturate(180%)',
      borderLeft: '1px solid var(--border-primary)',
      boxShadow: 'var(--shadow-xl)',
      zIndex: 'var(--z-modal)',
      display: 'flex',
      flexDirection: 'column',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '8px 12px',
        borderBottom: '1px solid var(--border-secondary)',
        fontSize: 'var(--font-size-sm)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
          <span style={{ fontSize: 20 }}>{getFileIcon(file)}</span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-primary)', fontWeight: 500 }}>
            {file.name}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          {isImage && (
            <>
              <button onClick={() => setImageScale(s => Math.max(0.25, s - 0.25))} style={zoomBtnStyle}>−</button>
              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', padding: '0 4px', display: 'flex', alignItems: 'center' }}>
                {Math.round(imageScale * 100)}%
              </span>
              <button onClick={() => setImageScale(s => Math.min(3, s + 0.25))} style={zoomBtnStyle}>+</button>
              <button onClick={() => setImageScale(1)} style={zoomBtnStyle}>↺</button>
            </>
          )}
          <button onClick={onClose} style={zoomBtnStyle}>✕</button>
        </div>
      </div>

      <div style={{ flex: 1, overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {loading && <div style={{ color: 'var(--text-tertiary)' }}>加载中...</div>}

        {isImage && content && (
          <img
            src={`file://${content}`}
            alt={file.name}
            style={{
              maxWidth: '100%',
              maxHeight: '100%',
              objectFit: 'contain',
              transform: `scale(${imageScale})`,
              transition: 'transform 0.2s',
            }}
            onError={() => setContent('')}
          />
        )}

        {isVideo && content && (
          <video
            src={`file://${content}`}
            controls
            autoPlay
            style={{ maxWidth: '100%', maxHeight: '100%' }}
          />
        )}

        {!isImage && !isVideo && (
          <div style={{
            padding: 16,
            color: 'var(--text-secondary)',
            fontSize: 'var(--font-size-sm)',
            fontFamily: 'monospace',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-all',
          }}>
            <div style={{ marginBottom: 12 }}>
              <div>路径: {file.path}</div>
              <div>大小: {formatSize(file.size)}</div>
              <div>修改时间: {new Date(file.dateModified).toLocaleString('zh-CN')}</div>
              <div>类型: {file.isDirectory ? '文件夹' : file.extension.toUpperCase()}</div>
            </div>
            {content && <div style={{ borderTop: '1px solid var(--border-secondary)', paddingTop: 12 }}>{content}</div>}
          </div>
        )}
      </div>

      <div style={{
        padding: '4px 12px',
        borderTop: '1px solid var(--border-secondary)',
        fontSize: 'var(--font-size-xs)',
        color: 'var(--text-tertiary)',
      }}>
        {formatSize(file.size)} · {new Date(file.dateModified).toLocaleString('zh-CN')}
      </div>
    </div>
  )
}

const zoomBtnStyle: React.CSSProperties = {
  width: 24, height: 24,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  background: 'transparent', border: '1px solid var(--border-primary)',
  borderRadius: 'var(--radius-sm)', cursor: 'pointer',
  fontSize: 12, color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
}

function getFileIcon(file: FileItem): string {
  if (file.isDirectory) return '📁'
  const ext = file.extension.toLowerCase()
  const map: Record<string, string> = {
    mp4:'🎬',mkv:'🎬',mov:'🎬',
    mp3:'🎵',wav:'🎵',
    jpg:'🖼️',jpeg:'🖼️',png:'🖼️',gif:'🖼️',
    pdf:'📕',doc:'📄',docx:'📄',xls:'📊',xlsx:'📊',
    zip:'📦',rar:'📦','7z':'📦',
    exe:'⚡',js:'💛',ts:'💙',py:'🐍',
  }
  return map[ext] || '📎'
}

function formatSize(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0)} ${units[i]}`
}

export default PreviewPane
