import { join } from 'node:path'
import { app, protocol, type Tray } from 'electron'
import { NotesRepository } from './db/notesRepo'
import { SqliteStore } from './db/sqlite'
import { HotkeyManager } from './hotkey'
import { registerIpcHandlers } from './ipcHandlers'
import { AttachmentStore } from './storage/attachments'
import { MEDIA_SCHEME, registerMediaProtocol } from './storage/protocol'
import { createAppTray } from './tray'
import { WindowManager } from './windows'

protocol.registerSchemesAsPrivileged([
  {
    scheme: MEDIA_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true }
  }
])

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
}

let sqliteStore: SqliteStore | null = null
let repo: NotesRepository | null = null
let tray: Tray | null = null
let windows: WindowManager | null = null
let hotkeys: HotkeyManager | null = null

function resolveIconPath(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'icon.png')
    : join(__dirname, '../../resources/icon.png')
}

if (gotLock) {
  app.on('second-instance', () => {
    windows?.openVault()
  })

  void app
    .whenReady()
    .then(async () => {
      const userDataDir = app.getPath('userData')
      const dbFilePath = join(userDataDir, 'vault.db')
      sqliteStore = await SqliteStore.open(dbFilePath)
      repo = new NotesRepository(sqliteStore)
      const attachments = new AttachmentStore(join(userDataDir, 'attachments'))

      registerMediaProtocol(attachments)

      const iconPath = resolveIconPath()

      windows = new WindowManager(
        join(__dirname, '../preload/index.js'),
        join(__dirname, '../renderer'),
        iconPath
      )

      hotkeys = new HotkeyManager(() => windows?.toggleCapture())
      const settings = repo.getSettings()
      const registered = hotkeys.register(settings.hotkey)

      if (app.isPackaged) {
        app.setLoginItemSettings({ openAtLogin: settings.autoStart })
      }

      tray = createAppTray(iconPath, windows, registered, settings.hotkey)

      registerIpcHandlers({
        getRepo: () => {
          if (!repo) throw new Error('Repository not initialized')
          return repo
        },
        reloadStore: async () => {
          // Close the raw WASM handle without flushing old bytes over the newly imported vault.db.
          try {
            sqliteStore?.db.close()
          } catch {
            // Ignore if already closed
          }
          sqliteStore = await SqliteStore.open(dbFilePath)
          repo = new NotesRepository(sqliteStore)
          return repo
        },
        dbFilePath,
        userDataDir,
        attachments,
        windows,
        hotkeys,
        getTray: () => tray
      })

      windows.createCaptureWindow()
      windows.openVault()
    })
    .catch((err) => {
      console.error('Failed to initialize KlipStash main process:', err)
      app.quit()
    })

  app.on('before-quit', () => {
    windows?.markQuitting()
    hotkeys?.unregisterAll()
    sqliteStore?.close()
  })

  app.on('window-all-closed', () => {
    // Keep resident in Windows System Tray
  })
}
