import { execSync, execFileSync, spawn } from 'child_process'
import { join } from 'path'
import { platform } from 'os'
import { existsSync, statSync } from 'fs'

export interface EverythingResult {
  name: string
  path: string
  fullPath: string
  size: number
  dateModified: number
  dateCreated: number
  attributes: number
  runCount: number
  dateRun: number
  dateRecentlyChanged: number
  fileListFilename?: string
}

export interface EverythingQuery {
  search: string
  maxResults?: number
  offset?: number
  sort?: 'name' | 'path' | 'size' | 'dateModified'
  ascending?: boolean
  matchPath?: boolean
  matchCase?: boolean
  matchWholeWord?: boolean
  regex?: boolean
}

function getEverythingPath(): string | null {
  const possiblePaths = [
    'C:\\Program Files\\Everything\\Everything.exe',
    'C:\\Program Files (x86)\\Everything\\Everything.exe',
    join(process.env.LOCALAPPDATA || '', 'Everything\\Everything.exe'),
    join(process.env.ProgramFiles || '', 'Everything\\Everything.exe')
  ]
  for (const p of possiblePaths) {
    if (existsSync(p)) {
      return p
    }
  }
  return null
}

function isEverythingRunning(): boolean {
  try {
    const result = execSync('tasklist /FI "IMAGENAME eq Everything.exe" /NH', { encoding: 'utf8' })
    return result.includes('Everything.exe')
  } catch {
    return false
  }
}

function startEverything(): boolean {
  try {
    const everythingPath = getEverythingPath()
    if (!everythingPath) return false
    spawn(everythingPath, ['-startup'], { detached: true, stdio: 'ignore' }).unref()
    return true
  } catch {
    return false
  }
}

class EverythingClient {
  private available: boolean = false
  private esPath: string = ''
  private fallbackActive: boolean = false

  constructor() {
    this.detectEverything()
  }

  private detectEverything(): void {
    if (platform() !== 'win32') {
      this.available = false
      return
    }

    const everythingDir = 'C:\\Program Files\\Everything'
    const esExe = join(everythingDir, 'es.exe')

    try {
      execFileSync(esExe, ['/?'], { stdio: 'pipe', timeout: 3000, windowsHide: true })
      this.esPath = esExe
      this.available = true
      return
    } catch {
      // Try alternative locations
    }

    const altPath = join(process.env.LOCALAPPDATA || '', 'Everything', 'es.exe')
    try {
      execFileSync(altPath, ['/?'], { stdio: 'pipe', timeout: 3000, windowsHide: true })
      this.esPath = altPath
      this.available = true
      return
    } catch {
      // Continue to start Everything
    }

    if (!isEverythingRunning()) {
      startEverything()
    }
  }

  isAvailable(): boolean {
    return this.available
  }

  isFallbackActive(): boolean {
    return this.fallbackActive
  }

  async search(query: EverythingQuery): Promise<EverythingResult[]> {
    if (!this.available) {
      return await this.fallbackSearch(query)
    }

    try {
      return this.executeEverythingSearch(query)
    } catch (err) {
      console.warn('Everything search failed, using fallback:', err)
      this.fallbackActive = true
      return await this.fallbackSearch(query)
    }
  }

  private executeEverythingSearch(query: EverythingQuery): EverythingResult[] {
    const args: string[] = []

    let searchStr = query.search || ''
    if (query.matchPath) searchStr = `path:${searchStr}`
    if (query.matchCase) args.push('-case')
    if (query.matchWholeWord) args.push('-whole-word')
    if (query.regex) args.push('-regex')

    args.push('-n', String(query.maxResults || 100))
    args.push('-s')
    args.push('-csv')
    args.push(searchStr)

    const result = execFileSync(this.esPath, args, {
      encoding: 'utf8',
      maxBuffer: 50 * 1024 * 1024,
      timeout: 10000,
      windowsHide: true
    })

    return this.parseCSVResults(result)
  }

  private parseCSVResults(csv: string): EverythingResult[] {
    const lines = csv.trim().split('\n')
    if (lines.length < 2) return []

    const results: EverythingResult[] = []
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim()
      if (!line) continue

      // Proper CSV parsing that handles quoted fields containing commas
      const parts = this.parseCSVLine(line)
      if (parts.length < 4) continue

      const name = parts[0] || ''
      const fullPath = parts[1] || ''
      const path = fullPath.substring(0, fullPath.lastIndexOf('\\'))
      const size = parseInt(parts[2] || '0') || 0
      const dateModified = parts[3] ? new Date(parts[3]).getTime() : 0
      const dateCreated = parts[4] ? new Date(parts[4]).getTime() : 0
      const attributes = parseInt(parts[5] || '0') || 0

      if (isNaN(dateModified)) continue

      results.push({
        name,
        path,
        fullPath,
        size,
        dateModified,
        dateCreated,
        attributes,
        runCount: 0,
        dateRun: 0,
        dateRecentlyChanged: 0
      })
    }

    return results
  }

  private parseCSVLine(line: string): string[] {
    const result: string[] = []
    let current = ''
    let inQuotes = false

    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (ch === '"') {
        if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
          // Escaped quote within quoted field
          current += '"'
          i++
        } else {
          inQuotes = !inQuotes
        }
      } else if (ch === ',' && !inQuotes) {
        result.push(current)
        current = ''
      } else {
        current += ch
      }
    }
    result.push(current)
    return result
  }

  private async fallbackSearch(query: EverythingQuery): Promise<EverythingResult[]> {
    this.fallbackActive = true
    const results: EverythingResult[] = []
    const searchTerm = query.search.toLowerCase()
    const maxResults = query.maxResults || 100

    try {
      const { readdir, stat } = await import('fs/promises')

      async function scanDir(dir: string, depth: number = 0): Promise<void> {
        if (depth > 3 || results.length >= maxResults) return
        try {
          const entries = await readdir(dir, { withFileTypes: true })
          for (const entry of entries) {
            if (results.length >= maxResults) break
            const fullPath = join(dir, entry.name)
            if (entry.name.toLowerCase().includes(searchTerm)) {
              try {
                const stats = await stat(fullPath)
                results.push({
                  name: entry.name,
                  path: dir,
                  fullPath,
                  size: stats.size,
                  dateModified: stats.mtimeMs,
                  dateCreated: stats.birthtimeMs,
                  attributes: 0,
                  runCount: 0,
                  dateRun: 0,
                  dateRecentlyChanged: stats.ctimeMs
                })
              } catch { /* skip inaccessible files */ }
            }
            if (entry.isDirectory()) {
              await scanDir(fullPath, depth + 1)
            }
          }
        } catch { /* skip inaccessible directories */ }
      }

      const homeDir = process.env.USERPROFILE || 'C:\\Users\\Default'
      const searchDirs = [homeDir, join(homeDir, 'Desktop'), join(homeDir, 'Documents'), join(homeDir, 'Downloads')]
      for (const dir of searchDirs) {
        if (results.length >= maxResults) break
        await scanDir(dir)
      }
    } catch (err) {
      console.error('Fallback search error:', err)
    }

    return results
  }

  getFileTypeFilter(extensions: string[]): string {
    return extensions.map(ext => `*.${ext}`).join('|')
  }
}

const everythingClient = new EverythingClient()

export { everythingClient }
export default EverythingClient
