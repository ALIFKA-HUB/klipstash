import { app, Menu, nativeImage, Tray } from 'electron'
import type { WindowManager } from './windows'

/** Formats the Windows tray tooltip with the active shortcut or conflict notice. */
export function formatTrayTooltip(hotkeyRegistered: boolean, hotkeyLabel: string): string {
  const suffix = hotkeyRegistered
    ? `(${hotkeyLabel.replaceAll('CommandOrControl', 'Ctrl')})`
    : '(Shortcut conflict — update in Settings)'
  return `KlipStash ${suffix}`
}

/** Creates the resident system tray icon and context menu. */
export function createAppTray(
  iconPath: string,
  windows: WindowManager,
  hotkeyRegistered: boolean,
  hotkeyLabel: string
): Tray {
  const icon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
  const tray = new Tray(icon)

  tray.setToolTip(formatTrayTooltip(hotkeyRegistered, hotkeyLabel))

  const menu = Menu.buildFromTemplate([
    { label: 'Quick Capture', click: () => windows.showCapture() },
    { label: 'Open Vault', click: () => windows.openVault() },
    { type: 'separator' },
    {
      label: 'Quit KlipStash',
      click: () => {
        windows.markQuitting()
        app.quit()
      }
    }
  ])

  tray.setContextMenu(menu)
  tray.on('click', () => windows.openVault())
  return tray
}
