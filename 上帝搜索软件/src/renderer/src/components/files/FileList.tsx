import { useRef, useCallback, useEffect, useState, useMemo } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { useFileStore } from '../../stores/fileStore'
import { FileContextMenu } from '../context'
import type { FileItem } from '../../types'
import FileItemView from './FileItemView'
import { PreviewPane } from '../preview'

interface FileListProps {
  panelId: string
  files: FileItem[]
  viewMode?: 'grid' | 'list'
}

function FileList({ panelId, files, viewMode = 'grid' }: FileListProps) {
  const parentRef = useRef<HTMLDivElement>(null)
  const toggleSelect = useFileStore(s => s.toggleSelect)
  const selectRange = useFileStore(s => s.selectRange)
  const selectAll = useFileStore(s => s.selectAll)
  const clearSelection = useFileStore(s => s.clearSelection)
  const selectedFiles = useFileStore(s => s.selectedFiles)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; files: FileItem[] } | null>(null)
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null)

  const isGrid = viewMode === 'grid'

  const gridConfig = useMemo(() => {
    if (!isGrid) return { columns: 1, itemWidth: 0 }
    const containerWidth = parentRef.current?.clientWidth || 800
    const itemWidth = 128
    const gap = 8
    const columns = Math.max(1, Math.floor((containerWidth - 16) / (itemWidth + gap)))
    return { columns, itemWidth }
  }, [isGrid])

  const rowCount = isGrid ? Math.ceil(files.length / gridConfig.columns) : files.length

  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => isGrid ? 140 : 32,
    overscan: 5,
  })

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'a') {
        e.preventDefault()
        selectAll()
      }
      if (e.key === 'Escape') {
        clearSelection()
      }
      if (e.key === ' ' && !e.ctrlKey && !e.metaKey && selectedFiles.length > 0) {
        e.preventDefault()
        const file = files.find(f => f.path === selectedFiles[0])
        if (file && previewFile?.path !== file.path) {
          setPreviewFile(file)
        }
      }
    }
    const parent = parentRef.current
    parent?.addEventListener('keydown', handleKeyDown)
    return () => parent?.removeEventListener('keydown', handleKeyDown)
  }, [selectAll, clearSelection, selectedFiles, files, previewFile])

  const handleItemClick = useCallback((file: FileItem, index: number, e: React.MouseEvent) => {
    if (e.ctrlKey || e.metaKey) {
      toggleSelect(file.path)
    } else if (e.shiftKey && selectedFiles.length > 0) {
      const lastSelectedIdx = files.findIndex(f => f.path === selectedFiles[selectedFiles.length - 1])
      if (lastSelectedIdx >= 0) {
        selectRange(lastSelectedIdx, index)
      }
    } else {
      clearSelection()
      toggleSelect(file.path)
    }
  }, [files, selectedFiles, toggleSelect, selectRange, clearSelection])

  const items = virtualizer.getVirtualItems()

  return (
    <div
      ref={parentRef}
      tabIndex={0}
      onContextMenu={(e) => {
        e.preventDefault()
        const clickedFiles = selectedFiles.length > 0
          ? files.filter(f => selectedFiles.includes(f.path))
          : []
        setContextMenu({ x: e.clientX, y: e.clientY, files: clickedFiles })
      }}
      style={{
        flex: 1,
        overflow: 'auto',
        outline: 'none',
        padding: isGrid ? 8 : 0,
        position: 'relative',
      }}
    >
      <div
        style={{
          height: virtualizer.getTotalSize(),
          width: '100%',
          position: 'relative',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            transform: `translateY(${items[0]?.start ?? 0}px)`,
          }}
        >
          {items.map((virtualRow) => {
            const rowIndex = virtualRow.index

            if (isGrid) {
              const rowFiles = files.slice(
                rowIndex * gridConfig.columns,
                (rowIndex + 1) * gridConfig.columns
              )
              return (
                <div
                  key={virtualRow.key}
                  data-index={virtualRow.index}
                  ref={virtualizer.measureElement}
                  style={{
                    display: 'flex',
                    gap: 8,
                    padding: '0 4px 8px',
                    minHeight: 140,
                  }}
                >
                  {rowFiles.map((file, colIdx) => (
                    <FileItemView
                      key={file.path}
                      file={file}
                      viewMode="grid"
                      isSelected={selectedFiles.includes(file.path)}
                      onClick={(e) => handleItemClick(file, rowIndex * gridConfig.columns + colIdx, e)}
                      onDoubleClick={() => {
                        if (file.isDirectory) {
                          window.electronAPI?.openPath(file.path)
                        } else {
                          window.electronAPI?.openFile(file.path)
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        if (!selectedFiles.includes(file.path)) {
                          clearSelection()
                          toggleSelect(file.path)
                        }
                        const currentSelected = useFileStore.getState().selectedFiles
                        const ctxFiles = currentSelected.length > 0
                          ? files.filter(f => currentSelected.includes(f.path))
                          : [file]
                        setContextMenu({ x: e.clientX, y: e.clientY, files: ctxFiles })
                      }}
                    />
                  ))}
                </div>
              )
            }

            const file = files[rowIndex]
            return (
              <div
                key={virtualRow.key}
                data-index={virtualRow.index}
                ref={virtualizer.measureElement}
              >
                <FileItemView
                  file={file}
                  viewMode="list"
                  isSelected={selectedFiles.includes(file.path)}
                  onClick={(e) => handleItemClick(file, rowIndex, e)}
                  onDoubleClick={() => {
                    if (file.isDirectory) {
                      window.electronAPI?.openPath(file.path)
                    } else {
                      window.electronAPI?.openFile(file.path)
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    if (!selectedFiles.includes(file.path)) {
                      clearSelection()
                      toggleSelect(file.path)
                    }
                    const currentSelected = useFileStore.getState().selectedFiles
                    const ctxFiles = currentSelected.length > 0
                      ? files.filter(f => currentSelected.includes(f.path))
                      : [file]
                    setContextMenu({ x: e.clientX, y: e.clientY, files: ctxFiles })
                  }}
                />
              </div>
            )
          })}
        </div>
      </div>
      {previewFile && (
        <PreviewPane file={previewFile} onClose={() => setPreviewFile(null)} />
      )}
      {contextMenu && (
        <FileContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          files={contextMenu.files}
          panelId={panelId}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  )
}

export default FileList
