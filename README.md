# KlipStash

[![Desktop App CI](https://github.com/ALIFKA-HUB/klipstash/actions/workflows/ci.yml/badge.svg)](https://github.com/ALIFKA-HUB/klipstash/actions/workflows/ci.yml)

**Catch fast. Find anytime.**

A local-first Windows quick-capture note and visual research vault built with Electron, React, TypeScript, Tailwind CSS, and offline SQLite WASM. Press `Ctrl+Shift+Space` anywhere on Windows to capture GitHub repositories, Threads posts, YouTube talks, notes, and screenshots without breaking flow, then triage everything in a calm Studio Reading Masonry Vault.

[**Download KlipStash for Windows (Portable `.exe`)**](https://github.com/ALIFKA-HUB/klipstash/releases/latest) | [UI System & Component Guide](./docs/UI.md)

Live Website & Interactive Playground: https://alifka-hub.github.io/klipstash-landing/

---

## Visual Showcase

### Studio Reading Vault (Obsidian Dark)

Adaptive 3-column Masonry Grid, collapsible `210px` Left Rail (`Inbox`, `All Notes`, `Done`, `Pinned`, auto-detected `Sources`, `#tags`), and `Ctrl+K` Top Command Bar.

![KlipStash Vault Window Dark](./docs/screenshots/app-vault-dark.png)

### Spotlight Quick Capture & Live Duplicate Link Guard

Frameless frosted-glass popup triggered via global hotkey (`Ctrl+Shift+Space`) with instant URL/tag parsing, clipboard screenshot paste (`Ctrl+V`), drag-and-drop attachments, and a live Amber Duplicate Link Guard with one-click `Open Existing`.

![KlipStash Spotlight Quick Capture Dark](./docs/screenshots/app-capture-dark.png)

### Slide-Over Detail Drawer (480px)

Click any note to inspect full Markdown, edit inline (`Ctrl+Enter`), zoom attachments in the Lightbox, or jump to local files (`Show in Explorer`) while the Masonry Grid adapts smoothly beside the drawer.

![KlipStash Slide-Over Detail Drawer Dark](./docs/screenshots/app-vault-drawer-dark.png)

See [docs/UI.md](./docs/UI.md) for Paper Light mode, Settings modal, exact CSS color tokens, Smart Clamp rules, and the complete keyboard shortcut matrix.

---

## Key Features

- **Instant Global Quick Capture (`Ctrl+Shift+Space`):** Frameless Spotlight popup positioned on the active monitor. Drafts and staged attachments persist automatically to SQLite even if you press `Esc`.
- **Platform-Aware Smart Link Cards:**
  - **GitHub REST API:** Displays `owner/repo`, description, formatted star count, and primary language dot.
  - **Threads & X Fallback:** Gracefully extracts `@handle` and post structure even behind login walls.
  - **YouTube oEmbed & Generic Open Graph:** Enriches video thumbnails (`i.ytimg.com`), channel names, and web previews with safe fallbacks.
- **Live Duplicate Link Guard:** Detects previously saved normalized URLs while you type in Quick Capture and lets you jump straight into the existing note in the Vault Drawer.
- **Calm Triage & Smart Clamp:** Every new capture lands in `Inbox` (`Inbox` / `All Notes` / `Done` / `Pinned`). Cards stay scannable with max 1 hero image, 6 Markdown lines, 2 Smart Link Cards, and 2 file chips, backed by a 5-second Undo Delete toast.
- **100% Local-First Storage & Portable `.zip` Backup:** Stored locally in `vault.db` (`sql.js` SQLite WASM) plus local attachment storage. Export and restore full `.zip` snapshots (`vault.db`, `attachments/`, `manifest.json`) from Settings.
- **Studio Reading Eye-Comfort Themes & Offline Fonts:** Switch between Obsidian Charcoal Dark, Paper Sand Light, and System themes with bundled `Plus Jakarta Sans Variable` and `JetBrains Mono Variable` fonts.

---

## Security Architecture

KlipStash treats external links, user backups, and renderer windows as untrusted boundaries:

- **Hardened Electron Windows:** Both Quick Capture and Vault windows run with `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, strict CSP (`default-src 'self'`), and locked-down `will-navigate`, `will-attach-webview`, and `setWindowOpenHandler`.
- **Flat UUID Local Media Protocol (`klip-media://`):** Serves attachments strictly by validated UUID filename inside the app's local attachment directory with `X-Content-Type-Options: nosniff` and rejects traversal, ports, queries, or credentials.
- **SSRF-Hardened Link Fetcher:** Performs DNS resolution checks blocking loopback, private IPv4/IPv6, link-local, CGNAT, and multicast ranges across up to 3 redirect hops with a `5s` timeout and `512 KB` body cap.
- **Zip-Slip & Integrity-Checked Backups:** Rejects traversal paths, unknown archive entries, and oversize archives (`5,000` entry / `250 MB` limit), verifies the SQLite magic header and runs `PRAGMA integrity_check` before atomic swap with automatic rollback on failure.
- **Safe Markdown Rendering:** Renders Markdown with `react-markdown` without `rehype-raw` (zero raw HTML execution) and restricts external link opening strictly to `http:` and `https:` URLs.

---

## Download & Installation (Windows)

1. Download the latest `KlipStash-Portable-<version>.exe` from [GitHub Releases](https://github.com/ALIFKA-HUB/klipstash/releases/latest).
2. Run the portable executable on Windows 10 or Windows 11 (`x64`) with no installer required.
3. Press `Ctrl+Shift+Space` (customizable in Settings) to open Spotlight Quick Capture, or click the KlipStash system tray icon to open the Vault.

---

## Local Development & Packaging

### Prerequisites

- Node.js `22+`
- Windows 10/11 (`x64`) for native Electron packaging and tray/hotkey testing

### Commands

```powershell
# Install dependencies
npm install

# Start Electron + Vite development mode
npm run dev

# Run Vitest unit tests
npm test

# Run strict TypeScript typecheck (Node + Renderer)
npm run typecheck

# Run ESLint security and code style checks
npm run lint

# Build production Electron bundles (main, preload, renderer)
npm run build

# Package Windows x64 Portable .exe into dist/
npm run package:win
```

### Automated CI Verification

Every push and pull request targeting `main` runs the Windows GitHub Actions workflow ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)) on `windows-latest` with Node `22`:

1. `npm ci` clean lockfile install
2. `npm test` Vitest unit test suite (parsers, SQLite notes repo, attachments, SSRF link fetcher, zip-slip backup/restore)
3. `npm run typecheck` strict TypeScript validation (`tsconfig.node.json` and `tsconfig.web.json`)
4. `npm run lint` ESLint + `eslint-plugin-security` static checks
5. `npm run build` Electron main, preload, and renderer production bundles
6. `npm audit --omit=dev --audit-level=high` production dependency vulnerability gate
7. Brand icon presence check (`resources/icon.png` and `resources/icon.ico`)

### Tech Stack

- **Desktop Runtime:** Electron 45 + `electron-vite` 6 + `electron-builder` 26
- **Frontend:** React 19 + TypeScript 5.9 + Tailwind CSS 4 + `lucide-react` + `react-markdown`
- **Local Storage:** `sql.js` (SQLite WASM) + `fflate` (`.zip` backup/restore)
- **Testing & Quality:** Vitest 5 + TypeScript strict mode + ESLint 9 + `eslint-plugin-security`
