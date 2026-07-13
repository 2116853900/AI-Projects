import { access, copyFile, mkdir, readdir, rename, rmdir, stat, unlink, writeFile } from 'fs/promises'
import { join, basename, dirname, extname, normalize, isAbsolute, relative } from 'path'
import { app, shell } from 'electron'
import { execFile } from 'child_process'
import { promisify } from 'util'

const execFileAsync = promisify(execFile)

export interface FileInfo {
  name: string
  path: string
  size: number
  dateModified: number
  dateCreated: number
  isDirectory: boolean
  extension: string
  isHidden: boolean
}

export interface DriveInfo {
  name: string
  path: string
  type: string
  freeSpace: number
  totalSpace: number
}

export async function listDirectory(dirPath: string): Promise<FileInfo[]> {
  const entries = await readdir(dirPath, { withFileTypes: true })
  const results: FileInfo[] = []

  // Batch hidden-file detection via a single attrib call for the whole directory
  const hiddenSet = await getHiddenFilesBatch(dirPath, entries)

  for (const entry of entries) {
    try {
      const fullPath = join(dirPath, entry.name)
      const stats = await stat(fullPath)
      const ext = entry.isDirectory() ? '' : extname(entry.name).slice(1).toLowerCase()
      const isHidden = hiddenSet.has(entry.name) || entry.name.startsWith('.')

      results.push({
        name: entry.name,
        path: fullPath,
        size: stats.size,
        dateModified: stats.mtimeMs,
        dateCreated: stats.birthtimeMs,
        isDirectory: entry.isDirectory(),
        extension: ext,
        isHidden
      })
    } catch {
      // Skip inaccessible files
    }
  }

  // Sort: directories first, then by name
  results.sort((a, b) => {
    if (a.isDirectory && !b.isDirectory) return -1
    if (!a.isDirectory && b.isDirectory) return 1
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  })

  return results
}

async function getHiddenFilesBatch(dirPath: string, entries: { name: string }[]): Promise<Set<string>> {
  if (process.platform !== 'win32') return new Set()
  try {
    const filePaths = entries.map(e => join(dirPath, e.name))
    if (!filePaths.length) return new Set()
    const { stdout } = await execFileAsync('attrib', filePaths, { timeout: 10000, windowsHide: true })
    const hiddenSet = new Set<string>()
    const lines = stdout.split('\n')
    for (const line of lines) {
      if (line && line.includes('H') && line.length > 10) {
        const match = line.match(/[A-Za-z]:\\.+/)
        if (match) {
          const hiddenName = basename(match[0])
          if (hiddenName) hiddenSet.add(hiddenName)
        }
      }
    }
    return hiddenSet
  } catch {
    return new Set()
  }
}

async function isHiddenWindows(filePath: string): Promise<boolean> {
  try {
    const { stdout } = await execFileAsync('attrib', [filePath])
    return stdout.includes('H')
  } catch {
    return false
  }
}

export async function getDrives(): Promise<DriveInfo[]> {
  if (process.platform !== 'win32') return []

  try {
    const { stdout } = await execFileAsync('powershell', [
      '-NoProfile', '-NonInteractive', '-Command',
      'Get-CimInstance Win32_LogicalDisk | Select-Object DeviceID,DriveType,FreeSpace,Size | ConvertTo-Csv -NoTypeInformation'
    ], { timeout: 10000, windowsHide: true })
    const lines = stdout.trim().split('\n').slice(1)
    return lines
      .filter(line => line.trim())
      .map(line => {
        const parts = line.split(',').map(s => s.replace(/^"|"$/g, ''))
        return {
          name: parts[0] || '',
          path: (parts[0] || '') + '\\',
          type: mapDriveType(parseInt(parts[1] || '0')),
          freeSpace: parseInt(parts[2] || '0'),
          totalSpace: parseInt(parts[3] || '0')
        }
      })
      .filter(d => d.name)
  } catch {
    return [
      { name: 'C:', path: 'C:\\', type: 'Fixed', freeSpace: 0, totalSpace: 0 }
    ]
  }
}

function mapDriveType(type: number): string {
  const types: Record<number, string> = { 0: 'Unknown', 1: 'No Root', 2: 'Removable', 3: 'Fixed', 4: 'Network', 5: 'CD-ROM', 6: 'RAM Disk' }
  return types[type] || 'Unknown'
}

