import { useCallback } from 'react'
import ContextMenu, { type ContextMenuItem } from '../ui/ContextMenu'
import { useFileStore } from '../../stores/fileStore'
import { useLayoutStore } from '../../stores/layoutStore'
import type { FileItem } from '../../types'

interface FileContextMenuProps {
  x: number
  y: number
  files: FileItem[]
  panelId: string
  onClose: () => void
}

function FileContextMenu({ x, y, files, panelId, onClose }: FileContextMenuProps) {
  const clipboard = useFileStore(s => s.clipboard)
  const setClipboard = useFileStore(s => s.setClipboard)
  const clearSelection = useFileStore(s => s.clearSelection)
  const addPanel = useLayoutStore(s => s.addPanel)
  const addTab = useLayoutStore(s => s.addTab)

  const handleAction = useCallback(async (action: string) => {
    const paths = files.map(f => f.path)

    switch (action) {
      case 'open':
        for (const f of files) {
          if (f.isDirectory) {
            addTab(panelId, f.path, f.name)
          } else {
            await window.electronAPI?.openFile(f.path)
          }
        }
        break
      case 'openInNewPanel':
        if (files[0]?.isDirectory) {
          addPanel(files[0].path, files[0].name)
        }
        break
      case 'cut':
        setClipboard({ files: paths, operation: 'cut' })
        break
      case 'copy':
        setClipboard({ files: paths, operation: 'copy' })
        break
      case 'paste': {
        if (!clipboard) break
        const targetDir = files[0]?.isDirectory ? files[0].path : files[0]?.path.substring(0, files[0].path.lastIndexOf('\\'))
        if (!targetDir) break
        if (clipboard.operation === 'cut') {
          await window.electronAPI?.moveFiles(clipboard.files, targetDir)
          setClipboard(null)
        } else {
          await window.electronAPI?.copyFiles(clipboard.files, targetDir)
        }
        break
      }
      case 'delete':
        await window.electronAPI?.deleteFiles(paths)
        clearSelection()
        break
      case 'rename':
        if (files.length === 1) {
          const newName = prompt('重命名为:', files[0].name)
          if (newName && newName !== files[0].name) {
            await window.electronAPI?.renameFile(files[0].path, newName)
          }
        }
        break
      case 'copyPath':
        await navigator.clipboard.writeText(paths.join('\n'))
        break
      case 'openInExplorer':
        for (const p of paths) {
          await window.electronAPI?.openInExplorer(p)
        }
        break
      case 'properties':
        for (const p of paths) {
          await window.electronAPI?.showProperties(p)
        }
        break
      case 'addToFavorites': {
        const favs = JSON.parse(localStorage.getItem('favorites') || '[]')
        for (const p of paths) {
          if (!favs.includes(p)) favs.push(p)
        }
        localStorage.setItem('favorites', JSON.stringify(favs))
        break
      }
    }
    onClose()
  }, [files, panelId, clipboard, setClipboard, clearSelection, addPanel, addTab, onClose])

  const isSingleFile = files.length === 1
  const isSingleDir = isSingleFile && files[0].isDirectory
  const isMulti = files.length > 1
  const hasClipboard = !!clipboard

  const items: ContextMenuItem[] = []

  if (isSingleFile && !isSingleDir) {
    items.push({ label: '打开', onClick: () => handleAction('open') })
  }
  if (isSingleDir) {
    items.push({ label: '打开', onClick: () => handleAction('open') })
    items.push({ label: '在新分栏中打开', onClick: () => handleAction('openInNewPanel') })
  }

  if (!isMulti && !isSingleDir) {
    items.push({ label: '用指定程序打开', onClick: () => handleAction('open') })
  }

  if (items.length > 0) items.push({ label: '', separator: true })

  items.push({ label: '剪切', shortcut: 'Ctrl+X', onClick: () => handleAction('cut') })
  items.push({ label: '复制', shortcut: 'Ctrl+C', onClick: () => handleAction('copy') })

  if (hasClipboard) {
    items.push({ label: '粘贴', shortcut: 'Ctrl+V', onClick: () => handleAction('paste') })
  }

  items.push({ label: '', separator: true })
  items.push({ label: '删除', shortcut: 'Del', danger: true, onClick: () => handleAction('delete') })
  items.push({ label: '重命名', shortcut: 'F2', onClick: () => handleAction('rename') })

  items.push({ label: '', separator: true })
  items.push({ label: '复制完整路径', shortcut: 'Ctrl+Shift+C', onClick: () => handleAction('copyPath') })
  items.push({ label: '打开所在文件夹', onClick: () => handleAction('openInExplorer') })

  if (isSingleDir) {
    items.push({ label: '添加到收藏夹', onClick: () => handleAction('addToFavorites') })
  }

  items.push({ label: '', separator: true })
  items.push({ label: '属性', shortcut: 'Alt+Enter', onClick: () => handleAction('properties') })

  return <ContextMenu items={items} x={x} y={y} onClose={onClose} />
}

export default FileContextMenu
