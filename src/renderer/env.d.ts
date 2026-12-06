/// <reference types="vite/client" />
import type { KlipApi } from '../shared/ipc'

declare global {
  interface Window {
    klipApi: KlipApi
  }
}

export {}