export async function getFileInfo(filePath: string): Promise<FileInfo | null> {
  try {
    const stats = await stat(filePath)
    const ext = stats.isDirectory() ? '' : extname(filePath).slice(1).toLowerCase()
    const hidden = process.platform === 'win32' ? await isHiddenWindows(filePath) : basename(filePath).startsWith('.')
    return {
      name: basename(filePath),
      path: filePath,
      size: stats.size,
      dateModified: stats.mtimeMs,
      dateCreated: stats.birthtimeMs,
      isDirectory: stats.isDirectory(),
      extension: ext,
      isHidden: hidden
    }
  } catch {
    return null
  }
}

export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath)
    return true
  } catch {
    return false
  }
}

export async function copyFiles(sourcePaths: string[], destDir: string): Promise<{ success: number; failed: number; errors: string[] }> {
  const errors: string[] = []
  let success = 0
  let failed = 0

  await mkdir(destDir, { recursive: true })

  for (const src of sourcePaths) {
    const dest = join(destDir, basename(src))
    try {
      await copyFile(src, dest)
      success++
    } catch (err: any) {
      failed++
      errors.push(`${basename(src)}: ${err.message}`)
    }
  }

  return { success, failed, errors }
}

export async function moveFiles(sourcePaths: string[], destDir: string): Promise<{ success: number; failed: number; errors: string[] }> {
  const errors: string[] = []
  let success = 0
  let failed = 0

  await mkdir(destDir, { recursive: true })

  for (const src of sourcePaths) {
    const dest = join(destDir, basename(src))
    try {
      await rename(src, dest)
      success++
    } catch (err: any) {
      failed++
      errors.push(`${basename(src)}: ${err.message}`)
    }
  }

  return { success, failed, errors }
}

export async function deleteFiles(filePaths: string[]): Promise<{ success: number; failed: number; errors: string[] }> {
  const errors: string[] = []
  let success = 0
  let failed = 0

  for (const fp of filePaths) {
    try {
      const info = await stat(fp)
      if (info.isDirectory()) {
        await rmdir(fp, { recursive: true })
      } else {
        await unlink(fp)
      }
      success++
    } catch (err: any) {
      failed++
      errors.push(`${basename(fp)}: ${err.message}`)
    }
  }

  return { success, failed, errors }
}

export async function renameFile(oldPath: string, newName: string): Promise<boolean> {
  const newPath = join(dirname(oldPath), newName)
  try {
    await rename(oldPath, newPath)
    return true
  } catch {
    return false
  }
}

export async function createFolder(parentPath: string, folderName: string): Promise<string | null> {
  const fullPath = join(parentPath, folderName)
  try {
    await mkdir(fullPath)
    return fullPath
  } catch {
    return null
  }
}

export async function writeTextFile(filePath: string, content: string): Promise<boolean> {
  try {
    await writeFile(filePath, content, 'utf-8')
    return true
  } catch {
    return false
  }
}

export async function openFile(filePath: string): Promise<void> {
  await shell.openPath(filePath)
}

export async function openInExplorer(filePath: string): Promise<void> {
  shell.showItemInFolder(filePath)
}

export async function showFileProperties(filePath: string): Promise<void> {
  if (process.platform === 'win32') {
    // explorer.exe requires each argument separately, avoid shell injection
    await execFileAsync('explorer', ['/select,', filePath])
  }
}

export async function getFileIcon(filePath: string, size: 'small' | 'large' = 'small'): Promise<string | null> {
  try {
    const { nativeImage } = await import('electron')
    const icon = await app.getFileIcon(filePath, { size })
    return icon.toDataURL()
  } catch {
    return null
  }
}

export function validatePath(userPath: string): string | null {
  try {
    if (!userPath || typeof userPath !== 'string') return null
    const normalized = normalize(userPath.trim())
    if (!isAbsolute(normalized)) return null

    // Reject NUL / control chars to prevent downstream truncation
    if (/[\x00-\x1f]/.test(normalized)) return null

    // Allow well-formed absolute paths (drive roots, UNC paths, regular paths)
    if (/^[A-Za-z]:\\?$/.test(normalized)) {
      return normalized
    }

    // Reject paths that attempt directory traversal after normalization
    const segments = normalized.split(/[\\/]/)
    if (segments.includes('..')) return null

    return normalized
  } catch {
    return null
  }
}
