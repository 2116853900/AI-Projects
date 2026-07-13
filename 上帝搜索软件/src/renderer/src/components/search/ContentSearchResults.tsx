import { useSearchStore } from '../../stores/searchStore'

function ContentSearchResults() {
  const contentResults = useSearchStore(s => s.contentResults)
  const isContentSearching = useSearchStore(s => s.isContentSearching)
  const query = useSearchStore(s => s.query)

  if (query.mode !== 'content') return null

  if (isContentSearching) {
    return (
      <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-tertiary)' }}>
        正在搜索文档内容...
      </div>
    )
  }

  if (contentResults.length === 0 && query.keyword) {
    return (
      <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-tertiary)' }}>
        未找到包含 &quot;{query.keyword}&quot; 的文档
      </div>
    )
  }

  if (contentResults.length === 0) return null

  return (
    <div style={{
      padding: '8px 0',
      overflow: 'auto',
      flex: 1,
      background: 'var(--bg-tertiary)',
    }}>
      <div style={{
        padding: '4px 12px 8px',
        fontSize: 'var(--font-size-xs)',
        color: 'var(--text-tertiary)',
      }}>
        找到 {contentResults.length} 个文档
      </div>
      {contentResults.map((result, index) => (
        <div
          key={index}
          onClick={() => window.electronAPI?.openFile(result.file_path)}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            padding: '10px 16px',
            cursor: 'pointer',
            borderBottom: '1px solid var(--border-secondary)',
            transition: 'background var(--transition-fast)',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-hover)' }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
        >
          <div style={{
            fontSize: 'var(--font-size-sm)',
            fontWeight: 500,
            color: 'var(--text-primary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>
            <span style={{ marginRight: 8 }}>📄</span>
            {result.file_name}
          </div>
          <div style={{
            fontSize: 'var(--font-size-xs)',
            color: 'var(--text-secondary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>
            {result.file_path}
          </div>
          {result.snippet && (
            <div style={{
              fontSize: 'var(--font-size-xs)',
              color: 'var(--text-tertiary)',
              lineHeight: 1.4,
              marginTop: 2,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
            dangerouslySetInnerHTML={{
              __html: highlightKeyword(result.snippet, query.keyword)
            }}
            />
          )}
          <div style={{
            fontSize: 'var(--font-size-xs)',
            color: 'var(--text-tertiary)',
            marginTop: 2,
            display: 'flex',
            gap: 12,
          }}>
            <span>{formatFileSize(result.size_bytes)}</span>
            <span>{new Date(result.modified_ts * 1000).toLocaleDateString('zh-CN')}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

function highlightKeyword(text: string, keyword: string): string {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return text.replace(
    new RegExp(`(${escaped})`, 'gi'),
    '<mark style="background:rgba(var(--color-accent-rgb),0.2);color:var(--text-primary);padding:0 2px;border-radius:2px">$1</mark>'
  )
}

function formatFileSize(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0)} ${units[i]}`
}

export default ContentSearchResults
