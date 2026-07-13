import type { FileItem } from '../../types'

interface FileItemViewProps {
  file: FileItem
  viewMode: 'grid' | 'list'
  isSelected: boolean
  onClick: (e: React.MouseEvent) => void
  onDoubleClick: () => void
  onDragStart?: (e: React.DragEvent, file: FileItem) => void
  onContextMenu?: (e: React.MouseEvent) => void
}

function FileItemView({ file, viewMode, isSelected, onClick, onDoubleClick, onDragStart, onContextMenu }: FileItemViewProps) {
  const icon = getFileIcon(file)
  const formattedSize = formatSize(file.size)
  const formattedDate = formatDate(file.dateModified)

  if (viewMode === 'grid') {
    return (
      <div
        onClick={onClick}
        onDoubleClick={onDoubleClick}
        draggable
        onContextMenu={onContextMenu}
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', file.path)
          e.dataTransfer.effectAllowed = 'copyMove'
          onDragStart?.(e, file)
          const dragImg = document.createElement('div')
          dragImg.textContent = file.name
          dragImg.style.cssText = 'padding:4px 12px;background:var(--bg-primary);border-radius:8px;font-size:12px;color:var(--text-primary);position:absolute;top:-1000px;'
          document.body.appendChild(dragImg)
          e.dataTransfer.setDragImage(dragImg, 0, 0)
          setTimeout(() => document.body.removeChild(dragImg), 0)
        }}
        style={{
          width: 128,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          padding: '8px 4px',
          borderRadius: 'var(--radius-md)',
          cursor: 'pointer',
          background: isSelected ? 'var(--bg-selected)' : 'transparent',
          border: isSelected ? '1px solid var(--color-accent)' : '1px solid transparent',
          transition: 'all var(--transition-fast)',
          userSelect: 'none',
        }}
        onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = 'var(--bg-hover)' }}
        onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent' }}
      >
        <div style={{
          width: 64,
          height: 64,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 32,
          marginBottom: 4,
          borderRadius: 'var(--radius-md)',
          background: isSelected ? 'rgba(var(--color-accent-rgb), 0.08)' : 'var(--bg-tertiary)',
        }}>
          {icon}
        </div>
        <div style={{
          fontSize: 'var(--font-size-xs)',
          color: 'var(--text-primary)',
          textAlign: 'center',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          maxWidth: '100%',
          lineHeight: 1.3,
        }}>
          {file.name}
        </div>
      </div>
    )
  }

  return (
    <div
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      draggable
      onContextMenu={onContextMenu}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', file.path)
        e.dataTransfer.effectAllowed = 'copyMove'
        onDragStart?.(e, file)
        const dragImg = document.createElement('div')
        dragImg.textContent = file.name
        dragImg.style.cssText = 'padding:4px 12px;background:var(--bg-primary);border-radius:8px;font-size:12px;color:var(--text-primary);position:absolute;top:-1000px;'
        document.body.appendChild(dragImg)
        e.dataTransfer.setDragImage(dragImg, 0, 0)
        setTimeout(() => document.body.removeChild(dragImg), 0)
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '4px 12px',
        height: 32,
        cursor: 'pointer',
        background: isSelected ? 'var(--bg-selected)' : 'transparent',
        borderBottom: '1px solid var(--border-secondary)',
        transition: 'background var(--transition-fast)',
        userSelect: 'none',
        fontSize: 'var(--font-size-sm)',
      }}
      onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = 'var(--bg-hover)' }}
      onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent' }}
    >
      <span style={{ fontSize: 18, width: 24, textAlign: 'center', flexShrink: 0 }}>{icon}</span>
      <span style={{
        flex: 1,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        color: 'var(--text-primary)',
      }}>
        {file.name}
      </span>
      <span style={{ width: 80, textAlign: 'right', color: 'var(--text-tertiary)', flexShrink: 0 }}>
        {formattedDate}
      </span>
      <span style={{ width: 80, textAlign: 'right', color: 'var(--text-tertiary)', flexShrink: 0 }}>
        {file.isDirectory ? '--' : formattedSize}
      </span>
      <span style={{ width: 60, textAlign: 'right', color: 'var(--text-tertiary)', flexShrink: 0 }}>
        {file.isDirectory ? '文件夹' : file.extension.toUpperCase()}
      </span>
    </div>
  )
}

function getFileIcon(file: FileItem): string {
  if (file.isDirectory) return '📁'

  const ext = file.extension.toLowerCase()
  const iconMap: Record<string, string> = {
    mp4: '🎬', mkv: '🎬', mov: '🎬', avi: '🎬', wmv: '🎬', flv: '🎬', webm: '🎬',
    mp3: '🎵', wav: '🎵', flac: '🎵', aac: '🎵', ogg: '🎵',
    jpg: '🖼️', jpeg: '🖼️', png: '🖼️', gif: '🖼️', bmp: '🖼️', svg: '🖼️', webp: '🖼️', ico: '🖼️',
    pdf: '📕', doc: '📄', docx: '📄', xls: '📊', xlsx: '📊', ppt: '📽️', pptx: '📽️',
    txt: '📝', md: '📝', csv: '📊', json: '📝', xml: '📝',
    zip: '📦', rar: '📦', '7z': '📦', tar: '📦', gz: '📦', iso: '💿',
    js: '💛', ts: '💙', tsx: '💙', jsx: '💛', py: '🐍', rs: '🦀', go: '🔵',
    java: '☕', cpp: '⚙️', c: '⚙️', h: '⚙️', css: '🎨', scss: '🎨', html: '🌐',
    exe: '⚡', msi: '⚡', lnk: '🔗', bat: '⚙️', cmd: '⚙️',
  }
  return iconMap[ext] || '📎'
}

function formatSize(bytes: number): string {
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0)} ${units[i]}`
}

function formatDate(timestamp: number): string {
  if (!timestamp) return '--'
  const date = new Date(timestamp)
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  const hours = Math.floor(diff / 3600000)

  if (hours < 24) {
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  }
  if (hours < 168) {
    const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
    return days[date.getDay()]
  }
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`
}

export default FileItemView
