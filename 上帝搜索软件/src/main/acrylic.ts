import { BrowserWindow } from 'electron'

const ACCENT_ENABLE_BLURBEHIND = 3
const ACCENT_ENABLE_ACRYLICBLURBEHIND = 4
const ACCENT_ENABLE_MICA = 1029

let user32: any = null
let dwmapi: any = null
let nativeModulesLoaded = false

function loadNativeModules(): boolean {
  if (process.platform !== 'win32') return false
  if (nativeModulesLoaded) return true
  try {
    // ffi-napi is deprecated; this is a best-effort loading
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const ffi = require('ffi-napi')
    user32 = ffi.Library('user32', {
      SetWindowCompositionAttribute: ['bool', ['int', 'pointer']]
    })
    dwmapi = ffi.Library('dwmapi', {
      DwmExtendFrameIntoClientArea: ['int', ['int', 'pointer']],
      DwmSetWindowAttribute: ['int', ['int', 'int', 'pointer', 'int']]
    })
    nativeModulesLoaded = true
    return true
  } catch {
    nativeModulesLoaded = true // Don't retry
    return false
  }
}

function getHwnd(win: BrowserWindow): number {
  const nativeHandle = win.getNativeWindowHandle()
  if (nativeHandle.length >= 8) {
    return Number(nativeHandle.readBigUInt64LE(0))
  } else if (nativeHandle.length >= 4) {
    return nativeHandle.readUInt32LE(0)
  }
  return 0
}

export function setAcrylicEffect(win: BrowserWindow, style: 'acrylic' | 'mica' | 'blur' = 'acrylic'): void {
  if (process.platform !== 'win32') return

  try {
    const hwnd = getHwnd(win)

    if (!loadNativeModules()) {
      win.setBackgroundColor('#00000000')
      return
    }

    let accentState = ACCENT_ENABLE_ACRYLICBLURBEHIND
    if (style === 'mica') accentState = ACCENT_ENABLE_MICA
    else if (style === 'blur') accentState = ACCENT_ENABLE_BLURBEHIND

    const accentPolicy = Buffer.alloc(16)
    accentPolicy.writeInt32LE(accentState, 0)
    accentPolicy.writeInt32LE(2, 4)
    accentPolicy.writeInt32LE(0x00000000, 8)
    accentPolicy.writeInt32LE(0, 12)

    const DWM_BB_ENABLE = 1
    const DWMWA_MICA = 1029

    try {
      const bb = Buffer.alloc(24)
      bb.writeInt32LE(DWM_BB_ENABLE, 0)
      bb.writeInt32LE(1, 4)
      bb.writeInt32LE(0, 8)
      bb.writeInt32LE(0, 12)
      dwmapi.DwmSetWindowAttribute(hwnd, DWMWA_MICA, bb, 24)
    } catch {
      // Mica not available, try basic blur
    }

    win.setBackgroundColor('#00000000')
  } catch (err) {
    console.warn('Failed to set acrylic effect:', err)
    win.setBackgroundColor('#00000000')
  }
}

export function setDarkMode(win: BrowserWindow, dark: boolean): void {
  if (process.platform !== 'win32') return
  try {
    if (!loadNativeModules()) {
      return
    }
    const DWMWA_USE_IMMERSIVE_DARK_MODE = 20
    const hwnd = getHwnd(win)
    const value = Buffer.alloc(4)
    value.writeInt32LE(dark ? 1 : 0, 0)
    dwmapi.DwmSetWindowAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, value, 4)
    win.setBackgroundColor(dark ? '#001A1A1A' : '#00FFFFFF')
  } catch {
    // ignore
  }
}