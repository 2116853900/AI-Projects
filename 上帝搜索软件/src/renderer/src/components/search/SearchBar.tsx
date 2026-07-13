import { useState, useCallback, useEffect, useRef } from 'react'
import { useSearchStore } from '../../stores/searchStore'
import Input from '../ui/Input'
import Toggle from '../ui/Toggle'
import CapsuleGroup from '../ui/CapsuleGroup'
import Slider from '../ui/Slider'
import Select from '../ui/Select'
import type { SearchQuery } from '../../types'

const FILE_TYPE_OPTIONS = [
  { label: '全部', value: 'all' },
  { label: '视频', value: 'video' },
  { label: '文档', value: 'document' },
  { label: '文件夹', value: 'folder' },
  { label: '应用程序', value: 'application' },
  { label: '压缩包', value: 'archive' },
  { label: '自定义', value: 'custom' },
]

const SORT_OPTIONS = [
  { label: '名称', value: 'name' },
  { label: '路径', value: 'path' },
  { label: '修改时间', value: 'dateModified' },
  { label: '大小', value: 'size' },
]

function SearchBar() {
  const query = useSearchStore(s => s.query)
  const setQuery = useSearchStore(s => s.setQuery)
  const setResults = useSearchStore(s => s.setResults)
  const setIsSearching = useSearchStore(s => s.setIsSearching)
  const setSuggestions = useSearchStore(s => s.setSuggestions)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [customExt, setCustomExt] = useState('')
  const debounceRef = useRef<ReturnType<typeof setTimeout>>()
  const searchBarRef = useRef<HTMLDivElement>(null)

  const performSearch = useCallback(async (searchQuery: SearchQuery) => {
    if (searchQuery.mode === 'content' && searchQuery.keyword.trim()) {
      useSearchStore.getState().setIsContentSearching(true)
      try {
        const contentResults = await window.electronAPI?.contentSearch(searchQuery.keyword, 50)
        useSearchStore.getState().setContentResults(contentResults || [])
      } catch {
        useSearchStore.getState().setContentResults([])
      } finally {
        useSearchStore.getState().setIsContentSearching(false)
      }
      return
    }

    const hasNoFilters = !searchQuery.keyword.trim()
      && (!searchQuery.fileType || searchQuery.fileType === 'all')
      && !searchQuery.sizeMin
      && !searchQuery.sizeMax
      && !searchQuery.dateFrom

    if (hasNoFilters) {
      setResults([])
      return
    }

    setIsSearching(true)
    try {
      const results = await window.electronAPI?.searchFiles({
        keyword: searchQuery.keyword,
        fileType: searchQuery.fileType === 'custom' ? undefined : searchQuery.fileType,
        customExtensions: searchQuery.fileType === 'custom' ? customExt.split(',').map(s => s.trim()).filter(Boolean) : undefined,
        sizeMin: searchQuery.sizeMin,
        sizeMax: searchQuery.sizeMax,
        dateFrom: searchQuery.dateFrom,
        dateTo: searchQuery.dateTo,
        sortBy: searchQuery.sortBy as 'name' | 'path' | 'size' | 'dateModified' | undefined,
        sortOrder: searchQuery.sortOrder,
        searchPath: searchQuery.searchScope === 'specific-folder' ? searchQuery.specificFolder : undefined,
        maxResults: 500,
      })
      setResults(results || [])
    } catch {
      setResults([])
    } finally {
      setIsSearching(false)
    }
  }, [setResults, setIsSearching, customExt])

  const handleKeywordChange = useCallback((value: string) => {
    const newQuery = { ...query, keyword: value }
    setQuery(newQuery)

    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => performSearch(newQuery), 150)

    if (value.length > 1) {
      window.electronAPI?.getSearchSuggestions(value).then(setSuggestions)
      setShowSuggestions(true)
    } else {
      setShowSuggestions(false)
    }
  }, [query, setQuery, performSearch, setSuggestions])

  const handleFileTypeChange = useCallback((type: string) => {
    const newQuery = { ...query, fileType: type }
    setQuery(newQuery)
    if (type === 'custom') return
    performSearch(newQuery)
  }, [query, setQuery, performSearch])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchBarRef.current && !searchBarRef.current.contains(e.target as Node)) {
        setShowSuggestions(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const suggestions = useSearchStore(s => s.suggestions)

  return (
    <div ref={searchBarRef} style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', maxWidth: 700 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Toggle
          checked={query.mode === 'content'}
          onChange={(checked) => setQuery({ mode: checked ? 'content' : 'filename' })}
          labelLeft="文件名"
          labelRight="内容"
        />
        <div style={{ flex: 1, position: 'relative' }}>
          <div className="aurora-glow" style={{ borderRadius: 'var(--radius-full)' }}>
            <Input
              variant="search"
              placeholder={query.mode === 'content' ? '搜索文档内的文字...' : '搜索文件名...'}
              value={query.keyword}
              onChange={(e) => handleKeywordChange((e.target as HTMLInputElement).value)}
              onClear={() => { setQuery({ keyword: '' }); setResults([]); performSearch({ ...query, keyword: '' }) }}
              onKeyDown={(e) => { if (e.key === 'Enter') performSearch(query) }}
            />
          </div>
          {showSuggestions && suggestions.length > 0 && (
            <div style={{
              position: 'absolute',
              top: '100%',
              left: 0, right: 0,
              marginTop: 4,
              background: 'var(--bg-primary)',
              backdropFilter: 'blur(30px)',
              WebkitBackdropFilter: 'blur(30px)',
              border: '1px solid var(--border-primary)',
              borderRadius: 'var(--radius-md)',
              boxShadow: 'var(--shadow-lg)',
              zIndex: 'var(--z-dropdown)',
              overflow: 'hidden',
            }}>
              {suggestions.map((s, i) => (
                <button
                  key={i}
                  onClick={() => {
                    setQuery({ keyword: s })
                    setShowSuggestions(false)
                    performSearch({ ...query, keyword: s })
                  }}
                  style={{
                    width: '100%', textAlign: 'left',
                    padding: '6px 16px',
                    background: 'transparent', border: 'none', cursor: 'pointer',
                    fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)',
                    fontFamily: 'var(--font-family)',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-hover)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <CapsuleGroup
        options={FILE_TYPE_OPTIONS}
        value={query.fileType}
        onChange={handleFileTypeChange}
        size="sm"
      />

      {query.fileType === 'custom' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>扩展名:</span>
          <Input
            placeholder="mp4, pdf, docx"
            value={customExt}
            onChange={(e) => setCustomExt((e.target as HTMLInputElement).value)}
            style={{ width: 200 }}
          />
        </div>
      )}

      <button
        onClick={() => setShowAdvanced(!showAdvanced)}
        style={{
          display: 'flex', alignItems: 'center', gap: 4,
          background: 'none', border: 'none', cursor: 'pointer',
          fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)',
          fontFamily: 'var(--font-family)',
          padding: '2px 0',
        }}
      >
        <span style={{ transform: showAdvanced ? 'rotate(90deg)' : 'none', transition: 'transform var(--transition-fast)' }}>▶</span>
        高级筛选
      </button>

      {showAdvanced && (
        <div style={{
          display: 'flex', flexDirection: 'column', gap: 12,
          padding: '12px 16px',
          background: 'var(--bg-secondary)',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-primary)',
        }}>
          <div style={{ display: 'flex', gap: 16 }}>
            <div style={{ flex: 1 }}>
              <Slider
                min={0} max={1073741824} step={1048576}
                value={query.sizeMin || 0}
                onChange={(v) => { setQuery({ sizeMin: v }); performSearch({ ...query, sizeMin: v }) }}
                label="最小大小"
                formatValue={formatSizeSlider}
              />
            </div>
            <div style={{ flex: 1 }}>
              <Slider
                min={0} max={10737418240} step={10485760}
                value={query.sizeMax || 10737418240}
                onChange={(v) => { setQuery({ sizeMax: v }); performSearch({ ...query, sizeMax: v }) }}
                label="最大大小"
                formatValue={formatSizeSlider}
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>修改日期:</span>
            {[
              { label: '今天', days: 0 },
              { label: '近7天', days: 7 },
              { label: '近30天', days: 30 },
              { label: '近一年', days: 365 },
              { label: '不限', days: -1 },
            ].map(opt => (
              <button
                key={opt.days}
                onClick={() => {
                  const dateTo = opt.days >= 0 ? Date.now() : undefined
                  const dateFrom = opt.days >= 0 ? Date.now() - opt.days * 86400000 : undefined
                  setQuery({ dateFrom, dateTo })
                  performSearch({ ...query, dateFrom, dateTo })
                }}
                style={{
                  padding: '2px 10px',
                  fontSize: 'var(--font-size-xs)',
                  borderRadius: 'var(--radius-full)',
                  border: '1px solid var(--border-primary)',
                  background: 'var(--bg-tertiary)',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontFamily: 'var(--font-family)',
                  transition: 'all var(--transition-fast)',
                }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--color-accent)'; e.currentTarget.style.color = 'var(--text-primary)' }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-primary)'; e.currentTarget.style.color = 'var(--text-secondary)' }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>排序:</span>
            <Select
              options={SORT_OPTIONS}
              value={query.sortBy || 'name'}
              onChange={(v) => { setQuery({ sortBy: v }); performSearch({ ...query, sortBy: v }) }}
              style={{ width: 120 }}
            />
            <Toggle
              checked={query.sortOrder === 'desc'}
              onChange={(checked) => { setQuery({ sortOrder: checked ? 'desc' : 'asc' }); performSearch({ ...query, sortOrder: checked ? 'desc' : 'asc' }) }}
              labelLeft="升序"
              labelRight="降序"
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>搜索范围:</span>
            <Select
              options={[
                { label: '全局搜索', value: 'global' },
                { label: '当前分栏', value: 'current-panel' },
                { label: '指定文件夹', value: 'specific-folder' },
              ]}
              value={query.searchScope}
              onChange={async (v) => {
                if (v === 'specific-folder') {
                  const folder = await window.electronAPI?.openDirectoryDialog()
                  if (folder) {
                    setQuery({ searchScope: 'specific-folder', specificFolder: folder })
                    performSearch({ ...query, searchScope: 'specific-folder', specificFolder: folder })
                  }
                } else {
                  setQuery({ searchScope: v as 'global' | 'current-panel', specificFolder: undefined })
                  performSearch({ ...query, searchScope: v as 'global' | 'current-panel', specificFolder: undefined })
                }
              }}
              style={{ width: 150 }}
            />
            {query.searchScope === 'specific-folder' && query.specificFolder && (
              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}>
                {query.specificFolder}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function formatSizeSlider(bytes: number): string {
  if (bytes === 0) return '0 B'
  if (bytes >= 1073741824) return `${(bytes / 1073741824).toFixed(1)} GB`
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(0)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${bytes} B`
}

export default SearchBar
