import { globalShortcut } from 'electron'

/** Manages global shortcut registration and tracks registration conflict status. */
export class HotkeyManager {
  private currentAccelerator = ''
  private registered = false

  constructor(private readonly onTrigger: () => void) {}

  /** Unregisters any prior shortcut and attempts to register the new accelerator. */
  public register(accelerator: string): boolean {
    const trimmed = accelerator.trim()
    if (!trimmed) {
      this.registered = false
      return false
    }

    if (this.currentAccelerator) {
      try {
        globalShortcut.unregister(this.currentAccelerator)
      } catch {
        // Ignore unregister failure for previously invalid accelerator
      }
    }

    this.currentAccelerator = trimmed
    try {
      this.registered = globalShortcut.register(trimmed, this.onTrigger)
    } catch {
      this.registered = false
    }
    return this.registered
  }

  public isRegistered(): boolean {
    return this.registered
  }

  public getCurrent(): string {
    return this.currentAccelerator
  }

  public unregisterAll(): void {
    globalShortcut.unregisterAll()
    this.registered = false
  }
}
