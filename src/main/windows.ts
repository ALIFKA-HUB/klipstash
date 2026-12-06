import { join } from 'node:path'
import { BrowserWindow, screen } from 'electron'
import { IPC } from '../shared/ipc'
import type { SettingsStatus } from '../shared/types'

/** Manages Spotlight Quick Capture and Vault BrowserWindow lifecycles with navigation lockdown. */
export class WindowManager {
  private captureWin: BrowserWindow | null = null
  private vaultWin: BrowserWindow | null = null
  private capturePinned = false
  private quitting = false

  constructor(
    private readonly preloadPath: string,
    private readonly rendererDir: string,
    private readonly iconPath: string
  ) {}

  private getRendererUrl(file: 'index.html' | 'capture.html'): string | null {
    const devUrl = process.env.ELECTRON_RENDERER_URL
    if (!devUrl) return null
    return `${devUrl.replace(/\/$/, '')}/${file}`
  }

  private lockDownNavigation(win: BrowserWindow): void {
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-attach-webview', (event) => {
      event.preventDefault()
    })
    win.webContents.on('will-navigate', (event, targetUrl) => {
      const devUrl = process.env.ELECTRON_RENDERER_URL
      if (devUrl) {
        try {
          const allowedOrigin = new URL(devUrl).origin
          if (targetUrl.startsWith(`${allowedOrigin}/`)) {
            return
          }
        } catch {
          // Fall through to block navigation if devUrl is malformed
        }
      }
      event.preventDefault()
    })
  }

  private sendToWindows(channel: string, ...args: unknown[]): void {
    if (this.vaultWin && !this.vaultWin.isDestroyed()) {
      this.vaultWin.webContents.send(channel, ...args)
    }
    if (this.captureWin && !this.captureWin.isDestroyed()) {
      this.captureWin.webContents.send(channel, ...args)
    }
  }

  public createCaptureWindow(): BrowserWindow {
    if (this.captureWin && !this.captureWin.isDestroyed()) return this.captureWin

    const win = new BrowserWindow({
      width: 580,
      height: 360,
      minWidth: 460,
      minHeight: 260,
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: true,
      skipTaskbar: true,
      alwaysOnTop: true,
      icon: this.iconPath,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })

    this.lockDownNavigation(win)

    win.on('blur', () => {
      if (!this.capturePinned && win.isVisible()) {
        win.hide()
      }
    })

    win.on('close', (event) => {
      if (!this.quitting) {
        event.preventDefault()
        win.hide()
      }
    })

    const devUrl = this.getRendererUrl('capture.html')
    if (devUrl) {
      void win.loadURL(devUrl)
    } else {
      void win.loadFile(join(this.rendererDir, 'capture.html'))
    }

    this.captureWin = win
    return win
  }

  public createVaultWindow(): BrowserWindow {
    if (this.vaultWin && !this.vaultWin.isDestroyed()) return this.vaultWin

    const win = new BrowserWindow({
      width: 1240,
      height: 800,
      minWidth: 880,
      minHeight: 580,
      show: false,
      title: 'KlipStash',
      backgroundColor: '#141416',
      icon: this.iconPath,
      autoHideMenuBar: true,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })

    this.lockDownNavigation(win)

    win.on('close', (event) => {
      if (!this.quitting) {
        event.preventDefault()
        win.hide()
      }
    })

    const devUrl = this.getRendererUrl('index.html')
    if (devUrl) {
      void win.loadURL(devUrl)
    } else {
      void win.loadFile(join(this.rendererDir, 'index.html'))
    }

    this.vaultWin = win
    return win
  }

  public showCapture(): void {
    const win = this.createCaptureWindow()
    const cursor = screen.getCursorScreenPoint()
    const display = screen.getDisplayNearestPoint(cursor)
    const { x, y, width, height } = display.workArea
    const [winW] = win.getSize()
    const posX = Math.round(x + (width - winW) / 2)
    const posY = Math.round(y + Math.min(110, height * 0.14))

    win.setPosition(posX, posY, false)
    win.setAlwaysOnTop(true, this.capturePinned ? 'screen-saver' : 'floating')
    win.show()
    win.focus()

    if (win.webContents.isLoading()) {
      win.webContents.once('did-finish-load', () => {
        if (!win.isDestroyed()) {
          win.webContents.send(IPC.EVENT_CAPTURE_OPENED)
        }
      })
    } else {
      win.webContents.send(IPC.EVENT_CAPTURE_OPENED)
    }
  }

  public hideCapture(): void {
    if (this.captureWin && !this.captureWin.isDestroyed()) {
      this.captureWin.hide()
    }
  }

  public toggleCapture(): void {
    if (this.captureWin && !this.captureWin.isDestroyed() && this.captureWin.isVisible()) {
      this.captureWin.hide()
      return
    }
    this.showCapture()
  }

  public setCapturePinned(pinned: boolean): boolean {
    this.capturePinned = Boolean(pinned)
    if (this.captureWin && !this.captureWin.isDestroyed()) {
      this.captureWin.setAlwaysOnTop(true, this.capturePinned ? 'screen-saver' : 'floating')
    }
    return this.capturePinned
  }

  public openVault(focusNoteId?: string): void {
    const win = this.createVaultWindow()
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
    if (focusNoteId) {
      if (win.webContents.isLoading()) {
        win.webContents.once('did-finish-load', () => {
          if (!win.isDestroyed()) {
            win.webContents.send(IPC.EVENT_FOCUS_NOTE, focusNoteId)
          }
        })
      } else {
        win.webContents.send(IPC.EVENT_FOCUS_NOTE, focusNoteId)
      }
    }
  }

  public broadcastNotesChanged(): void {
    this.sendToWindows(IPC.EVENT_NOTES_CHANGED)
  }

  public broadcastSettingsChanged(settings: SettingsStatus): void {
    this.sendToWindows(IPC.EVENT_SETTINGS_CHANGED, settings)
  }

  public markQuitting(): void {
    this.quitting = true
  }
}
