# KlipStash Phase 1 (Desktop App) Implementation Plan

> **Execution Guide:** Execute task-by-task in sequence inside `C:\Users\ASUS\Documents\ALIFKA\PROJECT\DesktopApp\KlipStash`. Follow `test-driven-development` for all pure & main-process modules, `frontend-design` + `react-best-practices` for renderer UI, `full-output-enforcement` for complete code, `sast-analyzers` for security gates, and `verification-before-completion` before declaring completion. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build KlipStash v1 — a 100% local-first Windows desktop quick-capture note app and visual research vault triggered by `Ctrl+Shift+Space`, featuring Platform Smart Cards (GitHub API, Threads/X social fallback, YouTube, OG Web), live duplicate-link detection, Inbox/Done triage, 1-click Copy, hybrid frosted-glass popup + solid matte Vault with collapsible Left Rail and Slide-Over Right Drawer, `.zip` backup/restore, Windows System Tray + Auto-Start, and Portable `.exe` packaging.

**Architecture:** Electron 35 + `electron-vite` + React 19 + TypeScript + Tailwind CSS v4 with two dedicated renderer entries (`capture.html` for the Spotlight Quick Capture popup and `index.html` for the Vault). Main process owns SQLite WASM (`sql.js` via `wasmBinary` + atomic `vault.db.tmp` rename), local attachment storage (`userData/attachments/` served strictly via `klip-media://`), pure-JS `fflate` `.zip` backup/restore with Zip-Slip protection, non-blocking Smart Link Metadata fetcher (GitHub REST API + oEmbed + OG HTML with SSRF guard), Windows System Tray, and global shortcut management.

**Tech Stack:** Electron 35, `electron-vite`, React 19, TypeScript 5, Tailwind CSS 4 (`@tailwindcss/vite`), `@fontsource-variable/plus-jakarta-sans`, `@fontsource-variable/jetbrains-mono`, `react-markdown`, `lucide-react`, `sql.js`, `fflate`, `vitest`, `eslint`, `eslint-plugin-security`, `electron-builder`.

## Global Constraints

- **Workspace Path:** `C:\Users\ASUS\Documents\ALIFKA\PROJECT\DesktopApp\KlipStash` (Repo: `https://github.com/ALIFKA-HUB/klipstash`)
- **Zero Native C++ Compilation:** Windows host has Node v26.3 without MSVC Build Tools; use `sql.js` WASM (`readFileSync(require.resolve('sql.js/dist/sql-wasm.wasm'))`) and `fflate` — zero `node-gyp` native addons.
- **Language:** Concise English across all UI labels, toasts, empty states, and Settings (`Inbox`, `All`, `Done`, `Pinned`, `Save`, `Settings`, `Quick Capture`).
- **Locked Visual Identity (`docs/brand/klipstash-brandkit-board.jpg` & `docs/brand/klipstash-logo-mark.jpg`):**
  - Surface: Hybrid — **Subtle Frosted Glass** (translucent surface + backdrop blur + hairline `1px` border) on Spotlight Quick Capture popup + **Solid Matte** on Vault.
  - Palette (*Studio Reading*):
    - Dark: Canvas `#141416`, Card `#1C1C20`, Elevated `#242429`, Border `#2E2E35`, Primary Text `#E8E6E1`, Secondary `#9F9DA6`, Accent `#E09132`.
    - Light: Canvas `#F4F2EC`, Card `#FBFBF9`, Subtle `#EAE7DF`, Border `#DFDCD2`, Primary Text `#232220`, Secondary `#65635D`, Accent `#B86B11`.
  - Fonts (bundled offline): `Plus Jakarta Sans Variable` + `JetBrains Mono Variable`.
  - Logo Mark: Clipped Card / Subtle K (Warm Charcoal `#141416` squircle, `#2E2E35` border, `#E8E6E1` vertical card monolith on left, symmetrical 45° `#E09132` clip wedge on right).
- **Security Hardening:**
  - `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP on both HTML entries.
  - `klip-media://` serves ONLY flat `<uuid>.<ext>` files inside `userData/attachments/` (no traversal).
  - `openExternalUrl()` allows strictly `http:` and `https:`.
  - Markdown rendered strictly via `react-markdown` with no raw HTML plugin.
  - Link fetcher blocks private/loopback/link-local IPs after DNS lookup (SSRF guard), enforces 5s timeout and 512 KB stream cap.
  - Backup `.zip` importer blocks Zip-Slip (`..`, backslashes, absolute paths, non-UUID attachment filenames) and validates the 16-byte SQLite header before overwriting local data.
  - Drag-and-drop file paths extracted strictly via Electron `webUtils.getPathForFile(file)` in preload; max 25 MB/file (`26_214_400` bytes), max 10 attachments/note.

---

## File Structure

| Path | Responsibility |
|---|---|
| `package.json`, `tsconfig*.json`, `electron.vite.config.ts`, `vitest.config.ts`, `eslint.config.mjs`, `electron-builder.yml`, `.gitignore` | Project tooling, dual-entry Vite build, strict TS, Vitest, security ESLint, and Windows Portable `.exe` packaging |
| `src/shared/types.ts` | Shared domain types (`NoteRecord`, `NoteStatus`, `NoteLink`, `LinkSmartMeta`, `DuplicateLinkMatch`, `NoteAttachment`, `DraftState`, `NoteSearchFilter`, `VaultFacets`, `AppSettings`, `SettingsStatus`) |
| `src/shared/ipc.ts` | Typed IPC channel constants and `KlipApi` preload contract |
| `src/shared/parsers.ts` | URL extraction, canonical URL normalization (duplicate matching), `LinkSource` classification, GitHub `owner/repo` + Threads/X `@handle` + YouTube `videoId` parser, inline `#tag` extraction |
| `src/main/db/sqlite.ts` | `sql.js` WASM loader, schema creation, atomic flush (`vault.db.tmp` -> `vault.db`) |
| `src/main/db/notesRepo.ts` | Note CRUD, Inbox/Done status updates, Pin toggle, normalized duplicate lookup, multi-field search/filter, facets + status counts, draft & settings persistence |
| `src/main/storage/attachments.ts` | Clipboard image buffer save, local file copy with 25 MB limit, flat UUID filename validation, safe delete |
| `src/main/storage/protocol.ts` | Secure `klip-media://` protocol handler |
| `src/main/storage/backup.ts` | Pure-JS `fflate` `.zip` export & validated Zip-Slip-safe import |
| `src/main/metadata/linkFetcher.ts` | Non-blocking Smart Link Fetcher (GitHub REST API, YouTube oEmbed, Threads/X safe fallback, OG HTML parser, DNS SSRF guard, 5s timeout, 512 KB cap) |
| `scripts/generate-icon.mjs` & `resources/icon.png` | Generates crisp 256×256 Clipped Card / Subtle K PNG matching `docs/brand/klipstash-logo-mark.jpg` |
| `src/main/hotkey.ts`, `windows.ts`, `tray.ts`, `ipcHandlers.ts`, `index.ts` | Global hotkey manager, multi-monitor Spotlight popup & Vault windows, System Tray, validated IPC routes, backup reload orchestration, single-instance lock |
| `src/preload/index.ts` & `src/renderer/env.d.ts` | Typed `contextBridge` exposing `window.klipApi` including `webUtils.getPathForFile` |
| `src/renderer/styles/tokens.css`, `global.css` | Offline `@fontsource` imports, Studio Reading Dark/Light CSS tokens, adaptive Masonry & frosted-glass classes |
| `src/renderer/shared/BrandMark.tsx`, `useTheme.ts`, `MarkdownContent.tsx`, `SourceBadge.tsx`, `SmartLinkCard.tsx` | Shared vector logo mark, theme hook, safe Markdown renderer, source badges, and dedicated GitHub/Social/YouTube/Web Smart Cards |
| `src/renderer/capture.html` & `src/renderer/capture/*` | Spotlight Quick Capture popup (frosted glass, live duplicate banner with `Open Existing`, paste screenshot, drag-drop files, auto-draft, Pin, Clear, `Ctrl+Enter`) |
| `src/renderer/index.html` & `src/renderer/vault/*` | Vault window (Top Search Bar `Ctrl+K`, collapsible `210px` Left Rail, adaptive `3 -> 2` Masonry Grid with Smart Clamp cards + 1-click Copy, Slide-Over `480px` Right Drawer + Lightbox, 5s Undo Delete toast, Settings Modal with `.zip` Backup/Import) |
| `tests/*.test.ts` | Vitest TDD suites (`parsers`, `notesRepo`, `attachments`, `linkFetcher`, `backup`) |

---

## Task 1: Project Scaffold, Tooling & Shared Domain Contracts

**Files:**
- Create: `.gitignore`
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `tsconfig.node.json`
- Create: `tsconfig.web.json`
- Create: `electron.vite.config.ts`
- Create: `vitest.config.ts`
- Create: `eslint.config.mjs`
- Create: `electron-builder.yml`
- Create: `src/shared/types.ts`
- Create: `src/shared/ipc.ts`

**Interfaces:**
- Consumes: none
- Produces:
  - `src/shared/types.ts`: `LinkSource`, `LinkFetchStatus`, `NoteStatus`, `LinkSmartMeta`, `NoteLink`, `DuplicateLinkMatch`, `NoteAttachment`, `NoteRecord`, `DraftState`, `NoteSearchFilter`, `VaultFacets`, `AppSettings`, `SettingsStatus`, `StageFilesResult`, `BackupExportResult`, `BackupImportResult`
  - `src/shared/ipc.ts`: `IPC`, `KlipApi`

- [ ] **Step 1: Create `.gitignore` and `package.json`**

Create `.gitignore`:
```gitignore
node_modules/
out/
dist/
coverage/
*.log
.DS_Store
Thumbs.db
```

Create `package.json`:
```json
{
  "name": "klipstash",
  "version": "1.0.0",
  "description": "Local-first Windows quick-capture note and visual research vault",
  "main": "./out/main/index.js",
  "author": "Alifka",
  "private": true,
  "scripts": {
    "dev": "electron-vite dev",
    "build": "electron-vite build",
    "preview": "electron-vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit -p tsconfig.node.json && tsc --noEmit -p tsconfig.web.json",
    "lint": "eslint src tests",
    "package:win": "npm run build && electron-builder --win portable --x64"
  },
  "dependencies": {
    "@fontsource-variable/jetbrains-mono": "^5.2.5",
    "@fontsource-variable/plus-jakarta-sans": "^5.2.5",
    "fflate": "^0.8.2",
    "lucide-react": "^0.511.0",
    "react-markdown": "^10.1.0",
    "sql.js": "^1.13.0"
  },
  "devDependencies": {
    "@eslint/js": "^9.26.0",
    "@tailwindcss/vite": "^4.1.7",
    "@types/node": "^22.15.0",
    "@types/react": "^19.1.4",
    "@types/react-dom": "^19.1.4",
    "@types/sql.js": "^1.4.9",
    "@vitejs/plugin-react": "^4.4.1",
    "electron": "^35.2.2",
    "electron-builder": "^26.0.12",
    "electron-vite": "^3.1.0",
    "eslint": "^9.26.0",
    "eslint-plugin-security": "^3.0.1",
    "globals": "^16.1.0",
    "react": "^19.1.0",
    "react-dom": "^19.1.0",
    "tailwindcss": "^4.1.7",
    "typescript": "^5.8.3",
    "typescript-eslint": "^8.32.1",
    "vite": "^6.3.5",
    "vitest": "^3.1.4"
  }
}
```

- [ ] **Step 2: Create TypeScript, Vite, Vitest, ESLint, and Electron Builder config files**

Create `tsconfig.json`:
```json
{
  "files": [],
  "references": [
    { "path": "./tsconfig.node.json" },
    { "path": "./tsconfig.web.json" }
  ]
}
```

Create `tsconfig.node.json`:
```json
{
  "compilerOptions": {
    "composite": true,
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "types": ["node"]
  },
  "include": [
    "electron.vite.config.ts",
    "vitest.config.ts",
    "src/main/**/*",
    "src/preload/**/*",
    "src/shared/**/*",
    "tests/**/*"
  ]
}
```

Create `tsconfig.web.json`:
```json
{
  "compilerOptions": {
    "composite": true,
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true
  },
  "include": [
    "src/renderer/**/*",
    "src/shared/**/*"
  ]
}
```

Create `electron.vite.config.ts`:
```ts
import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()]
  },
  preload: {
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
          capture: resolve(__dirname, 'src/renderer/capture.html')
        }
      }
    },
    plugins: [react(), tailwindcss()]
  }
})
```

Create `vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts']
  }
})
```

Create `eslint.config.mjs`:
```js
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import security from 'eslint-plugin-security'
import globals from 'globals'

export default tseslint.config(
  { ignores: ['out/**', 'dist/**', 'node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  security.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.ts'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node
      }
    },
    rules: {
      'security/detect-object-injection': 'off',
      'security/detect-non-literal-fs-filename': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }]
    }
  }
)
```

Create `electron-builder.yml`:
```yaml
appId: com.alifka.klipstash
productName: KlipStash
directories:
  buildResources: resources
  output: dist
files:
  - '!**/.vscode/*'
  - '!src/*'
  - '!tests/*'
  - '!docs/*'
  - '!scripts/*'
  - '!{tsconfig*.json,vitest.config.ts,electron.vite.config.ts,eslint.config.mjs}'
asarUnpack:
  - 'resources/**'
win:
  target:
    - target: portable
      arch:
        - x64
  icon: resources/icon.png
portable:
  artifactName: KlipStash-Portable-${version}.exe
```

- [ ] **Step 3: Create `src/shared/types.ts` and `src/shared/ipc.ts`**

Create `src/shared/types.ts`:
```ts
export type LinkSource =
  | 'GitHub'
  | 'Threads'
  | 'X'
  | 'YouTube'
  | 'Reddit'
  | 'Hacker News'
  | 'Web'

export type LinkFetchStatus = 'pending' | 'ok' | 'failed'
export type AttachmentKind = 'image' | 'file'
export type NoteStatus = 'inbox' | 'done'
export type ThemeMode = 'system' | 'dark' | 'light'

export type LinkSmartMeta =
  | {
      kind: 'github'
      ownerRepo: string
      stars: number | null
      language: string | null
    }
  | {
      kind: 'social'
      handle: string | null
    }
  | {
      kind: 'youtube'
      videoId: string
      channel: string | null
    }
  | {
      kind: 'web'
    }

export interface NoteLink {
  id: string
  url: string
  normalizedUrl: string
  domain: string
  source: LinkSource
  title: string | null
  description: string | null
  imageUrl: string | null
  meta: LinkSmartMeta
  fetchStatus: LinkFetchStatus
}

export interface DuplicateLinkMatch {
  url: string
  normalizedUrl: string
  noteId: string
  createdAt: number
  snippet: string
}

export interface NoteAttachment {
  id: string
  kind: AttachmentKind
  originalName: string
  storedPath: string
  mimeType: string
  sizeBytes: number
  width: number | null
  height: number | null
}

export interface NoteRecord {
  id: string
  body: string
  status: NoteStatus
  pinned: boolean
  tags: string[]
  links: NoteLink[]
  attachments: NoteAttachment[]
  createdAt: number
  updatedAt: number
}

export interface DraftState {
  body: string
  extraTags: string[]
  attachments: NoteAttachment[]
  updatedAt: number
}

export interface NoteSearchFilter {
  query?: string
  view?: 'inbox' | 'all' | 'done' | 'pinned'
  kind?: 'all' | 'link' | 'image' | 'file'
  source?: LinkSource | null
  tag?: string | null
}

export interface VaultFacets {
  counts: {
    inbox: number
    all: number
    done: number
    pinned: number
  }
  sources: { source: LinkSource; count: number }[]
  tags: { tag: string; count: number }[]
}

export interface AppSettings {
  hotkey: string
  theme: ThemeMode
  autoStart: boolean
}

export interface SettingsStatus extends AppSettings {
  hotkeyRegistered: boolean
  error?: string
}

export interface StageFilesResult {
  added: NoteAttachment[]
  rejected: { name: string; reason: string }[]
}

export interface BackupExportResult {
  canceled: boolean
  filePath?: string
  error?: string
}

export interface BackupImportResult {
  canceled: boolean
  importedNotes?: number
  error?: string
}

export interface CreateNoteInput {
  body: string
  extraTags?: string[]
  stagedAttachmentIds: string[]
}

export interface UpdateNoteInput {
  body: string
  extraTags?: string[]
}

export interface SaveDraftInput {
  body: string
  extraTags: string[]
  attachments: NoteAttachment[]
}

export const DEFAULT_HOTKEY = 'CommandOrControl+Shift+Space'
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024
export const MAX_ATTACHMENTS_PER_NOTE = 10
```

Create `src/shared/ipc.ts`:
```ts
import type {
  AppSettings,
  BackupExportResult,
  BackupImportResult,
  CreateNoteInput,
  DraftState,
  DuplicateLinkMatch,
  NoteAttachment,
  NoteRecord,
  NoteSearchFilter,
  NoteStatus,
  SaveDraftInput,
  SettingsStatus,
  StageFilesResult,
  UpdateNoteInput,
  VaultFacets
} from './types'

export const IPC = {
  NOTES_CREATE: 'notes:create',
  NOTES_UPDATE: 'notes:update',
  NOTES_SET_STATUS: 'notes:set-status',
  NOTES_TOGGLE_PIN: 'notes:toggle-pin',
  NOTES_DELETE: 'notes:delete',
  NOTES_LIST: 'notes:list',
  NOTES_FACETS: 'notes:facets',
  NOTES_FIND_DUPLICATES: 'notes:find-duplicates',
  DRAFT_GET: 'draft:get',
  DRAFT_SAVE: 'draft:save',
  DRAFT_CLEAR: 'draft:clear',
  ATTACHMENTS_STAGE_CLIPBOARD: 'attachments:stage-clipboard',
  ATTACHMENTS_STAGE_PATHS: 'attachments:stage-paths',
  ATTACHMENTS_PICK_FILES: 'attachments:pick-files',
  ATTACHMENTS_REMOVE_STAGED: 'attachments:remove-staged',
  WINDOW_SET_CAPTURE_PINNED: 'window:set-capture-pinned',
  WINDOW_SHOW_CAPTURE: 'window:show-capture',
  WINDOW_HIDE_CAPTURE: 'window:hide-capture',
  WINDOW_OPEN_VAULT: 'window:open-vault',
  OS_OPEN_EXTERNAL: 'os:open-external',
  OS_REVEAL_ATTACHMENT: 'os:reveal-attachment',
  OS_COPY_TEXT: 'os:copy-text',
  OS_OPEN_DATA_FOLDER: 'os:open-data-folder',
  BACKUP_EXPORT_ZIP: 'backup:export-zip',
  BACKUP_IMPORT_ZIP: 'backup:import-zip',
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  EVENT_NOTES_CHANGED: 'event:notes-changed',
  EVENT_CAPTURE_OPENED: 'event:capture-opened',
  EVENT_FOCUS_NOTE: 'event:focus-note'
} as const

export interface KlipApi {
  createNote(input: CreateNoteInput): Promise<NoteRecord>
  updateNote(id: string, input: UpdateNoteInput): Promise<NoteRecord>
  setNoteStatus(id: string, status: NoteStatus): Promise<NoteRecord>
  togglePin(id: string): Promise<NoteRecord>
  deleteNote(id: string): Promise<void>
  listNotes(filter?: NoteSearchFilter): Promise<NoteRecord[]>
  listFacets(): Promise<VaultFacets>
  findDuplicateLinks(urls: string[]): Promise<DuplicateLinkMatch[]>
  getDraft(): Promise<DraftState>
  saveDraft(input: SaveDraftInput): Promise<void>
  clearDraft(): Promise<void>
  stageClipboardImage(): Promise<NoteAttachment | null>
  stageDroppedFiles(files: File[]): Promise<StageFilesResult>
  pickFiles(): Promise<StageFilesResult>
  removeStagedAttachment(id: string): Promise<void>
  setCapturePinned(pinned: boolean): Promise<boolean>
  showCapture(): Promise<void>
  hideCapture(): Promise<void>
  openVault(focusNoteId?: string): Promise<void>
  openExternalUrl(url: string): Promise<void>
  revealAttachment(storedPath: string): Promise<void>
  copyText(text: string): Promise<void>
  openDataFolder(): Promise<void>
  exportBackupZip(): Promise<BackupExportResult>
  importBackupZip(): Promise<BackupImportResult>
  getSettings(): Promise<SettingsStatus>
  updateSettings(patch: Partial<AppSettings>): Promise<SettingsStatus>
  onNotesChanged(cb: () => void): () => void
  onCaptureOpened(cb: () => void): () => void
  onFocusNote(cb: (noteId: string) => void): () => void
}
```

- [ ] **Step 4: Install packages and check TypeScript**

Run inside `C:\Users\ASUS\Documents\ALIFKA\PROJECT\DesktopApp\KlipStash`:
```powershell
npm install
npx tsc --noEmit -p tsconfig.node.json
```
Expected: `npm install` finishes cleanly with zero native C++ build errors; `tsc` exits with code `0`.

- [ ] **Step 5: Commit scaffold**

```powershell
git add .gitignore package.json package-lock.json tsconfig.json tsconfig.node.json tsconfig.web.json electron.vite.config.ts vitest.config.ts eslint.config.mjs electron-builder.yml src/shared/types.ts src/shared/ipc.ts docs/
git commit -m "chore: scaffold KlipStash Electron workspace, brand docs, and shared IPC contracts"
```

---

## Task 2: Pure URL Extractor, Platform Smart Parser & Inline `#tag` Parser (TDD)

**Files:**
- Create: `src/shared/parsers.ts`
- Test: `tests/parsers.test.ts`

**Interfaces:**
- Consumes: `LinkSource`, `LinkSmartMeta` from `src/shared/types.ts`
- Produces:
  - `ExtractedUrl`: `{ url: string; normalizedUrl: string; domain: string; source: LinkSource; initialMeta: LinkSmartMeta }`
  - `classifySource(hostname: string): LinkSource`
  - `normalizeUrlForDedup(rawUrl: string): string`
  - `inferInitialSmartMeta(parsed: URL, source: LinkSource): LinkSmartMeta`
  - `extractUrls(text: string): ExtractedUrl[]`
  - `normalizeTag(raw: string): string | null`
  - `extractInlineTags(text: string): string[]`
  - `mergeTags(body: string, extraTags?: string[]): string[]`

- [ ] **Step 1: Write failing tests in `tests/parsers.test.ts`**

```ts
import { describe, expect, it } from 'vitest'
import {
  classifySource,
  extractInlineTags,
  extractUrls,
  mergeTags,
  normalizeTag,
  normalizeUrlForDedup
} from '../src/shared/parsers'

describe('classifySource & normalizeUrlForDedup', () => {
  it('classifies major research platforms cleanly', () => {
    expect(classifySource('github.com')).toBe('GitHub')
    expect(classifySource('www.threads.net')).toBe('Threads')
    expect(classifySource('threads.com')).toBe('Threads')
    expect(classifySource('x.com')).toBe('X')
    expect(classifySource('twitter.com')).toBe('X')
    expect(classifySource('youtu.be')).toBe('YouTube')
    expect(classifySource('old.reddit.com')).toBe('Reddit')
    expect(classifySource('news.ycombinator.com')).toBe('Hacker News')
    expect(classifySource('astro.build')).toBe('Web')
  })

  it('normalizes URLs by stripping tracking params, trailing slash, and www prefix', () => {
    expect(
      normalizeUrlForDedup('https://www.github.com/vercel/ai/?utm_source=threads&ref=share#readme')
    ).toBe('https://github.com/vercel/ai')
    expect(normalizeUrlForDedup('https://github.com/vercel/ai')).toBe(
      'https://github.com/vercel/ai'
    )
  })
})

describe('extractUrls with platform smart metadata inference', () => {
  it('extracts GitHub owner/repo, Threads @handle, and YouTube videoId locally without network', () => {
    const text =
      'Check (https://github.com/vercel/ai/), thread https://www.threads.net/@zuck/post/C8abc123. Video https://youtu.be/dQw4w9WgXcQ?t=10'
    const links = extractUrls(text)
    expect(links).toHaveLength(3)

    expect(links[0]).toMatchObject({
      source: 'GitHub',
      normalizedUrl: 'https://github.com/vercel/ai',
      initialMeta: { kind: 'github', ownerRepo: 'vercel/ai', stars: null, language: null }
    })
    expect(links[1]).toMatchObject({
      source: 'Threads',
      initialMeta: { kind: 'social', handle: '@zuck' }
    })
    expect(links[2]).toMatchObject({
      source: 'YouTube',
      initialMeta: { kind: 'youtube', videoId: 'dQw4w9WgXcQ', channel: null }
    })
  })

  it('deduplicates repeated URLs in the same note and ignores unsafe protocols', () => {
    const text =
      'https://github.com/vercel/ai https://www.github.com/vercel/ai/?utm_medium=social javascript:alert(1)'
    expect(extractUrls(text)).toHaveLength(1)
  })
})

describe('inline hashtags & normalization', () => {
  it('ignores hex colors and URL fragments while normalizing extra tags', () => {
    expect(
      extractInlineTags('Research #AI-Tools #Rust https://example.com/a#intro color #E09132 #141416')
    ).toEqual(['ai-tools', 'rust'])
    expect(normalizeTag(' #Desktop_App ')).toBe('desktop_app')
    expect(mergeTags('Study #electron', ['#Electron', 'windows'])).toEqual(['electron', 'windows'])
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/parsers.test.ts`
Expected: FAIL — `Failed to resolve import "../src/shared/parsers"`.

- [ ] **Step 3: Implement `src/shared/parsers.ts`**

```ts
import type { LinkSmartMeta, LinkSource } from './types'

export interface ExtractedUrl {
  url: string
  normalizedUrl: string
  domain: string
  source: LinkSource
  initialMeta: LinkSmartMeta
}

const URL_REGEX = /https?:\/\/[^\s<>"'`]+/gi
const TRAILING_PUNCTUATION_REGEX = /[),.;:!?\]}]+$/
const INLINE_TAG_REGEX = /(?:^|[\s(])#([a-zA-Z][a-zA-Z0-9_-]{0,31})\b/g
const HEX_COLOR_REGEX = /^([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'igshid',
  'xmt',
  'ref',
  's',
  't'
])

const GITHUB_RESERVED_ROOTS = new Set([
  'trending',
  'explore',
  'topics',
  'settings',
  'notifications',
  'marketplace',
  'orgs',
  'search',
  'sponsors',
  'features',
  'pricing'
])

export function classifySource(hostname: string): LinkSource {
  const host = hostname.toLowerCase().replace(/^www\./, '')
  if (host === 'github.com' || host.endsWith('.github.com')) return 'GitHub'
  if (
    host === 'threads.net' ||
    host.endsWith('.threads.net') ||
    host === 'threads.com' ||
    host.endsWith('.threads.com')
  ) {
    return 'Threads'
  }
  if (host === 'x.com' || host.endsWith('.x.com') || host === 'twitter.com' || host.endsWith('.twitter.com')) {
    return 'X'
  }
  if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be') {
    return 'YouTube'
  }
  if (host === 'reddit.com' || host.endsWith('.reddit.com') || host === 'redd.it') {
    return 'Reddit'
  }
  if (host === 'news.ycombinator.com') return 'Hacker News'
  return 'Web'
}

export function normalizeUrlForDedup(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl)
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '')
    const keptParams: [string, string][] = []
    parsed.searchParams.forEach((value, key) => {
      if (!TRACKING_PARAMS.has(key.toLowerCase())) {
        keptParams.push([key, value])
      }
    })
    keptParams.sort(([a], [b]) => a.localeCompare(b))
    const query = keptParams.length > 0 ? `?${new URLSearchParams(keptParams).toString()}` : ''
    const pathname = parsed.pathname.replace(/\/+$/, '') || ''
    return `${parsed.protocol}//${host}${pathname}${query}`
  } catch {
    return rawUrl.trim()
  }
}

export function inferInitialSmartMeta(parsed: URL, source: LinkSource): LinkSmartMeta {
  const segments = parsed.pathname.split('/').filter(Boolean)

  if (source === 'GitHub') {
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '')
    if (host === 'github.com' && segments.length >= 2 && !GITHUB_RESERVED_ROOTS.has(segments[0].toLowerCase())) {
      const ownerRepo = `${segments[0]}/${segments[1].replace(/\.git$/, '')}`
      return { kind: 'github', ownerRepo, stars: null, language: null }
    }
    return { kind: 'web' }
  }

  if (source === 'Threads') {
    const first = segments[0]
    const handle = first?.startsWith('@') ? first : first ? `@${first}` : null
    return { kind: 'social', handle }
  }

  if (source === 'X') {
    const first = segments[0]
    const reserved = new Set(['home', 'explore', 'search', 'i', 'intent', 'hashtag'])
    const handle = first && !reserved.has(first.toLowerCase()) ? `@${first.replace(/^@/, '')}` : null
    return { kind: 'social', handle }
  }

  if (source === 'YouTube') {
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '')
    let videoId: string | null = null
    if (host === 'youtu.be' && segments[0]) {
      videoId = segments[0]
    } else if (parsed.searchParams.get('v')) {
      videoId = parsed.searchParams.get('v')
    } else if ((segments[0] === 'shorts' || segments[0] === 'embed') && segments[1]) {
      videoId = segments[1]
    }
    if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return { kind: 'youtube', videoId, channel: null }
    }
    return { kind: 'web' }
  }

  return { kind: 'web' }
}

export function extractUrls(text: string): ExtractedUrl[] {
  const matches = text.match(URL_REGEX) ?? []
  const seenNormalized = new Set<string>()
  const results: ExtractedUrl[] = []

  for (const rawMatch of matches) {
    const cleaned = rawMatch.replace(TRAILING_PUNCTUATION_REGEX, '')
    let parsed: URL
    try {
      parsed = new URL(cleaned)
    } catch {
      continue
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue
    const normalizedUrl = normalizeUrlForDedup(cleaned)
    if (seenNormalized.has(normalizedUrl)) continue
    seenNormalized.add(normalizedUrl)

    const domain = parsed.hostname.toLowerCase().replace(/^www\./, '')
    const source = classifySource(parsed.hostname)
    results.push({
      url: cleaned,
      normalizedUrl,
      domain,
      source,
      initialMeta: inferInitialSmartMeta(parsed, source)
    })
  }

  return results
}

export function normalizeTag(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#+/, '').toLowerCase()
  if (!/^[a-z][a-z0-9_-]{0,31}$/.test(cleaned)) return null
  if (HEX_COLOR_REGEX.test(cleaned)) return null
  return cleaned
}

export function extractInlineTags(text: string): string[] {
  const withoutUrls = text.replace(URL_REGEX, ' ')
  const found = new Set<string>()
  let match: RegExpExecArray | null
  INLINE_TAG_REGEX.lastIndex = 0
  while ((match = INLINE_TAG_REGEX.exec(withoutUrls)) !== null) {
    const normalized = normalizeTag(match[1])
    if (normalized) found.add(normalized)
  }
  return Array.from(found)
}

export function mergeTags(body: string, extraTags: string[] = []): string[] {
  const merged = new Set<string>(extractInlineTags(body))
  for (const raw of extraTags) {
    const normalized = normalizeTag(raw)
    if (normalized) merged.add(normalized)
  }
  return Array.from(merged)
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/parsers.test.ts`
Expected: PASS — 5 tests passed.

- [ ] **Step 5: Commit**

```powershell
git add src/shared/parsers.ts tests/parsers.test.ts
git commit -m "feat: add URL extractor, dedup normalizer, platform smart parser, and hashtag parser"
```

---

## Task 3: Local SQLite WASM Engine & Notes Repository (Inbox, Dedup, Search, Drafts) (TDD)

**Files:**
- Create: `src/main/db/sqlite.ts`
- Create: `src/main/db/notesRepo.ts`
- Test: `tests/notesRepo.test.ts`

**Interfaces:**
- Consumes: `src/shared/types.ts`, `extractUrls`, `mergeTags`, `normalizeUrlForDedup` from `src/shared/parsers.ts`
- Produces:
  - `SqliteStore`: `static open(dbFilePath: string): Promise<SqliteStore>`, `db: Database`, `dbFilePath: string`, `flush(): void`, `close(): void`
  - `NotesRepository`:
    - `createNote(input: { body: string; extraTags?: string[]; attachments: NoteAttachment[]; now?: number }): NoteRecord`
    - `updateNote(id: string, input: { body: string; extraTags?: string[]; now?: number }): NoteRecord`
    - `setNoteStatus(id: string, status: NoteStatus, now?: number): NoteRecord`
    - `togglePin(id: string, now?: number): NoteRecord`
    - `deleteNote(id: string): NoteAttachment[]`
    - `getNoteById(id: string): NoteRecord | null`
    - `findDuplicateLinks(urls: string[]): DuplicateLinkMatch[]`
    - `listNotes(filter?: NoteSearchFilter): NoteRecord[]`
    - `listFacets(): VaultFacets`
    - `updateLinkMetadata(linkId: string, patch: { title: string | null; description: string | null; imageUrl: string | null; meta: LinkSmartMeta; fetchStatus: 'ok' | 'failed' }): void`
    - `getDraft(): DraftState`
    - `saveDraft(input: SaveDraftInput): void`
    - `clearDraft(): NoteAttachment[]`
    - `getSettings(): AppSettings`
    - `updateSettings(patch: Partial<AppSettings>): AppSettings`

- [ ] **Step 1: Write failing tests in `tests/notesRepo.test.ts`**

```ts
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SqliteStore } from '../src/main/db/sqlite'
import { NotesRepository } from '../src/main/db/notesRepo'
import { DEFAULT_HOTKEY, type NoteAttachment } from '../src/shared/types'

let tempDir: string
let store: SqliteStore
let repo: NotesRepository

const sampleImg: NoteAttachment = {
  id: 'att-img-1',
  kind: 'image',
  originalName: 'capture.png',
  storedPath: 'att-img-1.png',
  mimeType: 'image/png',
  sizeBytes: 18400,
  width: 1200,
  height: 800
}

const samplePdf: NoteAttachment = {
  id: 'att-pdf-1',
  kind: 'file',
  originalName: 'local-first-paper.pdf',
  storedPath: 'att-pdf-1.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 51200,
  width: null,
  height: null
}

beforeEach(async () => {
  tempDir = mkdtempSync(join(tmpdir(), 'klipstash-repo-'))
  store = await SqliteStore.open(join(tempDir, 'vault.db'))
  repo = new NotesRepository(store)
})

afterEach(() => {
  store.close()
  rmSync(tempDir, { recursive: true, force: true })
})

describe('NotesRepository', () => {
  it('defaults new notes to inbox, persists GitHub smart metadata, and detects duplicate URLs', async () => {
    const note = repo.createNote({
      body: 'Trending repo https://github.com/vercel/ai #ai',
      extraTags: ['research'],
      attachments: [sampleImg],
      now: 1000
    })

    expect(note.status).toBe('inbox')
    expect(note.links[0].meta).toEqual({
      kind: 'github',
      ownerRepo: 'vercel/ai',
      stars: null,
      language: null
    })

    repo.updateLinkMetadata(note.links[0].id, {
      title: 'vercel/ai',
      description: 'TypeScript AI Toolkit',
      imageUrl: null,
      meta: { kind: 'github', ownerRepo: 'vercel/ai', stars: 14200, language: 'TypeScript' },
      fetchStatus: 'ok'
    })

    const dupes = repo.findDuplicateLinks(['https://www.github.com/vercel/ai/?utm_source=threads'])
    expect(dupes).toHaveLength(1)
    expect(dupes[0].noteId).toBe(note.id)

    store.close()
    const reopened = await SqliteStore.open(join(tempDir, 'vault.db'))
    const reloaded = new NotesRepository(reopened).getNoteById(note.id)
    expect(reloaded?.links[0].meta).toEqual({
      kind: 'github',
      ownerRepo: 'vercel/ai',
      stars: 14200,
      language: 'TypeScript'
    })
    store = reopened
  })

  it('supports inbox/done triage, facets counts, multi-field search, and pin sorting', () => {
    const n1 = repo.createNote({
      body: 'Hot take https://www.threads.net/@dev/post/99 #webdev',
      attachments: [],
      now: 1000
    })
    const n2 = repo.createNote({
      body: 'Read later SQLite paper',
      attachments: [samplePdf],
      now: 2000
    })

    repo.setNoteStatus(n1.id, 'done', 2500)
    repo.togglePin(n1.id, 3000)

    expect(repo.listNotes({ view: 'inbox' }).map((n) => n.id)).toEqual([n2.id])
    expect(repo.listNotes({ view: 'done' }).map((n) => n.id)).toEqual([n1.id])
    expect(repo.listNotes({ view: 'all' }).map((n) => n.id)).toEqual([n1.id, n2.id])
    expect(repo.listNotes({ view: 'pinned' }).map((n) => n.id)).toEqual([n1.id])
    expect(repo.listNotes({ view: 'all', query: '@dev' }).map((n) => n.id)).toEqual([n1.id])
    expect(repo.listNotes({ view: 'all', query: 'local-first-paper' }).map((n) => n.id)).toEqual([
      n2.id
    ])

    const facets = repo.listFacets()
    expect(facets.counts).toEqual({ inbox: 1, all: 2, done: 1, pinned: 1 })
    expect(facets.sources).toEqual([{ source: 'Threads', count: 1 }])
    expect(facets.tags).toEqual([{ tag: 'webdev', count: 1 }])
  })

  it('persists drafts, settings, and returns deleted attachments for cleanup', () => {
    repo.saveDraft({ body: 'Work in progress', extraTags: ['draft'], attachments: [sampleImg] })
    expect(repo.getDraft().body).toBe('Work in progress')
    expect(repo.clearDraft()).toEqual([sampleImg])

    const note = repo.createNote({ body: 'Temp', attachments: [sampleImg], now: 500 })
    expect(repo.deleteNote(note.id)).toEqual([sampleImg])

    expect(repo.getSettings()).toEqual({
      hotkey: DEFAULT_HOTKEY,
      theme: 'system',
      autoStart: false
    })
    expect(repo.updateSettings({ theme: 'dark', autoStart: true })).toEqual({
      hotkey: DEFAULT_HOTKEY,
      theme: 'dark',
      autoStart: true
    })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/notesRepo.test.ts`
Expected: FAIL — `Failed to resolve import "../src/main/db/sqlite"`.

- [ ] **Step 3: Implement `src/main/db/sqlite.ts`**

```ts
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import initSqlJs, { type Database } from 'sql.js'

const require = createRequire(import.meta.url)

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'inbox',
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS note_links (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL,
  url TEXT NOT NULL,
  normalized_url TEXT NOT NULL,
  domain TEXT NOT NULL,
  source TEXT NOT NULL,
  title TEXT,
  description TEXT,
  image_url TEXT,
  meta_json TEXT NOT NULL DEFAULT '{"kind":"web"}',
  fetch_status TEXT NOT NULL DEFAULT 'pending',
  FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS note_attachments (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  original_name TEXT NOT NULL,
  stored_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  width INTEGER,
  height INTEGER,
  FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS note_tags (
  note_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  PRIMARY KEY (note_id, tag),
  FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS drafts (
  id TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  attachments_json TEXT NOT NULL,
  tags_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notes_status_pin_created ON notes(status, pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_note_links_note_id ON note_links(note_id);
CREATE INDEX IF NOT EXISTS idx_note_links_normalized_url ON note_links(normalized_url);
CREATE INDEX IF NOT EXISTS idx_note_links_source ON note_links(source);
CREATE INDEX IF NOT EXISTS idx_note_attachments_note_id ON note_attachments(note_id);
CREATE INDEX IF NOT EXISTS idx_note_tags_tag ON note_tags(tag);
`

export class SqliteStore {
  public readonly db: Database
  public readonly dbFilePath: string

  private constructor(db: Database, dbFilePath: string) {
    this.db = db
    this.dbFilePath = dbFilePath
  }

  public static async open(dbFilePath: string): Promise<SqliteStore> {
    mkdirSync(dirname(dbFilePath), { recursive: true })
    const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm')
    const wasmBinary = readFileSync(wasmPath)
    const SQL = await initSqlJs({ wasmBinary })

    const db = existsSync(dbFilePath)
      ? new SQL.Database(readFileSync(dbFilePath))
      : new SQL.Database()

    db.run(SCHEMA_SQL)
    const store = new SqliteStore(db, dbFilePath)
    store.flush()
    return store
  }

  public flush(): void {
    const data = this.db.export()
    const tempPath = `${this.dbFilePath}.tmp`
    writeFileSync(tempPath, Buffer.from(data))
    renameSync(tempPath, this.dbFilePath)
  }

  public close(): void {
    this.flush()
    this.db.close()
  }
}
```

- [ ] **Step 4: Implement `src/main/db/notesRepo.ts`**

```ts
import { randomUUID } from 'node:crypto'
import type { SqlValue } from 'sql.js'
import { extractUrls, mergeTags, normalizeUrlForDedup } from '../../shared/parsers'
import {
  DEFAULT_HOTKEY,
  type AppSettings,
  type AttachmentKind,
  type DraftState,
  type DuplicateLinkMatch,
  type LinkFetchStatus,
  type LinkSmartMeta,
  type LinkSource,
  type NoteAttachment,
  type NoteLink,
  type NoteRecord,
  type NoteSearchFilter,
  type NoteStatus,
  type SaveDraftInput,
  type ThemeMode,
  type VaultFacets
} from '../../shared/types'
import type { SqliteStore } from './sqlite'

function safeParseMeta(raw: string): LinkSmartMeta {
  try {
    const parsed = JSON.parse(raw) as LinkSmartMeta
    if (parsed && typeof parsed === 'object' && 'kind' in parsed) return parsed
  } catch {
    // Fallback to web
  }
  return { kind: 'web' }
}

export class NotesRepository {
  constructor(private readonly store: SqliteStore) {}

  private queryAll<T extends Record<string, SqlValue>>(sql: string, params: SqlValue[] = []): T[] {
    const stmt = this.store.db.prepare(sql)
    stmt.bind(params)
    const rows: T[] = []
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T)
    }
    stmt.free()
    return rows
  }

  public createNote(input: {
    body: string
    extraTags?: string[]
    attachments: NoteAttachment[]
    now?: number
  }): NoteRecord {
    const id = randomUUID()
    const timestamp = input.now ?? Date.now()
    const trimmedBody = input.body.trim()
    const tags = mergeTags(trimmedBody, input.extraTags)
    const extractedLinks = extractUrls(trimmedBody)

    this.store.db.run(
      "INSERT INTO notes (id, body, status, pinned, created_at, updated_at) VALUES (?, ?, 'inbox', 0, ?, ?)",
      [id, trimmedBody, timestamp, timestamp]
    )

    for (const link of extractedLinks) {
      this.store.db.run(
        `INSERT INTO note_links (id, note_id, url, normalized_url, domain, source, title, description, image_url, meta_json, fetch_status)
         VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, 'pending')`,
        [
          randomUUID(),
          id,
          link.url,
          link.normalizedUrl,
          link.domain,
          link.source,
          JSON.stringify(link.initialMeta)
        ]
      )
    }

    for (const att of input.attachments) {
      this.store.db.run(
        `INSERT INTO note_attachments (id, note_id, kind, original_name, stored_path, mime_type, size_bytes, width, height)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          att.id,
          id,
          att.kind,
          att.originalName,
          att.storedPath,
          att.mimeType,
          att.sizeBytes,
          att.width,
          att.height
        ]
      )
    }

    for (const tag of tags) {
      this.store.db.run('INSERT OR IGNORE INTO note_tags (note_id, tag) VALUES (?, ?)', [id, tag])
    }

    this.store.flush()
    const created = this.getNoteById(id)
    if (!created) throw new Error('Failed to load newly created note')
    return created
  }

  public updateNote(
    id: string,
    input: { body: string; extraTags?: string[]; now?: number }
  ): NoteRecord {
    const existing = this.getNoteById(id)
    if (!existing) throw new Error(`Note not found: ${id}`)

    const timestamp = input.now ?? Date.now()
    const trimmedBody = input.body.trim()
    const tags = mergeTags(trimmedBody, input.extraTags)
    const extractedLinks = extractUrls(trimmedBody)
    const prevByNormalized = new Map(existing.links.map((l) => [l.normalizedUrl, l]))

    this.store.db.run('UPDATE notes SET body = ?, updated_at = ? WHERE id = ?', [
      trimmedBody,
      timestamp,
      id
    ])

    this.store.db.run('DELETE FROM note_tags WHERE note_id = ?', [id])
    for (const tag of tags) {
      this.store.db.run('INSERT OR IGNORE INTO note_tags (note_id, tag) VALUES (?, ?)', [id, tag])
    }

    this.store.db.run('DELETE FROM note_links WHERE note_id = ?', [id])
    for (const link of extractedLinks) {
      const prev = prevByNormalized.get(link.normalizedUrl)
      this.store.db.run(
        `INSERT INTO note_links (id, note_id, url, normalized_url, domain, source, title, description, image_url, meta_json, fetch_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          prev?.id ?? randomUUID(),
          id,
          link.url,
          link.normalizedUrl,
          link.domain,
          link.source,
          prev?.title ?? null,
          prev?.description ?? null,
          prev?.imageUrl ?? null,
          JSON.stringify(prev?.meta ?? link.initialMeta),
          prev?.fetchStatus ?? 'pending'
        ]
      )
    }

    this.store.flush()
    const updated = this.getNoteById(id)
    if (!updated) throw new Error(`Note missing after update: ${id}`)
    return updated
  }

  public setNoteStatus(id: string, status: NoteStatus, now?: number): NoteRecord {
    const existing = this.getNoteById(id)
    if (!existing) throw new Error(`Note not found: ${id}`)
    this.store.db.run('UPDATE notes SET status = ?, updated_at = ? WHERE id = ?', [
      status,
      now ?? Date.now(),
      id
    ])
    this.store.flush()
    const updated = this.getNoteById(id)
    if (!updated) throw new Error(`Note missing after status update: ${id}`)
    return updated
  }

  public togglePin(id: string, now?: number): NoteRecord {
    const existing = this.getNoteById(id)
    if (!existing) throw new Error(`Note not found: ${id}`)
    const nextPinned = existing.pinned ? 0 : 1
    this.store.db.run('UPDATE notes SET pinned = ?, updated_at = ? WHERE id = ?', [
      nextPinned,
      now ?? Date.now(),
      id
    ])
    this.store.flush()
    const updated = this.getNoteById(id)
    if (!updated) throw new Error(`Note missing after pin toggle: ${id}`)
    return updated
  }

  public deleteNote(id: string): NoteAttachment[] {
    const existing = this.getNoteById(id)
    if (!existing) return []
    this.store.db.run('DELETE FROM notes WHERE id = ?', [id])
    this.store.flush()
    return existing.attachments
  }

  public getNoteById(id: string): NoteRecord | null {
    const rows = this.queryAll<{
      id: string
      body: string
      status: string
      pinned: number
      created_at: number
      updated_at: number
    }>('SELECT id, body, status, pinned, created_at, updated_at FROM notes WHERE id = ?', [id])

    if (rows.length === 0) return null
    return this.hydrateNotes(rows)[0]
  }

  public findDuplicateLinks(urls: string[]): DuplicateLinkMatch[] {
    const normalizedList = Array.from(new Set(urls.map((u) => normalizeUrlForDedup(u)).filter(Boolean)))
    if (normalizedList.length === 0) return []
    const placeholders = normalizedList.map(() => '?').join(', ')

    const rows = this.queryAll<{
      url: string
      normalized_url: string
      note_id: string
      created_at: number
      body: string
      title: string | null
    }>(
      `SELECT l.url, l.normalized_url, l.note_id, n.created_at, n.body, l.title
       FROM note_links l
       JOIN notes n ON n.id = l.note_id
       WHERE l.normalized_url IN (${placeholders})
       ORDER BY n.created_at DESC`,
      normalizedList
    )

    const seen = new Set<string>()
    const matches: DuplicateLinkMatch[] = []
    for (const r of rows) {
      if (seen.has(r.normalized_url)) continue
      seen.add(r.normalized_url)
      matches.push({
        url: r.url,
        normalizedUrl: r.normalized_url,
        noteId: r.note_id,
        createdAt: Number(r.created_at),
        snippet: (r.title ?? r.body).slice(0, 90)
      })
    }
    return matches
  }

  public listNotes(filter: NoteSearchFilter = {}): NoteRecord[] {
    const where: string[] = []
    const params: SqlValue[] = []

    if (filter.view === 'inbox') {
      where.push("n.status = 'inbox'")
    } else if (filter.view === 'done') {
      where.push("n.status = 'done'")
    } else if (filter.view === 'pinned') {
      where.push('n.pinned = 1')
    }

    if (filter.kind === 'link') {
      where.push('EXISTS (SELECT 1 FROM note_links l WHERE l.note_id = n.id)')
    } else if (filter.kind === 'image') {
      where.push("EXISTS (SELECT 1 FROM note_attachments a WHERE a.note_id = n.id AND a.kind = 'image')")
    } else if (filter.kind === 'file') {
      where.push("EXISTS (SELECT 1 FROM note_attachments a WHERE a.note_id = n.id AND a.kind = 'file')")
    }

    if (filter.source) {
      where.push('EXISTS (SELECT 1 FROM note_links l WHERE l.note_id = n.id AND l.source = ?)')
      params.push(filter.source)
    }

    if (filter.tag) {
      where.push('EXISTS (SELECT 1 FROM note_tags t WHERE t.note_id = n.id AND t.tag = ?)')
      params.push(filter.tag.toLowerCase())
    }

    const q = filter.query?.trim().toLowerCase()
    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean)
      for (const token of tokens) {
        const like = `%${token}%`
        where.push(`(
          LOWER(n.body) LIKE ?
          OR EXISTS (
            SELECT 1 FROM note_links l
            WHERE l.note_id = n.id
              AND (
                LOWER(l.url) LIKE ?
                OR LOWER(l.domain) LIKE ?
                OR LOWER(COALESCE(l.title, '')) LIKE ?
                OR LOWER(COALESCE(l.description, '')) LIKE ?
                OR LOWER(l.meta_json) LIKE ?
              )
          )
          OR EXISTS (
            SELECT 1 FROM note_attachments a
            WHERE a.note_id = n.id AND LOWER(a.original_name) LIKE ?
          )
          OR EXISTS (
            SELECT 1 FROM note_tags t
            WHERE t.note_id = n.id AND LOWER(t.tag) LIKE ?
          )
        )`)
        params.push(like, like, like, like, like, like, like, like)
      }
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''
    const rows = this.queryAll<{
      id: string
      body: string
      status: string
      pinned: number
      created_at: number
      updated_at: number
    }>(
      `SELECT n.id, n.body, n.status, n.pinned, n.created_at, n.updated_at
       FROM notes n
       ${whereClause}
       ORDER BY n.pinned DESC, n.created_at DESC`,
      params
    )

    return this.hydrateNotes(rows)
  }

  public listFacets(): VaultFacets {
    const countRows = this.queryAll<{
      total_count: number
      inbox_count: number
      done_count: number
      pinned_count: number
    }>(
      `SELECT
         COUNT(*) AS total_count,
         SUM(CASE WHEN status = 'inbox' THEN 1 ELSE 0 END) AS inbox_count,
         SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done_count,
         SUM(CASE WHEN pinned = 1 THEN 1 ELSE 0 END) AS pinned_count
       FROM notes`
    )
    const c = countRows[0]

    const sourceRows = this.queryAll<{ source: string; count: number }>(
      `SELECT source, COUNT(DISTINCT note_id) AS count
       FROM note_links
       GROUP BY source
       ORDER BY count DESC, source ASC`
    )
    const tagRows = this.queryAll<{ tag: string; count: number }>(
      `SELECT tag, COUNT(*) AS count
       FROM note_tags
       GROUP BY tag
       ORDER BY count DESC, tag ASC`
    )

    return {
      counts: {
        all: Number(c?.total_count ?? 0),
        inbox: Number(c?.inbox_count ?? 0),
        done: Number(c?.done_count ?? 0),
        pinned: Number(c?.pinned_count ?? 0)
      },
      sources: sourceRows.map((r) => ({ source: r.source as LinkSource, count: Number(r.count) })),
      tags: tagRows.map((r) => ({ tag: String(r.tag), count: Number(r.count) }))
    }
  }

  public updateLinkMetadata(
    linkId: string,
    patch: {
      title: string | null
      description: string | null
      imageUrl: string | null
      meta: LinkSmartMeta
      fetchStatus: 'ok' | 'failed'
    }
  ): void {
    this.store.db.run(
      'UPDATE note_links SET title = ?, description = ?, image_url = ?, meta_json = ?, fetch_status = ? WHERE id = ?',
      [
        patch.title,
        patch.description,
        patch.imageUrl,
        JSON.stringify(patch.meta),
        patch.fetchStatus,
        linkId
      ]
    )
    this.store.flush()
  }

  public getDraft(): DraftState {
    const rows = this.queryAll<{
      body: string
      attachments_json: string
      tags_json: string
      updated_at: number
    }>("SELECT body, attachments_json, tags_json, updated_at FROM drafts WHERE id = 'quick'")

    if (rows.length === 0) {
      return { body: '', extraTags: [], attachments: [], updatedAt: 0 }
    }
    const row = rows[0]
    return {
      body: String(row.body),
      extraTags: JSON.parse(String(row.tags_json)) as string[],
      attachments: JSON.parse(String(row.attachments_json)) as NoteAttachment[],
      updatedAt: Number(row.updated_at)
    }
  }

  public saveDraft(input: SaveDraftInput): void {
    this.store.db.run(
      `INSERT INTO drafts (id, body, attachments_json, tags_json, updated_at)
       VALUES ('quick', ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         body = excluded.body,
         attachments_json = excluded.attachments_json,
         tags_json = excluded.tags_json,
         updated_at = excluded.updated_at`,
      [input.body, JSON.stringify(input.attachments), JSON.stringify(input.extraTags), Date.now()]
    )
    this.store.flush()
  }

  public clearDraft(): NoteAttachment[] {
    const prev = this.getDraft()
    this.store.db.run("DELETE FROM drafts WHERE id = 'quick'")
    this.store.flush()
    return prev.attachments
  }

  public getSettings(): AppSettings {
    const rows = this.queryAll<{ key: string; value: string }>('SELECT key, value FROM settings')
    const map = new Map(rows.map((r) => [String(r.key), String(r.value)]))
    const rawTheme = map.get('theme')
    const theme: ThemeMode =
      rawTheme === 'dark' || rawTheme === 'light' || rawTheme === 'system' ? rawTheme : 'system'

    return {
      hotkey: map.get('hotkey') ?? DEFAULT_HOTKEY,
      theme,
      autoStart: map.get('autoStart') === 'true'
    }
  }

  public updateSettings(patch: Partial<AppSettings>): AppSettings {
    const current = this.getSettings()
    const next: AppSettings = {
      hotkey: patch.hotkey ?? current.hotkey,
      theme: patch.theme ?? current.theme,
      autoStart: patch.autoStart ?? current.autoStart
    }
    for (const [k, v] of [
      ['hotkey', next.hotkey],
      ['theme', next.theme],
      ['autoStart', String(next.autoStart)]
    ] as [string, string][]) {
      this.store.db.run(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        [k, v]
      )
    }
    this.store.flush()
    return next
  }

  private hydrateNotes(
    noteRows: {
      id: string
      body: string
      status: string
      pinned: number
      created_at: number
      updated_at: number
    }[]
  ): NoteRecord[] {
    if (noteRows.length === 0) return []
    const ids = noteRows.map((n) => n.id)
    const placeholders = ids.map(() => '?').join(', ')

    const linkRows = this.queryAll<{
      id: string
      note_id: string
      url: string
      normalized_url: string
      domain: string
      source: string
      title: string | null
      description: string | null
      image_url: string | null
      meta_json: string
      fetch_status: string
    }>(`SELECT * FROM note_links WHERE note_id IN (${placeholders})`, ids)

    const attRows = this.queryAll<{
      id: string
      note_id: string
      kind: string
      original_name: string
      stored_path: string
      mime_type: string
      size_bytes: number
      width: number | null
      height: number | null
    }>(`SELECT * FROM note_attachments WHERE note_id IN (${placeholders})`, ids)

    const tagRows = this.queryAll<{ note_id: string; tag: string }>(
      `SELECT note_id, tag FROM note_tags WHERE note_id IN (${placeholders}) ORDER BY tag ASC`,
      ids
    )

    const linksByNote = new Map<string, NoteLink[]>()
    for (const r of linkRows) {
      const list = linksByNote.get(r.note_id) ?? []
      list.push({
        id: r.id,
        url: r.url,
        normalizedUrl: r.normalized_url,
        domain: r.domain,
        source: r.source as LinkSource,
        title: r.title,
        description: r.description,
        imageUrl: r.image_url,
        meta: safeParseMeta(String(r.meta_json)),
        fetchStatus: r.fetch_status as LinkFetchStatus
      })
      linksByNote.set(r.note_id, list)
    }

    const attsByNote = new Map<string, NoteAttachment[]>()
    for (const r of attRows) {
      const list = attsByNote.get(r.note_id) ?? []
      list.push({
        id: r.id,
        kind: r.kind as AttachmentKind,
        originalName: r.original_name,
        storedPath: r.stored_path,
        mimeType: r.mime_type,
        sizeBytes: Number(r.size_bytes),
        width: r.width === null ? null : Number(r.width),
        height: r.height === null ? null : Number(r.height)
      })
      attsByNote.set(r.note_id, list)
    }

    const tagsByNote = new Map<string, string[]>()
    for (const r of tagRows) {
      const list = tagsByNote.get(r.note_id) ?? []
      list.push(r.tag)
      tagsByNote.set(r.note_id, list)
    }

    return noteRows.map((n) => ({
      id: n.id,
      body: n.body,
      status: n.status === 'done' ? 'done' : 'inbox',
      pinned: Boolean(n.pinned),
      tags: tagsByNote.get(n.id) ?? [],
      links: linksByNote.get(n.id) ?? [],
      attachments: attsByNote.get(n.id) ?? [],
      createdAt: Number(n.created_at),
      updatedAt: Number(n.updated_at)
    }))
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run tests/notesRepo.test.ts`
Expected: PASS — 3 tests passed.

- [ ] **Step 6: Commit**

```powershell
git add src/main/db/sqlite.ts src/main/db/notesRepo.ts tests/notesRepo.test.ts
git commit -m "feat: add SQLite WASM store and NotesRepository with inbox triage and duplicate guard"
```

---

## Task 4: Attachment Store, `klip-media://` Protocol & Zip-Slip-Safe `.zip` Backup (TDD)

**Files:**
- Create: `src/main/storage/attachments.ts`
- Create: `src/main/storage/protocol.ts`
- Create: `src/main/storage/backup.ts`
- Test: `tests/attachments.test.ts`
- Test: `tests/backup.test.ts`

**Interfaces:**
- Consumes: `NoteAttachment`, `MAX_ATTACHMENT_BYTES` from `src/shared/types.ts`, `fflate`
- Produces:
  - `isValidStoredFilename(name: string): boolean`
  - `getMimeType(ext: string): string`
  - `AttachmentStore`: `rootDir`, `saveImageBuffer()`, `copyLocalFile()`, `resolveSafePath()`, `deleteStoredFile()`
  - `registerMediaProtocol(store: AttachmentStore): void`
  - `exportVaultBackupZip(dbPath: string, attachmentsDir: string, destZipPath: string): void`
  - `importVaultBackupZip(zipPath: string, targetDbPath: string, targetAttachmentsDir: string): { restoredFiles: number }`

- [ ] **Step 1: Write failing tests in `tests/attachments.test.ts` and `tests/backup.test.ts`**

Create `tests/attachments.test.ts`:
```ts
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AttachmentStore, isValidStoredFilename } from '../src/main/storage/attachments'
import { MAX_ATTACHMENT_BYTES } from '../src/shared/types'

let tempDir: string
let store: AttachmentStore

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'klipstash-att-'))
  store = new AttachmentStore(join(tempDir, 'attachments'))
})

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true })
})

describe('AttachmentStore', () => {
  it('allows only flat UUID filenames and rejects path traversal', () => {
    expect(isValidStoredFilename('550e8400-e29b-41d4-a716-446655440000.png')).toBe(true)
    expect(isValidStoredFilename('../evil.png')).toBe(false)
    expect(isValidStoredFilename('sub/file.png')).toBe(false)
    expect(isValidStoredFilename('C:\\Windows\\win.ini')).toBe(false)
  })

  it('saves clipboard PNG buffer, resolves safely, and deletes cleanly', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const att = store.saveImageBuffer(png, { width: 400, height: 300 })
    const fullPath = store.resolveSafePath(att.storedPath)
    expect(fullPath).not.toBeNull()
    expect(existsSync(fullPath!)).toBe(true)

    store.deleteStoredFile(att.storedPath)
    expect(existsSync(fullPath!)).toBe(false)
  })

  it('copies valid local files and rejects files above 25 MB', () => {
    const doc = join(tempDir, 'notes.md')
    writeFileSync(doc, '# Research')
    const ok = store.copyLocalFile(doc)
    expect(ok.ok).toBe(true)

    const huge = join(tempDir, 'huge.bin')
    writeFileSync(huge, Buffer.alloc(MAX_ATTACHMENT_BYTES + 1))
    const fail = store.copyLocalFile(huge)
    expect(fail.ok).toBe(false)
  })
})
```

Create `tests/backup.test.ts`:
```ts
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SqliteStore } from '../src/main/db/sqlite'
import { NotesRepository } from '../src/main/db/notesRepo'
import { AttachmentStore } from '../src/main/storage/attachments'
import { exportVaultBackupZip, importVaultBackupZip } from '../src/main/storage/backup'

let tempDir: string

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'klipstash-backup-'))
})

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true })
})

describe('Vault .zip backup & restore', () => {
  it('exports vault.db + attachments to .zip and restores cleanly into a fresh folder', async () => {
    const srcDbPath = join(tempDir, 'src', 'vault.db')
    const srcAttDir = join(tempDir, 'src', 'attachments')
    const store = await SqliteStore.open(srcDbPath)
    const repo = new NotesRepository(store)
    const attStore = new AttachmentStore(srcAttDir)
    const img = attStore.saveImageBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    repo.createNote({ body: 'Backup test note', attachments: [img], now: 1234 })
    store.close()

    const zipPath = join(tempDir, 'klipstash-backup.zip')
    exportVaultBackupZip(srcDbPath, srcAttDir, zipPath)
    expect(existsSync(zipPath)).toBe(true)

    const destDbPath = join(tempDir, 'dest', 'vault.db')
    const destAttDir = join(tempDir, 'dest', 'attachments')
    const result = importVaultBackupZip(zipPath, destDbPath, destAttDir)
    expect(result.restoredFiles).toBe(1)
    expect(existsSync(join(destAttDir, img.storedPath))).toBe(true)

    const reopened = await SqliteStore.open(destDbPath)
    const notes = new NotesRepository(reopened).listNotes({ view: 'all' })
    expect(notes).toHaveLength(1)
    expect(notes[0].body).toBe('Backup test note')
    reopened.close()
  })

  it('blocks malicious Zip-Slip entries and invalid SQLite headers', () => {
    const badZip = join(tempDir, 'malicious.zip')
    const payload = zipSync({
      'vault.db': new TextEncoder().encode('SQLite format 3\0dummy'),
      'attachments/../../evil.txt': new TextEncoder().encode('pwned')
    })
    writeFileSync(badZip, Buffer.from(payload))

    expect(() =>
      importVaultBackupZip(badZip, join(tempDir, 'out', 'vault.db'), join(tempDir, 'out', 'attachments'))
    ).toThrow(/Invalid backup entry/)

    const badHeaderZip = join(tempDir, 'corrupt.zip')
    writeFileSync(
      badHeaderZip,
      Buffer.from(zipSync({ 'vault.db': new TextEncoder().encode('NOT_A_SQLITE_DB') }))
    )
    expect(() =>
      importVaultBackupZip(
        badHeaderZip,
        join(tempDir, 'out2', 'vault.db'),
        join(tempDir, 'out2', 'attachments')
      )
    ).toThrow(/SQLite/)

    expect(readFileSync(badZip).byteLength).toBeGreaterThan(0)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/attachments.test.ts tests/backup.test.ts`
Expected: FAIL — missing storage modules.

- [ ] **Step 3: Implement `src/main/storage/attachments.ts`, `protocol.ts`, and `backup.ts`**

Create `src/main/storage/attachments.ts`:
```ts
import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, extname, join, resolve } from 'node:path'
import { MAX_ATTACHMENT_BYTES, type AttachmentKind, type NoteAttachment } from '../../shared/types'

const SAFE_STORED_FILENAME_REGEX = /^[a-f0-9-]{36}\.[a-z0-9]{1,10}$/i
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'])

const MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.json': 'application/json',
  '.csv': 'text/csv',
  '.ts': 'text/plain',
  '.tsx': 'text/plain',
  '.js': 'text/javascript',
  '.py': 'text/plain',
  '.zip': 'application/zip'
}

export function isValidStoredFilename(name: string): boolean {
  return SAFE_STORED_FILENAME_REGEX.test(name)
}

export function getMimeType(ext: string): string {
  return MIME_MAP[ext.toLowerCase()] ?? 'application/octet-stream'
}

export class AttachmentStore {
  public readonly rootDir: string

  constructor(attachmentsDir: string) {
    this.rootDir = resolve(attachmentsDir)
    mkdirSync(this.rootDir, { recursive: true })
  }

  public saveImageBuffer(
    buffer: Buffer,
    dimensions?: { width: number; height: number }
  ): NoteAttachment {
    if (buffer.byteLength > MAX_ATTACHMENT_BYTES) {
      throw new Error('Image exceeds the 25 MB limit')
    }
    const id = randomUUID()
    const storedPath = `${id}.png`
    writeFileSync(join(this.rootDir, storedPath), buffer)

    return {
      id,
      kind: 'image',
      originalName: `screenshot-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`,
      storedPath,
      mimeType: 'image/png',
      sizeBytes: buffer.byteLength,
      width: dimensions?.width ?? null,
      height: dimensions?.height ?? null
    }
  }

  public copyLocalFile(
    sourceFilePath: string
  ): { ok: true; attachment: NoteAttachment } | { ok: false; reason: string } {
    if (!existsSync(sourceFilePath)) {
      return { ok: false, reason: 'File not found' }
    }
    const stat = statSync(sourceFilePath)
    if (!stat.isFile()) {
      return { ok: false, reason: 'Folders cannot be attached' }
    }
    if (stat.size > MAX_ATTACHMENT_BYTES) {
      return { ok: false, reason: 'File exceeds the 25 MB limit' }
    }

    const originalName = basename(sourceFilePath)
    const rawExt = extname(originalName).toLowerCase()
    const safeExt = /^\.[a-z0-9]{1,10}$/.test(rawExt) ? rawExt : '.bin'
    const id = randomUUID()
    const storedPath = `${id}${safeExt}`
    copyFileSync(sourceFilePath, join(this.rootDir, storedPath))

    const kind: AttachmentKind = IMAGE_EXTENSIONS.has(safeExt) ? 'image' : 'file'

    return {
      ok: true,
      attachment: {
        id,
        kind,
        originalName,
        storedPath,
        mimeType: getMimeType(safeExt),
        sizeBytes: stat.size,
        width: null,
        height: null
      }
    }
  }

  public resolveSafePath(storedPath: string): string | null {
    if (!isValidStoredFilename(storedPath)) return null
    const candidate = resolve(this.rootDir, storedPath)
    if (!candidate.startsWith(this.rootDir)) return null
    return candidate
  }

  public deleteStoredFile(storedPath: string): void {
    const safePath = this.resolveSafePath(storedPath)
    if (!safePath || !existsSync(safePath)) return
    unlinkSync(safePath)
  }
}
```

Create `src/main/storage/protocol.ts`:
```ts
import { existsSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { protocol } from 'electron'
import { AttachmentStore, getMimeType } from './attachments'

export const MEDIA_SCHEME = 'klip-media'

export function registerMediaProtocol(store: AttachmentStore): void {
  protocol.handle(MEDIA_SCHEME, (request) => {
    let parsed: URL
    try {
      parsed = new URL(request.url)
    } catch {
      return new Response('Bad Request', { status: 400 })
    }

    const filename = parsed.hostname || parsed.pathname.replace(/^\/+/, '')
    const safePath = store.resolveSafePath(filename)
    if (!safePath || !existsSync(safePath)) {
      return new Response('Not Found', { status: 404 })
    }

    return new Response(readFileSync(safePath), {
      status: 200,
      headers: {
        'Content-Type': getMimeType(extname(safePath)),
        'Cache-Control': 'private, max-age=31536000, immutable'
      }
    })
  })
}
```

Create `src/main/storage/backup.ts`:
```ts
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { dirname, join } from 'node:path'
import { unzipSync, zipSync, type Zippable } from 'fflate'
import { isValidStoredFilename } from './attachments'

const SQLITE_MAGIC = 'SQLite format 3\0'

export function exportVaultBackupZip(
  dbPath: string,
  attachmentsDir: string,
  destZipPath: string
): void {
  if (!existsSync(dbPath)) {
    throw new Error('Database file does not exist')
  }

  const files: Zippable = {
    'manifest.json': new TextEncoder().encode(
      JSON.stringify({ app: 'KlipStash', schemaVersion: 1, exportedAt: new Date().toISOString() }, null, 2)
    ),
    'vault.db': new Uint8Array(readFileSync(dbPath))
  }

  if (existsSync(attachmentsDir)) {
    for (const entry of readdirSync(attachmentsDir)) {
      if (!isValidStoredFilename(entry)) continue
      files[`attachments/${entry}`] = new Uint8Array(readFileSync(join(attachmentsDir, entry)))
    }
  }

  const zipped = zipSync(files, { level: 6 })
  mkdirSync(dirname(destZipPath), { recursive: true })
  writeFileSync(destZipPath, Buffer.from(zipped))
}

export function importVaultBackupZip(
  zipPath: string,
  targetDbPath: string,
  targetAttachmentsDir: string
): { restoredFiles: number } {
  const raw = new Uint8Array(readFileSync(zipPath))
  const entries = unzipSync(raw)

  const dbBytes = entries['vault.db']
  if (!dbBytes || dbBytes.byteLength < 16) {
    throw new Error('Backup archive does not contain a valid SQLite vault.db')
  }
  const header = new TextDecoder('ascii').decode(dbBytes.subarray(0, 16))
  if (header !== SQLITE_MAGIC) {
    throw new Error('vault.db failed SQLite format header verification')
  }

  const attachmentEntries: [string, Uint8Array][] = []
  for (const [entryName, data] of Object.entries(entries)) {
    if (entryName === 'vault.db' || entryName === 'manifest.json' || entryName.endsWith('/')) {
      continue
    }
    if (!entryName.startsWith('attachments/')) {
      throw new Error(`Invalid backup entry path: ${entryName}`)
    }
    const filename = entryName.slice('attachments/'.length)
    if (!isValidStoredFilename(filename)) {
      throw new Error(`Invalid backup entry filename: ${entryName}`)
    }
    attachmentEntries.push([filename, data])
  }

  mkdirSync(dirname(targetDbPath), { recursive: true })
  const tempDbPath = `${targetDbPath}.import.tmp`
  writeFileSync(tempDbPath, Buffer.from(dbBytes))
  renameSync(tempDbPath, targetDbPath)

  rmSync(targetAttachmentsDir, { recursive: true, force: true })
  mkdirSync(targetAttachmentsDir, { recursive: true })
  for (const [filename, data] of attachmentEntries) {
    writeFileSync(join(targetAttachmentsDir, filename), Buffer.from(data))
  }

  return { restoredFiles: attachmentEntries.length }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/attachments.test.ts tests/backup.test.ts`
Expected: PASS — 5 tests passed across 2 files.

- [ ] **Step 5: Commit**

```powershell
git add src/main/storage tests/attachments.test.ts tests/backup.test.ts
git commit -m "feat: add attachment store, klip-media protocol, and zip-slip-safe backup/restore"
```

---

## Task 5: Non-Blocking Smart Link Fetcher (GitHub API, YouTube, Threads Fallback & SSRF Guard) (TDD)

**Files:**
- Create: `src/main/metadata/linkFetcher.ts`
- Test: `tests/linkFetcher.test.ts`

**Interfaces:**
- Consumes: `LinkSmartMeta` from `src/shared/types.ts`
- Produces:
  - `LinkMetadataResult`: `{ title: string | null; description: string | null; imageUrl: string | null; meta: LinkSmartMeta; fetchStatus: 'ok' | 'failed' }`
  - `isPrivateOrLoopbackIp(ip: string): boolean`
  - `parseHtmlMetadata(html: string, baseUrl: string): { title: string | null; description: string | null; imageUrl: string | null }`
  - `fetchLinkMetadata(url: string, initialMeta: LinkSmartMeta, options?: FetchLinkOptions): Promise<LinkMetadataResult>`

- [ ] **Step 1: Write failing tests in `tests/linkFetcher.test.ts`**

```ts
import { describe, expect, it } from 'vitest'
import {
  fetchLinkMetadata,
  isPrivateOrLoopbackIp,
  parseHtmlMetadata
} from '../src/main/metadata/linkFetcher'

describe('isPrivateOrLoopbackIp', () => {
  it('blocks loopback, private RFC1918, link-local, and IPv6 local addresses', () => {
    expect(isPrivateOrLoopbackIp('127.0.0.1')).toBe(true)
    expect(isPrivateOrLoopbackIp('10.1.2.3')).toBe(true)
    expect(isPrivateOrLoopbackIp('172.16.0.1')).toBe(true)
    expect(isPrivateOrLoopbackIp('192.168.1.5')).toBe(true)
    expect(isPrivateOrLoopbackIp('169.254.169.254')).toBe(true)
    expect(isPrivateOrLoopbackIp('::1')).toBe(true)
    expect(isPrivateOrLoopbackIp('fe80::1')).toBe(true)
    expect(isPrivateOrLoopbackIp('140.82.121.4')).toBe(false)
  })
})

describe('parseHtmlMetadata', () => {
  it('parses OG tags and decodes HTML entities cleanly', () => {
    const html = `<html><head>
      <title>Fallback</title>
      <meta property="og:title" content="KlipStash &amp; Notes" />
      <meta property="og:description" content="Catch fast &mdash; find anytime." />
      <meta property="og:image" content="/cover.png" />
    </head></html>`
    expect(parseHtmlMetadata(html, 'https://example.com/post')).toEqual({
      title: 'KlipStash & Notes',
      description: 'Catch fast — find anytime.',
      imageUrl: 'https://example.com/cover.png'
    })
  })
})

describe('fetchLinkMetadata smart platform strategies', () => {
  it('enriches GitHub repo links via GitHub REST API with stars and language', async () => {
    const res = await fetchLinkMetadata(
      'https://github.com/vercel/ai',
      { kind: 'github', ownerRepo: 'vercel/ai', stars: null, language: null },
      {
        lookupIp: async () => ['140.82.121.4'],
        fetchImpl: (async (target: string | URL) => {
          if (String(target).includes('api.github.com/repos/vercel/ai')) {
            return new Response(
              JSON.stringify({
                full_name: 'vercel/ai',
                description: 'Build AI-powered applications with TypeScript',
                stargazers_count: 14820,
                language: 'TypeScript'
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            )
          }
          return new Response('', { status: 404 })
        }) as typeof fetch
      }
    )

    expect(res.fetchStatus).toBe('ok')
    expect(res.title).toBe('vercel/ai')
    expect(res.meta).toEqual({
      kind: 'github',
      ownerRepo: 'vercel/ai',
      stars: 14820,
      language: 'TypeScript'
    })
  })

  it('preserves @handle social metadata cleanly when Threads returns 403', async () => {
    const res = await fetchLinkMetadata(
      'https://www.threads.net/@dev/post/abc',
      { kind: 'social', handle: '@dev' },
      {
        lookupIp: async () => ['157.240.22.35'],
        fetchImpl: (async () => new Response('Forbidden', { status: 403 })) as typeof fetch
      }
    )
    expect(res.fetchStatus).toBe('failed')
    expect(res.meta).toEqual({ kind: 'social', handle: '@dev' })
  })

  it('enriches YouTube links with oEmbed title, channel, and stable thumbnail', async () => {
    const res = await fetchLinkMetadata(
      'https://youtu.be/dQw4w9WgXcQ',
      { kind: 'youtube', videoId: 'dQw4w9WgXcQ', channel: null },
      {
        lookupIp: async () => ['142.250.190.46'],
        fetchImpl: (async () =>
          new Response(
            JSON.stringify({ title: 'Local-First Architecture Talk', author_name: 'DevConf' }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )) as typeof fetch
      }
    )
    expect(res.fetchStatus).toBe('ok')
    expect(res.title).toBe('Local-First Architecture Talk')
    expect(res.imageUrl).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg')
    expect(res.meta).toEqual({ kind: 'youtube', videoId: 'dQw4w9WgXcQ', channel: 'DevConf' })
  })

  it('blocks private IP targets before issuing any network request', async () => {
    let called = false
    const res = await fetchLinkMetadata(
      'http://127.0.0.1:3000/secret',
      { kind: 'web' },
      {
        lookupIp: async () => ['127.0.0.1'],
        fetchImpl: (async () => {
          called = true
          return new Response('')
        }) as typeof fetch
      }
    )
    expect(called).toBe(false)
    expect(res.fetchStatus).toBe('failed')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/linkFetcher.test.ts`
Expected: FAIL — `Failed to resolve import "../src/main/metadata/linkFetcher"`.

- [ ] **Step 3: Implement `src/main/metadata/linkFetcher.ts`**

```ts
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import type { LinkSmartMeta } from '../../shared/types'

export interface LinkMetadataResult {
  title: string | null
  description: string | null
  imageUrl: string | null
  meta: LinkSmartMeta
  fetchStatus: 'ok' | 'failed'
}

export interface FetchLinkOptions {
  timeoutMs?: number
  maxBytes?: number
  lookupIp?: (hostname: string) => Promise<string[]>
  fetchImpl?: typeof fetch
}

const DEFAULT_TIMEOUT_MS = 5000
const DEFAULT_MAX_BYTES = 512 * 1024

export function isPrivateOrLoopbackIp(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^::ffff:/, '')
  const version = isIP(normalized)
  if (version === 4) {
    const [a, b] = normalized.split('.').map(Number)
    if (a === 127 || a === 10 || a === 0) return true
    if (a === 169 && b === 254) return true
    if (a === 172 && b >= 16 && b <= 31) return true
    if (a === 192 && b === 168) return true
    if (a === 100 && b >= 64 && b <= 127) return true
    return false
  }
  if (version === 6) {
    if (normalized === '::1' || normalized === '::') return true
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true
    if (
      normalized.startsWith('fe8') ||
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb')
    ) {
      return true
    }
    return false
  }
  return true
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/\s+/g, ' ')
    .trim()
}

function readMetaContent(html: string, key: string): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`, 'i')
  ]
  for (const regex of patterns) {
    const match = html.match(regex)
    if (match?.[1]) return decodeHtmlEntities(match[1])
  }
  return null
}

function sanitizeImageUrl(raw: string | null, baseUrl: string): string | null {
  if (!raw) return null
  try {
    const resolved = new URL(raw, baseUrl)
    if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') return null
    return resolved.toString()
  } catch {
    return null
  }
}

export function parseHtmlMetadata(
  html: string,
  baseUrl: string
): { title: string | null; description: string | null; imageUrl: string | null } {
  const ogTitle = readMetaContent(html, 'og:title') ?? readMetaContent(html, 'twitter:title')
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const fallbackTitle = titleMatch?.[1] ? decodeHtmlEntities(titleMatch[1]) : null
  const description =
    readMetaContent(html, 'og:description') ??
    readMetaContent(html, 'twitter:description') ??
    readMetaContent(html, 'description')
  const rawImage = readMetaContent(html, 'og:image') ?? readMetaContent(html, 'twitter:image')

  return {
    title: (ogTitle ?? fallbackTitle)?.slice(0, 240) || null,
    description: description?.slice(0, 400) || null,
    imageUrl: sanitizeImageUrl(rawImage, baseUrl)
  }
}

async function defaultLookupIp(hostname: string): Promise<string[]> {
  const records = await lookup(hostname, { all: true })
  return records.map((r) => r.address)
}

async function assertSafeHostname(
  hostname: string,
  lookupIp: (host: string) => Promise<string[]>
): Promise<boolean> {
  const lowered = hostname.toLowerCase()
  if (lowered === 'localhost' || lowered.endsWith('.local')) return false
  try {
    const ips = isIP(lowered) ? [lowered] : await lookupIp(lowered)
    return ips.length > 0 && !ips.some((ip) => isPrivateOrLoopbackIp(ip))
  } catch {
    return false
  }
}

async function readStreamCapped(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return (await response.text()).slice(0, maxBytes)
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done || !value) break
    const remaining = maxBytes - total
    if (remaining <= 0) {
      await reader.cancel()
      break
    }
    if (value.byteLength > remaining) {
      chunks.push(value.subarray(0, remaining))
      total += remaining
      await reader.cancel()
      break
    }
    chunks.push(value)
    total += value.byteLength
  }
  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(merged)
}

async function fetchWithTimeout(
  targetUrl: string,
  signal: AbortSignal,
  fetchImpl: typeof fetch,
  accept: string
): Promise<Response> {
  return fetchImpl(targetUrl, {
    method: 'GET',
    redirect: 'follow',
    signal,
    headers: {
      'User-Agent': 'KlipStash/1.0 (+local-desktop-vault)',
      Accept: accept
    }
  })
}

export async function fetchLinkMetadata(
  url: string,
  initialMeta: LinkSmartMeta,
  options: FetchLinkOptions = {}
): Promise<LinkMetadataResult> {
  const failed: LinkMetadataResult = {
    title: null,
    description: null,
    imageUrl:
      initialMeta.kind === 'youtube'
        ? `https://i.ytimg.com/vi/${initialMeta.videoId}/hqdefault.jpg`
        : null,
    meta: initialMeta,
    fetchStatus: 'failed'
  }

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return failed
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return failed

  const lookupIp = options.lookupIp ?? defaultLookupIp
  const fetchImpl = options.fetchImpl ?? fetch
  if (!(await assertSafeHostname(parsed.hostname, lookupIp))) return failed

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS)

  try {
    // Strategy 1: GitHub public repo API
    if (initialMeta.kind === 'github') {
      try {
        const apiRes = await fetchWithTimeout(
          `https://api.github.com/repos/${initialMeta.ownerRepo}`,
          controller.signal,
          fetchImpl,
          'application/vnd.github+json'
        )
        if (apiRes.ok) {
          const json = (await apiRes.json()) as {
            full_name?: string
            description?: string | null
            stargazers_count?: number
            language?: string | null
          }
          return {
            title: json.full_name ?? initialMeta.ownerRepo,
            description: json.description ?? null,
            imageUrl: null,
            meta: {
              kind: 'github',
              ownerRepo: json.full_name ?? initialMeta.ownerRepo,
              stars: typeof json.stargazers_count === 'number' ? json.stargazers_count : null,
              language: json.language ?? null
            },
            fetchStatus: 'ok'
          }
        }
      } catch {
        // Fall back to standard OG HTML fetch below
      }
    }

    // Strategy 2: YouTube oEmbed
    if (initialMeta.kind === 'youtube') {
      const thumb = `https://i.ytimg.com/vi/${initialMeta.videoId}/hqdefault.jpg`
      try {
        const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(parsed.toString())}&format=json`
        const res = await fetchWithTimeout(oembedUrl, controller.signal, fetchImpl, 'application/json')
        if (res.ok) {
          const data = (await res.json()) as { title?: string; author_name?: string }
          return {
            title: data.title ?? null,
            description: data.author_name ? `YouTube · ${data.author_name}` : null,
            imageUrl: thumb,
            meta: {
              kind: 'youtube',
              videoId: initialMeta.videoId,
              channel: data.author_name ?? null
            },
            fetchStatus: 'ok'
          }
        }
      } catch {
        return { ...failed, imageUrl: thumb }
      }
    }

    // Strategy 3: Generic OG / HTML title fetch (also used for Threads/X best-effort & GitHub rate-limit fallback)
    const response = await fetchWithTimeout(
      parsed.toString(),
      controller.signal,
      fetchImpl,
      'text/html,application/xhtml+xml'
    )
    if (!response.ok) return failed
    const contentType = response.headers.get('content-type') ?? ''
    if (!contentType.toLowerCase().includes('text/html') && !contentType.toLowerCase().includes('xhtml')) {
      return failed
    }
    const html = await readStreamCapped(response, options.maxBytes ?? DEFAULT_MAX_BYTES)
    const metaParsed = parseHtmlMetadata(html, parsed.toString())
    if (!metaParsed.title && !metaParsed.description && !metaParsed.imageUrl) return failed
    return {
      ...metaParsed,
      meta: initialMeta,
      fetchStatus: 'ok'
    }
  } catch {
    return failed
  } finally {
    clearTimeout(timeout)
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/linkFetcher.test.ts`
Expected: PASS — 6 tests passed.

- [ ] **Step 5: Commit**

```powershell
git add src/main/metadata/linkFetcher.ts tests/linkFetcher.test.ts
git commit -m "feat: implement Smart Link Fetcher for GitHub API, YouTube oEmbed, Threads fallback, and SSRF guard"
```

---

## Task 6: Brand Icon Generator, Electron Main Process, Windows, Tray, Hotkey & Validated IPC

**Files:**
- Create: `scripts/generate-icon.mjs`
- Create: `resources/icon.png` (generated cleanly via script matching `docs/brand/klipstash-logo-mark.jpg`)
- Create: `src/main/hotkey.ts`
- Create: `src/main/windows.ts`
- Create: `src/main/tray.ts`
- Create: `src/main/ipcHandlers.ts`
- Create: `src/main/index.ts`
- Create: `src/preload/index.ts`
- Create: `src/renderer/env.d.ts`

**Interfaces:**
- Consumes: `IPC`, `KlipApi`, `SqliteStore`, `NotesRepository`, `AttachmentStore`, `registerMediaProtocol`, `exportVaultBackupZip`, `importVaultBackupZip`, `fetchLinkMetadata`
- Produces: Electron main lifecycle + `window.klipApi` implementing every method of `KlipApi`

- [ ] **Step 1: Create `scripts/generate-icon.mjs` rendering exact "Clipped Card / Subtle K" logo mark and generate `resources/icon.png`**

Create `scripts/generate-icon.mjs`:
```js
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const t = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0)
  return Buffer.concat([len, t, data, crc])
}

function pointInPoly(px, py, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

function createBrandIconPng(size = 256) {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  const pad = size * 0.04
  const radius = size * 0.22

  // Normalized polygon for symmetrical 45° Muted Amber (#E09132) right clip wedge matching brandkit logo
  const amberWedge = [
    [0.50, 0.39],
    [0.58, 0.28],
    [0.72, 0.28],
    [0.57, 0.50],
    [0.72, 0.72],
    [0.58, 0.72],
    [0.50, 0.61]
  ].map(([nx, ny]) => [nx * size, ny * size])

  const inRoundedRect = (x, y, rx, ry, rw, rh, r) => {
    const cx = Math.max(rx + r, Math.min(x, rx + rw - r))
    const cy = Math.max(ry + r, Math.min(y, ry + rh - r))
    const dx = x - cx
    const dy = y - cy
    return dx * dx + dy * dy <= r * r
  }

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1)
    raw[rowStart] = 0
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4
      const insideOuter = inRoundedRect(x, y, pad, pad, size - pad * 2, size - pad * 2, radius)
      if (!insideOuter) {
        raw[idx] = 0
        raw[idx + 1] = 0
        raw[idx + 2] = 0
        raw[idx + 3] = 0
        continue
      }

      const insideInner = inRoundedRect(
        x,
        y,
        pad + 3,
        pad + 3,
        size - (pad + 3) * 2,
        size - (pad + 3) * 2,
        radius - 2
      )

      // Hairline border #2E2E35, Warm Charcoal fill #141416
      let r = insideInner ? 20 : 46
      let g = insideInner ? 20 : 46
      let b = insideInner ? 22 : 53

      // Left Warm Off-White (#E8E6E1) vertical card monolith
      if (x >= size * 0.29 && x <= size * 0.43 && y >= size * 0.28 && y <= size * 0.72) {
        r = 232
        g = 230
        b = 225
      } else if (pointInPoly(x, y, amberWedge)) {
        // Right Muted Amber (#E09132) diagonal clip wedge
        r = 224
        g = 145
        b = 50
      }

      raw[idx] = r
      raw[idx + 1] = g
      raw[idx + 2] = b
      raw[idx + 3] = 255
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

const outPath = resolve('resources/icon.png')
mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(outPath, createBrandIconPng(256))
console.log('Generated brand icon at', outPath)
```

Run: `node scripts/generate-icon.mjs`
Expected: `Generated brand icon at C:\Users\ASUS\Documents\ALIFKA\PROJECT\DesktopApp\KlipStash\resources\icon.png`

- [ ] **Step 2: Create `src/main/hotkey.ts`, `src/main/windows.ts`, and `src/main/tray.ts`**

Create `src/main/hotkey.ts`:
```ts
import { globalShortcut } from 'electron'

export class HotkeyManager {
  private currentAccelerator = ''
  private registered = false

  constructor(private readonly onTrigger: () => void) {}

  public register(accelerator: string): boolean {
    if (this.currentAccelerator) {
      globalShortcut.unregister(this.currentAccelerator)
    }
    this.currentAccelerator = accelerator
    try {
      this.registered = globalShortcut.register(accelerator, this.onTrigger)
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
```

Create `src/main/windows.ts`:
```ts
import { join } from 'node:path'
import { BrowserWindow, screen } from 'electron'
import { IPC } from '../shared/ipc'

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
    win.webContents.send(IPC.EVENT_CAPTURE_OPENED)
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
          win.webContents.send(IPC.EVENT_FOCUS_NOTE, focusNoteId)
        })
      } else {
        win.webContents.send(IPC.EVENT_FOCUS_NOTE, focusNoteId)
      }
    }
  }

  public broadcastNotesChanged(): void {
    if (this.vaultWin && !this.vaultWin.isDestroyed()) {
      this.vaultWin.webContents.send(IPC.EVENT_NOTES_CHANGED)
    }
    if (this.captureWin && !this.captureWin.isDestroyed()) {
      this.captureWin.webContents.send(IPC.EVENT_NOTES_CHANGED)
    }
  }

  public markQuitting(): void {
    this.quitting = true
  }
}
```

Create `src/main/tray.ts`:
```ts
import { app, Menu, nativeImage, Tray } from 'electron'
import type { WindowManager } from './windows'

export function createAppTray(
  iconPath: string,
  windows: WindowManager,
  hotkeyRegistered: boolean,
  hotkeyLabel: string
): Tray {
  const icon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
  const tray = new Tray(icon)

  const suffix = hotkeyRegistered
    ? `(${hotkeyLabel.replace('CommandOrControl', 'Ctrl')})`
    : '(Shortcut conflict — update in Settings)'
  tray.setToolTip(`KlipStash ${suffix}`)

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
```

- [ ] **Step 3: Create `src/main/ipcHandlers.ts`, `src/main/index.ts`, `src/preload/index.ts`, and `src/renderer/env.d.ts`**

Create `src/main/ipcHandlers.ts`:
```ts
import { app, clipboard, dialog, ipcMain, shell, type Tray } from 'electron'
import { IPC } from '../shared/ipc'
import {
  MAX_ATTACHMENTS_PER_NOTE,
  type AppSettings,
  type BackupExportResult,
  type BackupImportResult,
  type CreateNoteInput,
  type NoteAttachment,
  type NoteRecord,
  type NoteSearchFilter,
  type NoteStatus,
  type SaveDraftInput,
  type SettingsStatus,
  type StageFilesResult,
  type UpdateNoteInput
} from '../shared/types'
import type { NotesRepository } from './db/notesRepo'
import type { HotkeyManager } from './hotkey'
import { fetchLinkMetadata } from './metadata/linkFetcher'
import type { AttachmentStore } from './storage/attachments'
import { exportVaultBackupZip, importVaultBackupZip } from './storage/backup'
import type { WindowManager } from './windows'

export interface IpcDeps {
  getRepo: () => NotesRepository
  reloadStore: () => Promise<NotesRepository>
  dbFilePath: string
  userDataDir: string
  attachments: AttachmentStore
  windows: WindowManager
  hotkeys: HotkeyManager
  getTray: () => Tray | null
}

function isAllowedExternalUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function registerIpcHandlers(deps: IpcDeps): void {
  const { getRepo, reloadStore, dbFilePath, userDataDir, attachments, windows, hotkeys, getTray } = deps

  const fetchPendingLinksInBackground = (note: NoteRecord): void => {
    const pending = note.links.filter((l) => l.fetchStatus === 'pending')
    for (const link of pending) {
      void fetchLinkMetadata(link.url, link.meta).then((result) => {
        getRepo().updateLinkMetadata(link.id, result)
        windows.broadcastNotesChanged()
      })
    }
  }

  ipcMain.handle(IPC.NOTES_CREATE, (_event, input: CreateNoteInput): NoteRecord => {
    const repo = getRepo()
    const draft = repo.getDraft()
    const allowedIds = new Set(input.stagedAttachmentIds ?? [])
    const chosen = draft.attachments.filter((a) => allowedIds.has(a.id))
    const unused = draft.attachments.filter((a) => !allowedIds.has(a.id))

    const note = repo.createNote({
      body: typeof input.body === 'string' ? input.body : '',
      extraTags: Array.isArray(input.extraTags) ? input.extraTags : [],
      attachments: chosen
    })

    repo.clearDraft()
    for (const orphan of unused) {
      attachments.deleteStoredFile(orphan.storedPath)
    }

    windows.broadcastNotesChanged()
    fetchPendingLinksInBackground(note)
    return note
  })

  ipcMain.handle(IPC.NOTES_UPDATE, (_event, id: string, input: UpdateNoteInput): NoteRecord => {
    const updated = getRepo().updateNote(id, {
      body: typeof input.body === 'string' ? input.body : '',
      extraTags: Array.isArray(input.extraTags) ? input.extraTags : []
    })
    windows.broadcastNotesChanged()
    fetchPendingLinksInBackground(updated)
    return updated
  })

  ipcMain.handle(IPC.NOTES_SET_STATUS, (_event, id: string, status: NoteStatus): NoteRecord => {
    const safeStatus: NoteStatus = status === 'done' ? 'done' : 'inbox'
    const updated = getRepo().setNoteStatus(id, safeStatus)
    windows.broadcastNotesChanged()
    return updated
  })

  ipcMain.handle(IPC.NOTES_TOGGLE_PIN, (_event, id: string): NoteRecord => {
    const updated = getRepo().togglePin(id)
    windows.broadcastNotesChanged()
    return updated
  })

  ipcMain.handle(IPC.NOTES_DELETE, (_event, id: string): void => {
    const removed = getRepo().deleteNote(id)
    for (const att of removed) {
      attachments.deleteStoredFile(att.storedPath)
    }
    windows.broadcastNotesChanged()
  })

  ipcMain.handle(IPC.NOTES_LIST, (_event, filter?: NoteSearchFilter) => {
    return getRepo().listNotes(filter ?? {})
  })

  ipcMain.handle(IPC.NOTES_FACETS, () => getRepo().listFacets())

  ipcMain.handle(IPC.NOTES_FIND_DUPLICATES, (_event, urls: string[]) => {
    if (!Array.isArray(urls)) return []
    return getRepo().findDuplicateLinks(urls.filter((u): u is string => typeof u === 'string'))
  })

  ipcMain.handle(IPC.DRAFT_GET, () => getRepo().getDraft())

  ipcMain.handle(IPC.DRAFT_SAVE, (_event, input: SaveDraftInput): void => {
    getRepo().saveDraft({
      body: typeof input.body === 'string' ? input.body : '',
      extraTags: Array.isArray(input.extraTags) ? input.extraTags : [],
      attachments: Array.isArray(input.attachments) ? input.attachments : []
    })
  })

  ipcMain.handle(IPC.DRAFT_CLEAR, (): void => {
    const removed = getRepo().clearDraft()
    for (const att of removed) {
      attachments.deleteStoredFile(att.storedPath)
    }
  })

  ipcMain.handle(IPC.ATTACHMENTS_STAGE_CLIPBOARD, (): NoteAttachment | null => {
    const repo = getRepo()
    const draft = repo.getDraft()
    if (draft.attachments.length >= MAX_ATTACHMENTS_PER_NOTE) return null
    const img = clipboard.readImage()
    if (img.isEmpty()) return null
    const size = img.getSize()
    const saved = attachments.saveImageBuffer(img.toPNG(), { width: size.width, height: size.height })
    repo.saveDraft({
      body: draft.body,
      extraTags: draft.extraTags,
      attachments: [...draft.attachments, saved]
    })
    return saved
  })

  const stagePaths = (paths: string[]): StageFilesResult => {
    const repo = getRepo()
    const draft = repo.getDraft()
    const added: NoteAttachment[] = []
    const rejected: { name: string; reason: string }[] = []
    let remainingSlots = MAX_ATTACHMENTS_PER_NOTE - draft.attachments.length

    for (const filePath of paths) {
      if (remainingSlots <= 0) {
        rejected.push({ name: filePath, reason: `Maximum ${MAX_ATTACHMENTS_PER_NOTE} attachments per note` })
        continue
      }
      const res = attachments.copyLocalFile(filePath)
      if (res.ok) {
        added.push(res.attachment)
        remainingSlots -= 1
      } else {
        rejected.push({ name: filePath, reason: res.reason })
      }
    }

    if (added.length > 0) {
      repo.saveDraft({
        body: draft.body,
        extraTags: draft.extraTags,
        attachments: [...draft.attachments, ...added]
      })
    }
    return { added, rejected }
  }

  ipcMain.handle(IPC.ATTACHMENTS_STAGE_PATHS, (_event, paths: string[]): StageFilesResult => {
    if (!Array.isArray(paths)) return { added: [], rejected: [] }
    return stagePaths(paths.filter((p): p is string => typeof p === 'string'))
  })

  ipcMain.handle(IPC.ATTACHMENTS_PICK_FILES, async (): Promise<StageFilesResult> => {
    const result = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'] })
    if (result.canceled || result.filePaths.length === 0) return { added: [], rejected: [] }
    return stagePaths(result.filePaths)
  })

  ipcMain.handle(IPC.ATTACHMENTS_REMOVE_STAGED, (_event, id: string): void => {
    const repo = getRepo()
    const draft = repo.getDraft()
    const target = draft.attachments.find((a) => a.id === id)
    if (!target) return
    attachments.deleteStoredFile(target.storedPath)
    repo.saveDraft({
      body: draft.body,
      extraTags: draft.extraTags,
      attachments: draft.attachments.filter((a) => a.id !== id)
    })
  })

  ipcMain.handle(IPC.WINDOW_SET_CAPTURE_PINNED, (_event, pinned: boolean): boolean => {
    return windows.setCapturePinned(pinned)
  })

  ipcMain.handle(IPC.WINDOW_SHOW_CAPTURE, (): void => {
    windows.showCapture()
  })

  ipcMain.handle(IPC.WINDOW_HIDE_CAPTURE, (): void => {
    windows.hideCapture()
  })

  ipcMain.handle(IPC.WINDOW_OPEN_VAULT, (_event, focusNoteId?: string): void => {
    windows.openVault(typeof focusNoteId === 'string' ? focusNoteId : undefined)
  })

  ipcMain.handle(IPC.OS_OPEN_EXTERNAL, async (_event, url: string): Promise<void> => {
    if (typeof url === 'string' && isAllowedExternalUrl(url)) {
      await shell.openExternal(url)
    }
  })

  ipcMain.handle(IPC.OS_REVEAL_ATTACHMENT, (_event, storedPath: string): void => {
    const safePath = attachments.resolveSafePath(storedPath)
    if (safePath) shell.showItemInFolder(safePath)
  })

  ipcMain.handle(IPC.OS_COPY_TEXT, (_event, text: string): void => {
    if (typeof text === 'string') clipboard.writeText(text)
  })

  ipcMain.handle(IPC.OS_OPEN_DATA_FOLDER, async (): Promise<void> => {
    await shell.openPath(userDataDir)
  })

  ipcMain.handle(IPC.BACKUP_EXPORT_ZIP, async (): Promise<BackupExportResult> => {
    const stamp = new Date().toISOString().slice(0, 10)
    const res = await dialog.showSaveDialog({
      title: 'Export KlipStash Backup',
      defaultPath: `klipstash-backup-${stamp}.zip`,
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }]
    })
    if (res.canceled || !res.filePath) return { canceled: true }
    try {
      exportVaultBackupZip(dbFilePath, attachments.rootDir, res.filePath)
      return { canceled: false, filePath: res.filePath }
    } catch (err) {
      return { canceled: false, error: err instanceof Error ? err.message : 'Backup export failed' }
    }
  })

  ipcMain.handle(IPC.BACKUP_IMPORT_ZIP, async (): Promise<BackupImportResult> => {
    const res = await dialog.showOpenDialog({
      title: 'Import KlipStash Backup (.zip)',
      properties: ['openFile'],
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }]
    })
    if (res.canceled || res.filePaths.length === 0) return { canceled: true }
    try {
      importVaultBackupZip(res.filePaths[0], dbFilePath, attachments.rootDir)
      const nextRepo = await reloadStore()
      const importedNotes = nextRepo.listFacets().counts.all
      windows.broadcastNotesChanged()
      return { canceled: false, importedNotes }
    } catch (err) {
      return { canceled: false, error: err instanceof Error ? err.message : 'Backup import failed' }
    }
  })

  ipcMain.handle(IPC.SETTINGS_GET, (): SettingsStatus => {
    return {
      ...getRepo().getSettings(),
      hotkeyRegistered: hotkeys.isRegistered()
    }
  })

  ipcMain.handle(IPC.SETTINGS_UPDATE, (_event, patch: Partial<AppSettings>): SettingsStatus => {
    const repo = getRepo()
    const prev = repo.getSettings()
    if (patch.hotkey && patch.hotkey !== prev.hotkey) {
      const ok = hotkeys.register(patch.hotkey)
      if (!ok) {
        hotkeys.register(prev.hotkey)
        return {
          ...prev,
          hotkeyRegistered: hotkeys.isRegistered(),
          error: `Shortcut "${patch.hotkey}" is already in use or invalid.`
        }
      }
    }

    const updated = repo.updateSettings(patch)
    if (typeof patch.autoStart === 'boolean' && app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: updated.autoStart })
    }

    const tray = getTray()
    if (tray) {
      const suffix = hotkeys.isRegistered()
        ? `(${updated.hotkey.replace('CommandOrControl', 'Ctrl')})`
        : '(Shortcut conflict — update in Settings)'
      tray.setToolTip(`KlipStash ${suffix}`)
    }

    return { ...updated, hotkeyRegistered: hotkeys.isRegistered() }
  })
}
```

Create `src/main/index.ts`:
```ts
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

app.on('second-instance', () => {
  windows?.openVault()
})

app.whenReady().then(async () => {
  const userDataDir = app.getPath('userData')
  const dbFilePath = join(userDataDir, 'vault.db')
  sqliteStore = await SqliteStore.open(dbFilePath)
  repo = new NotesRepository(sqliteStore)
  const attachments = new AttachmentStore(join(userDataDir, 'attachments'))

  registerMediaProtocol(attachments)

  const iconPath = app.isPackaged
    ? join(process.resourcesPath, 'app.asar.unpacked', 'resources', 'icon.png')
    : join(__dirname, '../../resources/icon.png')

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
      sqliteStore?.db.close()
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

app.on('before-quit', () => {
  windows?.markQuitting()
  hotkeys?.unregisterAll()
  sqliteStore?.close()
})

app.on('window-all-closed', () => {
  // Keep resident in Windows System Tray
})
```

Create `src/preload/index.ts`:
```ts
import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { IPC, type KlipApi } from '../shared/ipc'

const klipApi: KlipApi = {
  createNote: (input) => ipcRenderer.invoke(IPC.NOTES_CREATE, input),
  updateNote: (id, input) => ipcRenderer.invoke(IPC.NOTES_UPDATE, id, input),
  setNoteStatus: (id, status) => ipcRenderer.invoke(IPC.NOTES_SET_STATUS, id, status),
  togglePin: (id) => ipcRenderer.invoke(IPC.NOTES_TOGGLE_PIN, id),
  deleteNote: (id) => ipcRenderer.invoke(IPC.NOTES_DELETE, id),
  listNotes: (filter) => ipcRenderer.invoke(IPC.NOTES_LIST, filter),
  listFacets: () => ipcRenderer.invoke(IPC.NOTES_FACETS),
  findDuplicateLinks: (urls) => ipcRenderer.invoke(IPC.NOTES_FIND_DUPLICATES, urls),
  getDraft: () => ipcRenderer.invoke(IPC.DRAFT_GET),
  saveDraft: (input) => ipcRenderer.invoke(IPC.DRAFT_SAVE, input),
  clearDraft: () => ipcRenderer.invoke(IPC.DRAFT_CLEAR),
  stageClipboardImage: () => ipcRenderer.invoke(IPC.ATTACHMENTS_STAGE_CLIPBOARD),
  stageDroppedFiles: (files) => {
    const paths = files.map((file) => webUtils.getPathForFile(file)).filter(Boolean)
    return ipcRenderer.invoke(IPC.ATTACHMENTS_STAGE_PATHS, paths)
  },
  pickFiles: () => ipcRenderer.invoke(IPC.ATTACHMENTS_PICK_FILES),
  removeStagedAttachment: (id) => ipcRenderer.invoke(IPC.ATTACHMENTS_REMOVE_STAGED, id),
  setCapturePinned: (pinned) => ipcRenderer.invoke(IPC.WINDOW_SET_CAPTURE_PINNED, pinned),
  showCapture: () => ipcRenderer.invoke(IPC.WINDOW_SHOW_CAPTURE),
  hideCapture: () => ipcRenderer.invoke(IPC.WINDOW_HIDE_CAPTURE),
  openVault: (focusNoteId) => ipcRenderer.invoke(IPC.WINDOW_OPEN_VAULT, focusNoteId),
  openExternalUrl: (url) => ipcRenderer.invoke(IPC.OS_OPEN_EXTERNAL, url),
  revealAttachment: (storedPath) => ipcRenderer.invoke(IPC.OS_REVEAL_ATTACHMENT, storedPath),
  copyText: (text) => ipcRenderer.invoke(IPC.OS_COPY_TEXT, text),
  openDataFolder: () => ipcRenderer.invoke(IPC.OS_OPEN_DATA_FOLDER),
  exportBackupZip: () => ipcRenderer.invoke(IPC.BACKUP_EXPORT_ZIP),
  importBackupZip: () => ipcRenderer.invoke(IPC.BACKUP_IMPORT_ZIP),
  getSettings: () => ipcRenderer.invoke(IPC.SETTINGS_GET),
  updateSettings: (patch) => ipcRenderer.invoke(IPC.SETTINGS_UPDATE, patch),
  onNotesChanged: (cb) => {
    const listener = (): void => cb()
    ipcRenderer.on(IPC.EVENT_NOTES_CHANGED, listener)
    return () => ipcRenderer.removeListener(IPC.EVENT_NOTES_CHANGED, listener)
  },
  onCaptureOpened: (cb) => {
    const listener = (): void => cb()
    ipcRenderer.on(IPC.EVENT_CAPTURE_OPENED, listener)
    return () => ipcRenderer.removeListener(IPC.EVENT_CAPTURE_OPENED, listener)
  },
  onFocusNote: (cb) => {
    const listener = (_event: Electron.IpcRendererEvent, noteId: string): void => cb(noteId)
    ipcRenderer.on(IPC.EVENT_FOCUS_NOTE, listener)
    return () => ipcRenderer.removeListener(IPC.EVENT_FOCUS_NOTE, listener)
  }
}

contextBridge.exposeInMainWorld('klipApi', klipApi)
```

Create `src/renderer/env.d.ts`:
```ts
/// <reference types="vite/client" />
import type { KlipApi } from '../shared/ipc'

declare global {
  interface Window {
    klipApi: KlipApi
  }
}

export {}
```

- [ ] **Step 4: Verify main & preload TypeScript compiles**

Run: `npx tsc --noEmit -p tsconfig.node.json`
Expected: Exit code `0`.

- [ ] **Step 5: Commit**

```powershell
git add scripts/generate-icon.mjs resources/icon.png src/main src/preload src/renderer/env.d.ts
git commit -m "feat: wire Electron main lifecycle, brand icon, tray, hotkey, backup IPC, and preload bridge"
```

---

## Task 7: Studio Reading Design System, Offline Fonts, BrandMark & Platform SmartLinkCard

**Files:**
- Create: `src/renderer/styles/tokens.css`
- Create: `src/renderer/styles/global.css`
- Create: `src/renderer/shared/BrandMark.tsx`
- Create: `src/renderer/shared/useTheme.ts`
- Create: `src/renderer/shared/MarkdownContent.tsx`
- Create: `src/renderer/shared/SourceBadge.tsx`
- Create: `src/renderer/shared/SmartLinkCard.tsx`

**Interfaces:**
- Consumes: `NoteLink`, `LinkSource`, `ThemeMode` from `src/shared/types.ts`, `window.klipApi`
- Produces:
  - `BrandMark({ size?: number })`
  - `useTheme(mode: ThemeMode): 'dark' | 'light'`
  - `MarkdownContent({ content, clampLines })`
  - `SourceBadge({ source, compact })`
  - `SmartLinkCard({ link, compact })`

- [ ] **Step 1: Create `src/renderer/styles/tokens.css` and `src/renderer/styles/global.css`**

Create `src/renderer/styles/tokens.css`:
```css
:root {
  /* Light Mode — Paper Sand (Eye-Comfort) */
  --bg-canvas: #f4f2ec;
  --bg-surface: #fbfbf9;
  --bg-subtle: #eae7df;
  --bg-elevated: #ffffff;
  --bg-popup-glass: rgba(251, 251, 249, 0.88);
  --border-subtle: #dfdcd2;
  --border-strong: #cbc6b8;
  --text-primary: #232220;
  --text-secondary: #65635d;
  --text-muted: #8a867e;
  --accent: #b86b11;
  --accent-bright: #e09132;
  --accent-soft: rgba(184, 107, 17, 0.12);
  --accent-text: #9a570b;
  --danger: #c43d3d;
  --danger-soft: rgba(196, 61, 61, 0.11);
  --shadow-card: 0 1px 2px rgba(35, 34, 32, 0.04), 0 6px 18px rgba(35, 34, 32, 0.03);
  --shadow-popup: 0 20px 56px rgba(20, 20, 22, 0.24);
  --font-sans: 'Plus Jakarta Sans Variable', 'Segoe UI', system-ui, -apple-system, sans-serif;
  --font-mono: 'JetBrains Mono Variable', 'Cascadia Code', Consolas, monospace;
}

[data-theme='dark'] {
  /* Dark Mode — Warm Charcoal (Studio Reading, Anti-Halation) */
  --bg-canvas: #141416;
  --bg-surface: #1c1c20;
  --bg-subtle: #242429;
  --bg-elevated: #242429;
  --bg-popup-glass: rgba(24, 24, 28, 0.86);
  --border-subtle: #2e2e35;
  --border-strong: #3f3f49;
  --text-primary: #e8e6e1;
  --text-secondary: #9f9da6;
  --text-muted: #72707a;
  --accent: #e09132;
  --accent-bright: #e8a44f;
  --accent-soft: rgba(224, 145, 50, 0.14);
  --accent-text: #ebb063;
  --danger: #e26d6d;
  --danger-soft: rgba(226, 109, 109, 0.14);
  --shadow-card: 0 1px 2px rgba(0, 0, 0, 0.34), 0 8px 24px rgba(0, 0, 0, 0.22);
  --shadow-popup: 0 24px 64px rgba(0, 0, 0, 0.62);
}
```

Create `src/renderer/styles/global.css`:
```css
@import 'tailwindcss';
@import '@fontsource-variable/plus-jakarta-sans';
@import '@fontsource-variable/jetbrains-mono';
@import './tokens.css';

html,
body,
#root {
  height: 100%;
  margin: 0;
  padding: 0;
  color: var(--text-primary);
  font-family: var(--font-sans);
  -webkit-font-smoothing: antialiased;
  overflow-x: clip;
}

body.vault-body {
  background-color: var(--bg-canvas);
}

body.capture-body {
  background-color: transparent;
}

.popup-glass {
  background-color: var(--bg-popup-glass);
  backdrop-filter: blur(22px) saturate(140%);
  -webkit-backdrop-filter: blur(22px) saturate(140%);
  box-shadow: var(--shadow-popup);
}

.drag-region {
  -webkit-app-region: drag;
}

.no-drag {
  -webkit-app-region: no-drag;
}

.font-mono-meta {
  font-family: var(--font-mono);
}

.kbd-cap {
  font-family: var(--font-mono);
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--bg-subtle);
  border: 1px solid var(--border-subtle);
  color: var(--text-secondary);
}

.masonry-grid {
  column-count: 1;
  column-gap: 16px;
}

@media (min-width: 760px) {
  .masonry-grid {
    column-count: 2;
  }
}

@media (min-width: 1180px) {
  .masonry-grid {
    column-count: 3;
  }
  .masonry-grid.drawer-open {
    column-count: 2;
  }
}

.masonry-item {
  break-inside: avoid;
  margin-bottom: 16px;
}

:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.markdown-body p {
  margin: 0 0 0.45rem 0;
}

.markdown-body p:last-child {
  margin-bottom: 0;
}

.markdown-body code {
  font-family: var(--font-mono);
  font-size: 0.84em;
  background: var(--bg-subtle);
  padding: 0.1rem 0.35rem;
  border-radius: 4px;
}

.markdown-body pre {
  font-family: var(--font-mono);
  font-size: 12px;
  background: var(--bg-subtle);
  border: 1px solid var(--border-subtle);
  padding: 0.65rem 0.75rem;
  border-radius: 8px;
  overflow-x: auto;
  margin: 0.5rem 0;
}

.markdown-body pre code {
  background: transparent;
  padding: 0;
}

.markdown-body ul,
.markdown-body ol {
  margin: 0.35rem 0;
  padding-left: 1.2rem;
}

.markdown-body a {
  color: var(--accent-text);
  text-decoration: underline;
  text-underline-offset: 2px;
  word-break: break-all;
}
```

- [ ] **Step 2: Create `BrandMark.tsx`, `useTheme.ts`, `MarkdownContent.tsx`, `SourceBadge.tsx`, and `SmartLinkCard.tsx`**

Create `src/renderer/shared/BrandMark.tsx`:
```tsx
import type { ReactElement } from 'react'

interface BrandMarkProps {
  size?: number
}

export function BrandMark({ size = 26 }: BrandMarkProps): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="60" height="60" rx="14" fill="#141416" stroke="#2E2E35" strokeWidth="2" />
      <rect x="18" y="17" width="10" height="30" rx="1.2" fill="#E8E6E1" />
      <path d="M32 25L37.5 17H46.5L36.5 32L46.5 47H37.5L32 39V25Z" fill="#E09132" />
    </svg>
  )
}
```

Create `src/renderer/shared/useTheme.ts`:
```ts
import { useEffect, useState } from 'react'
import type { ThemeMode } from '../../shared/types'

export function useTheme(mode: ThemeMode): 'dark' | 'light' {
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches
  )

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e: MediaQueryListEvent): void => setSystemDark(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const resolved: 'dark' | 'light' = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolved)
  }, [resolved])

  return resolved
}
```

Create `src/renderer/shared/MarkdownContent.tsx`:
```tsx
import type { ReactElement } from 'react'
import ReactMarkdown from 'react-markdown'

interface MarkdownContentProps {
  content: string
  clampLines?: number
}

export function MarkdownContent({ content, clampLines }: MarkdownContentProps): ReactElement {
  return (
    <div
      className="markdown-body text-[13.5px] leading-[1.6]"
      style={
        clampLines
          ? {
              display: '-webkit-box',
              WebkitLineClamp: clampLines,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden'
            }
          : undefined
      }
    >
      <ReactMarkdown
        components={{
          a: ({ href, children }) => (
            <a
              href={href}
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                if (href) void window.klipApi.openExternalUrl(href)
              }}
            >
              {children}
            </a>
          )
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
```

Create `src/renderer/shared/SourceBadge.tsx`:
```tsx
import type { ReactElement } from 'react'
import type { LinkSource } from '../../shared/types'

const SOURCE_STYLE: Record<LinkSource, { bg: string; fg: string }> = {
  GitHub: { bg: 'rgba(148, 163, 184, 0.14)', fg: 'var(--text-primary)' },
  Threads: { bg: 'var(--accent-soft)', fg: 'var(--accent-text)' },
  X: { bg: 'rgba(148, 163, 184, 0.14)', fg: 'var(--text-primary)' },
  YouTube: { bg: 'rgba(220, 38, 38, 0.13)', fg: '#d45050' },
  Reddit: { bg: 'rgba(234, 88, 12, 0.13)', fg: '#d96b27' },
  'Hacker News': { bg: 'rgba(224, 145, 50, 0.15)', fg: 'var(--accent-text)' },
  Web: { bg: 'var(--bg-subtle)', fg: 'var(--text-secondary)' }
}

interface SourceBadgeProps {
  source: LinkSource
  compact?: boolean
}

export function SourceBadge({ source, compact = false }: SourceBadgeProps): ReactElement {
  const colors = SOURCE_STYLE[source]
  return (
    <span
      className="inline-flex items-center rounded-md font-medium"
      style={{
        backgroundColor: colors.bg,
        color: colors.fg,
        fontSize: compact ? '11px' : '12px',
        padding: compact ? '2px 7px' : '3px 9px'
      }}
    >
      {source}
    </span>
  )
}
```

Create `src/renderer/shared/SmartLinkCard.tsx`:
```tsx
import type { MouseEvent, ReactElement } from 'react'
import { ExternalLink, GitBranch, Play, Star } from 'lucide-react'
import type { NoteLink } from '../../shared/types'

const LANG_COLORS: Record<string, string> = {
  TypeScript: '#3178c6',
  JavaScript: '#e0c03c',
  Rust: '#dea584',
  Python: '#4b8bbe',
  Go: '#00add8',
  Swift: '#f05138',
  Kotlin: '#7f52ff',
  C: '#888888'
}

function formatStars(count: number): string {
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`
  return String(count)
}

interface SmartLinkCardProps {
  link: NoteLink
}

export function SmartLinkCard({ link }: SmartLinkCardProps): ReactElement {
  const open = (e: MouseEvent): void => {
    e.stopPropagation()
    void window.klipApi.openExternalUrl(link.url)
  }

  // Dedicated GitHub Repo Smart Card
  if (link.meta.kind === 'github') {
    const langDot = link.meta.language ? LANG_COLORS[link.meta.language] ?? 'var(--accent)' : null
    return (
      <button
        type="button"
        onClick={open}
        className="w-full rounded-xl border p-3 text-left transition-colors"
        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold">
            <GitBranch size={13} className="shrink-0" style={{ color: 'var(--accent-text)' }} />
            <span className="truncate font-mono-meta">{link.meta.ownerRepo}</span>
          </span>
          {link.meta.stars !== null && (
            <span
              className="font-mono-meta inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' }}
            >
              <Star size={10} />
              {formatStars(link.meta.stars)}
            </span>
          )}
        </div>
        {link.description && (
          <p
            className="mt-1.5 line-clamp-2 text-[12px] leading-snug"
            style={{ color: 'var(--text-secondary)' }}
          >
            {link.description}
          </p>
        )}
        <div className="mt-2 flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <span className="flex items-center gap-1.5">
            {link.meta.language && (
              <>
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: langDot ?? 'var(--accent)' }} />
                <span>{link.meta.language}</span>
              </>
            )}
          </span>
          <ExternalLink size={12} />
        </div>
      </button>
    )
  }

  // Dedicated Threads / X Social Smart Card (resilient on login-wall fallback)
  if (link.meta.kind === 'social') {
    return (
      <button
        type="button"
        onClick={open}
        className="w-full rounded-xl border p-3 text-left transition-colors"
        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono-meta truncate text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
            {link.meta.handle ?? link.domain}
          </span>
          <span className="text-[11px]" style={{ color: 'var(--accent-text)' }}>
            {link.source}
          </span>
        </div>
        {link.title && (
          <div className="mt-1 line-clamp-2 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
            {link.title}
          </div>
        )}
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <span className="truncate font-mono-meta">{link.domain}</span>
          <ExternalLink size={12} className="shrink-0" />
        </div>
      </button>
    )
  }

  // Dedicated YouTube Smart Card
  if (link.meta.kind === 'youtube') {
    return (
      <button
        type="button"
        onClick={open}
        className="flex w-full items-center gap-2.5 overflow-hidden rounded-xl border p-2 text-left"
        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-black/30">
          {link.imageUrl && (
            <img src={link.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
          )}
          <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white">
            <Play size={14} />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-xs font-semibold">{link.title ?? 'YouTube Video'}</div>
          <div className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {link.meta.channel ?? link.domain}
          </div>
        </div>
      </button>
    )
  }

  // Generic Web OG Card
  return (
    <button
      type="button"
      onClick={open}
      className="flex w-full items-start justify-between gap-2.5 rounded-xl border p-2.5 text-left"
      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-semibold">{link.title ?? link.domain}</div>
        {link.description ? (
          <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
            {link.description}
          </p>
        ) : (
          <p className="font-mono-meta mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {link.url}
          </p>
        )}
      </div>
      {link.imageUrl ? (
        <img src={link.imageUrl} alt="" loading="lazy" className="h-12 w-16 shrink-0 rounded-lg object-cover" />
      ) : (
        <ExternalLink size={13} className="mt-0.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
      )}
    </button>
  )
}
```

- [ ] **Step 3: Commit**

```powershell
git add src/renderer/styles src/renderer/shared
git commit -m "feat: add Studio Reading theme tokens, offline fonts, BrandMark, and Platform SmartLinkCard"
```

---

## Task 8: Spotlight Frosted-Glass Quick Capture Popup UI with Live Duplicate Guard

**Files:**
- Create: `src/renderer/capture.html`
- Create: `src/renderer/capture/main.tsx`
- Create: `src/renderer/capture/QuickCaptureApp.tsx`

**Interfaces:**
- Consumes: `window.klipApi`, `extractUrls`, `mergeTags`, `normalizeTag`, `BrandMark`, `SourceBadge`, `useTheme`
- Produces: Spotlight Quick Capture popup (`capture.html`)

- [ ] **Step 1: Create `src/renderer/capture.html` and `src/renderer/capture/main.tsx`**

Create `src/renderer/capture.html`:
```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; img-src 'self' klip-media: https: data:; style-src 'self' 'unsafe-inline';"
    />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>KlipStash Quick Capture</title>
  </head>
  <body class="capture-body">
    <div id="root"></div>
    <script type="module" src="./capture/main.tsx"></script>
  </body>
</html>
```

Create `src/renderer/capture/main.tsx`:
```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/global.css'
import { QuickCaptureApp } from './QuickCaptureApp'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QuickCaptureApp />
  </StrictMode>
)
```

- [ ] **Step 2: Create `src/renderer/capture/QuickCaptureApp.tsx`**

```tsx
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type ReactElement
} from 'react'
import { AlertCircle, ArrowUpRight, FolderOpen, Paperclip, Pin, PinOff, Trash2, X } from 'lucide-react'
import { extractUrls, mergeTags, normalizeTag } from '../../shared/parsers'
import type { DuplicateLinkMatch, NoteAttachment, ThemeMode } from '../../shared/types'
import { BrandMark } from '../shared/BrandMark'
import { SourceBadge } from '../shared/SourceBadge'
import { useTheme } from '../shared/useTheme'

function formatRelativeAge(ts: number): string {
  const diffMin = Math.max(1, Math.floor((Date.now() - ts) / 60000))
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHrs = Math.floor(diffMin / 60)
  if (diffHrs < 24) return `${diffHrs}h ago`
  return `${Math.floor(diffHrs / 24)}d ago`
}

export function QuickCaptureApp(): ReactElement {
  const [body, setBody] = useState('')
  const [extraTags, setExtraTags] = useState<string[]>([])
  const [tagInput, setTagInput] = useState('')
  const [attachments, setAttachments] = useState<NoteAttachment[]>([])
  const [duplicates, setDuplicates] = useState<DuplicateLinkMatch[]>([])
  const [pinned, setPinned] = useState(false)
  const [themeMode, setThemeMode] = useState<ThemeMode>('system')
  const [dragging, setDragging] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const hydratedRef = useRef(false)

  useTheme(themeMode)

  const loadInitialState = useCallback(async () => {
    const [draft, settings] = await Promise.all([
      window.klipApi.getDraft(),
      window.klipApi.getSettings()
    ])
    setBody(draft.body)
    setExtraTags(draft.extraTags)
    setAttachments(draft.attachments)
    setThemeMode(settings.theme)
    hydratedRef.current = true
    requestAnimationFrame(() => textareaRef.current?.focus())
  }, [])

  useEffect(() => {
    void loadInitialState()
    return window.klipApi.onCaptureOpened(() => {
      void loadInitialState()
    })
  }, [loadInitialState])

  // Auto-save unfinished draft on edit
  useEffect(() => {
    if (!hydratedRef.current) return
    const timer = window.setTimeout(() => {
      void window.klipApi.saveDraft({ body, extraTags, attachments })
    }, 180)
    return () => window.clearTimeout(timer)
  }, [body, extraTags, attachments])

  const detectedLinks = useMemo(() => extractUrls(body), [body])
  const allTags = useMemo(() => mergeTags(body, extraTags), [body, extraTags])

  // Live duplicate-link check inside popup
  useEffect(() => {
    if (detectedLinks.length === 0) {
      setDuplicates([])
      return
    }
    const timer = window.setTimeout(() => {
      void window.klipApi
        .findDuplicateLinks(detectedLinks.map((l) => l.url))
        .then(setDuplicates)
    }, 160)
    return () => window.clearTimeout(timer)
  }, [detectedLinks])

  const flashStatus = (msg: string): void => {
    setStatusMessage(msg)
    window.setTimeout(() => setStatusMessage((cur) => (cur === msg ? null : cur)), 3200)
  }

  const handleSave = async (): Promise<void> => {
    if (saving) return
    if (!body.trim() && attachments.length === 0) {
      flashStatus('Add a note, link, or screenshot first')
      return
    }
    setSaving(true)
    try {
      await window.klipApi.createNote({
        body,
        extraTags,
        stagedAttachmentIds: attachments.map((a) => a.id)
      })
      setBody('')
      setExtraTags([])
      setTagInput('')
      setAttachments([])
      setDuplicates([])
      await window.klipApi.hideCapture()
    } finally {
      setSaving(false)
    }
  }

  const handleClear = async (): Promise<void> => {
    await window.klipApi.clearDraft()
    setBody('')
    setExtraTags([])
    setTagInput('')
    setAttachments([])
    setDuplicates([])
    textareaRef.current?.focus()
  }

  const handleTogglePin = async (): Promise<void> => {
    const next = await window.klipApi.setCapturePinned(!pinned)
    setPinned(next)
  }

  const handlePaste = async (e: ClipboardEvent<HTMLTextAreaElement>): Promise<void> => {
    const hasImageItem = Array.from(e.clipboardData.items).some((item) =>
      item.type.startsWith('image/')
    )
    if (!hasImageItem) return
    e.preventDefault()
    const staged = await window.klipApi.stageClipboardImage()
    if (staged) {
      setAttachments((prev) => [...prev, staged])
    } else {
      flashStatus('Maximum 10 attachments per note reached')
    }
  }

  const handleDrop = async (e: DragEvent<HTMLDivElement>): Promise<void> => {
    e.preventDefault()
    setDragging(false)
    const dropped = Array.from(e.dataTransfer.files)
    if (dropped.length === 0) return
    const result = await window.klipApi.stageDroppedFiles(dropped)
    if (result.added.length > 0) setAttachments((prev) => [...prev, ...result.added])
    if (result.rejected.length > 0) flashStatus(result.rejected[0].reason)
  }

  const handlePickFiles = async (): Promise<void> => {
    const result = await window.klipApi.pickFiles()
    if (result.added.length > 0) setAttachments((prev) => [...prev, ...result.added])
    if (result.rejected.length > 0) flashStatus(result.rejected[0].reason)
  }

  const handleRemoveAttachment = async (id: string): Promise<void> => {
    await window.klipApi.removeStagedAttachment(id)
    setAttachments((prev) => prev.filter((a) => a.id !== id))
  }

  const handleAddTag = (): void => {
    const normalized = normalizeTag(tagInput)
    if (normalized && !extraTags.includes(normalized)) {
      setExtraTags((prev) => [...prev, normalized])
    }
    setTagInput('')
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      void handleSave()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      void window.klipApi.hideCapture()
    }
  }

  return (
    <div
      onKeyDown={handleKeyDown}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => void handleDrop(e)}
      className="popup-glass flex h-full flex-col overflow-hidden rounded-2xl border"
      style={{
        borderColor: dragging ? 'var(--accent)' : 'var(--border-strong)'
      }}
    >
      {/* Top Drag Header */}
      <div
        className="drag-region flex items-center justify-between border-b px-3.5 py-2.5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <BrandMark size={19} />
          <span className="text-xs font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Quick Capture
          </span>
          {detectedLinks.slice(0, 3).map((l) => (
            <SourceBadge key={l.normalizedUrl} source={l.source} compact />
          ))}
        </div>

        <div className="no-drag flex items-center gap-1">
          <button
            type="button"
            onClick={() => void handleTogglePin()}
            title={pinned ? 'Unpin (auto-hide on blur)' : 'Pin always-on-top'}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors"
            style={{
              backgroundColor: pinned ? 'var(--accent-soft)' : 'transparent',
              color: pinned ? 'var(--accent-text)' : 'var(--text-secondary)'
            }}
          >
            {pinned ? <Pin size={13} /> : <PinOff size={13} />}
            {pinned ? 'Pinned' : 'Pin'}
          </button>
          <button
            type="button"
            onClick={() => void window.klipApi.openVault()}
            title="Open Vault"
            className="rounded-md p-1.5"
            style={{ color: 'var(--text-secondary)' }}
          >
            <FolderOpen size={14} />
          </button>
          <button
            type="button"
            onClick={() => void window.klipApi.hideCapture()}
            title="Hide (Esc)"
            className="rounded-md p-1.5"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Live Duplicate Link Guard Banner */}
      {duplicates.length > 0 && (
        <div
          className="flex items-center justify-between gap-2 border-b px-4 py-2 text-xs"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--accent-text)'
          }}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <AlertCircle size={13} className="shrink-0" />
            <span className="truncate">
              Already saved {formatRelativeAge(duplicates[0].createdAt)} — keep typing to save new, or view existing.
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              void window.klipApi.openVault(duplicates[0].noteId)
              void window.klipApi.hideCapture()
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 font-semibold underline"
          >
            Open Existing
            <ArrowUpRight size={12} />
          </button>
        </div>
      )}

      {/* Main Editor */}
      <div className="flex flex-1 flex-col overflow-y-auto px-4 pt-3 pb-2">
        <textarea
          ref={textareaRef}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onPaste={(e) => void handlePaste(e)}
          placeholder="Paste a GitHub repo, Threads link, snippet, #tag, or Ctrl+V screenshot..."
          className="min-h-[120px] flex-1 resize-none border-0 bg-transparent text-[14px] leading-relaxed outline-none"
          style={{ color: 'var(--text-primary)' }}
        />

        {attachments.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-2 rounded-lg border px-2 py-1.5"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
              >
                {att.kind === 'image' ? (
                  <img
                    src={`klip-media://${att.storedPath}`}
                    alt={att.originalName}
                    className="h-11 w-14 rounded object-cover"
                  />
                ) : (
                  <Paperclip size={14} style={{ color: 'var(--text-secondary)' }} />
                )}
                <span className="max-w-[140px] truncate text-xs">{att.originalName}</span>
                <button
                  type="button"
                  onClick={() => void handleRemoveAttachment(att.id)}
                  className="rounded p-0.5"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label={`Remove ${att.originalName}`}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {allTags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
            >
              #{tag}
              {extraTags.includes(tag) && (
                <button
                  type="button"
                  onClick={() => setExtraTags((prev) => prev.filter((t) => t !== tag))}
                  aria-label={`Remove tag ${tag}`}
                >
                  <X size={10} />
                </button>
              )}
            </span>
          ))}
          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault()
                handleAddTag()
              }
            }}
            placeholder="+ tag"
            className="w-24 bg-transparent text-xs outline-none"
            style={{ color: 'var(--text-secondary)' }}
          />
        </div>
      </div>

      {/* Footer Actions */}
      <div
        className="flex items-center justify-between border-t px-3.5 py-2.5"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(0,0,0,0.06)' }}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handlePickFiles()}
            className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)'
            }}
          >
            <Paperclip size={13} />
            Attach
          </button>
          {(body.trim().length > 0 || attachments.length > 0) && (
            <button
              type="button"
              onClick={() => void handleClear()}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              <Trash2 size={12} />
              Clear
            </button>
          )}
          {statusMessage && (
            <span className="text-xs font-medium" style={{ color: 'var(--danger)' }}>
              {statusMessage}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden items-center gap-1 text-[11px] sm:inline-flex" style={{ color: 'var(--text-muted)' }}>
            <kbd className="kbd-cap">Esc</kbd> Hide
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#141416] transition-opacity disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent-bright)' }}
          >
            Save
            <kbd className="rounded bg-black/15 px-1.5 py-0.5 font-mono text-[10px]">Ctrl+↵</kbd>
          </button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Commit**

```powershell
git add src/renderer/capture.html src/renderer/capture
git commit -m "feat: build frosted-glass Spotlight Quick Capture popup with live duplicate guard"
```

---

## Task 9: Vault Top Command Bar, Collapsible Slim Left Rail (`210px`) & Smart-Clamp Masonry `NoteCard`

**Files:**
- Create: `src/renderer/index.html`
- Create: `src/renderer/vault/main.tsx`
- Create: `src/renderer/vault/TopCommandBar.tsx`
- Create: `src/renderer/vault/LeftRail.tsx`
- Create: `src/renderer/vault/NoteCard.tsx`

**Interfaces:**
- Consumes: `NoteRecord`, `NoteSearchFilter`, `VaultFacets`, `LinkSource`, `BrandMark`, `MarkdownContent`, `SourceBadge`, `SmartLinkCard`
- Produces:
  - `TopCommandBar` (sticky search bar with `Ctrl+K`, rail collapse toggle, `+ Capture`, theme toggle, Settings button)
  - `LeftRail` (collapsible `210px` rail with `Inbox`/`All`/`Done`/`Pinned` counters, auto-detected `Sources`, top `#tags`)
  - `NoteCard` (Smart Clamp: max 1 hero image + `+N images`, 6-line clamped Markdown, max 2 `SmartLinkCard` + `+N more links`, file chips, hover quick actions: `Mark Done`, 1-click `Copy`, `Pin`, `Delete`)

- [ ] **Step 1: Create `src/renderer/index.html` and `src/renderer/vault/main.tsx`**

Create `src/renderer/index.html`:
```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; img-src 'self' klip-media: https: data:; style-src 'self' 'unsafe-inline';"
    />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>KlipStash</title>
  </head>
  <body class="vault-body">
    <div id="root"></div>
    <script type="module" src="./vault/main.tsx"></script>
  </body>
</html>
```

Create `src/renderer/vault/main.tsx`:
```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/global.css'
import { VaultApp } from './VaultApp'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <VaultApp />
  </StrictMode>
)
```

- [ ] **Step 2: Create `src/renderer/vault/TopCommandBar.tsx` and `src/renderer/vault/LeftRail.tsx`**

Create `src/renderer/vault/TopCommandBar.tsx`:
```tsx
import { useEffect, useRef, type ReactElement } from 'react'
import { Moon, PanelLeft, Plus, Search, Settings, Sun, X } from 'lucide-react'
import { BrandMark } from '../shared/BrandMark'

interface TopCommandBarProps {
  query: string
  railOpen: boolean
  resolvedTheme: 'dark' | 'light'
  hotkeyLabel: string
  hotkeyConflict: boolean
  onQueryChange: (q: string) => void
  onToggleRail: () => void
  onToggleTheme: () => void
  onOpenSettings: () => void
  onQuickCapture: () => void
}

export function TopCommandBar({
  query,
  railOpen,
  resolvedTheme,
  hotkeyLabel,
  hotkeyConflict,
  onQueryChange,
  onToggleRail,
  onToggleTheme,
  onOpenSettings,
  onQuickCapture
}: TopCommandBarProps): ReactElement {
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <header
      className="flex h-14 shrink-0 items-center gap-3 border-b px-4"
      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleRail}
          title={railOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          className="rounded-lg p-1.5"
          style={{ color: 'var(--text-secondary)' }}
        >
          <PanelLeft size={16} />
        </button>
        <BrandMark size={24} />
        <span className="text-sm font-bold tracking-tight">KlipStash</span>
      </div>

      <div
        className="mx-auto flex w-full max-w-xl items-center gap-2 rounded-xl border px-3.5 py-1.5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <Search size={14} style={{ color: 'var(--text-muted)' }} />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search notes, GitHub repos, @handles, files, or #tags..."
          className="w-full bg-transparent text-[13.5px] outline-none"
          style={{ color: 'var(--text-primary)' }}
        />
        {query ? (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="Clear search"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={14} />
          </button>
        ) : (
          <kbd className="kbd-cap">Ctrl+K</kbd>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onQuickCapture}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#141416]"
          style={{ backgroundColor: 'var(--accent-bright)' }}
        >
          <Plus size={14} />
          Capture
        </button>
        <button
          type="button"
          onClick={onToggleTheme}
          title="Switch Light / Dark theme"
          className="rounded-lg border p-1.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)'
          }}
        >
          {resolvedTheme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          title={`Settings (${hotkeyLabel.replace('CommandOrControl', 'Ctrl')})`}
          className="relative rounded-lg border p-1.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: hotkeyConflict ? 'var(--danger)' : 'var(--border-subtle)',
            color: hotkeyConflict ? 'var(--danger)' : 'var(--text-secondary)'
          }}
        >
          <Settings size={15} />
          {hotkeyConflict && (
            <span
              className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full"
              style={{ backgroundColor: 'var(--danger)' }}
            />
          )}
        </button>
      </div>
    </header>
  )
}
```

Create `src/renderer/vault/LeftRail.tsx`:
```tsx
import type { ReactElement } from 'react'
import { Archive, CheckCircle2, Globe, Hash, Inbox, Pin } from 'lucide-react'
import type { LinkSource, NoteSearchFilter, VaultFacets } from '../../shared/types'

interface LeftRailProps {
  open: boolean
  filter: NoteSearchFilter
  facets: VaultFacets
  onFilterChange: (patch: Partial<NoteSearchFilter>) => void
}

export function LeftRail({ open, filter, facets, onFilterChange }: LeftRailProps): ReactElement | null {
  if (!open) return null

  const activeView = filter.view ?? 'inbox'

  const views: {
    id: NonNullable<NoteSearchFilter['view']>
    label: string
    count: number
    icon: ReactElement
  }[] = [
    { id: 'inbox', label: 'Inbox', count: facets.counts.inbox, icon: <Inbox size={14} /> },
    { id: 'all', label: 'All Notes', count: facets.counts.all, icon: <Archive size={14} /> },
    { id: 'done', label: 'Done', count: facets.counts.done, icon: <CheckCircle2 size={14} /> },
    { id: 'pinned', label: 'Pinned', count: facets.counts.pinned, icon: <Pin size={14} /> }
  ]

  return (
    <aside
      className="flex w-[210px] shrink-0 flex-col overflow-y-auto border-r px-3 py-4"
      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
    >
      <nav className="flex flex-col gap-0.5">
        {views.map((item) => {
          const active = activeView === item.id && !filter.source && !filter.tag
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onFilterChange({ view: item.id, source: null, tag: null })}
              className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                color: active ? 'var(--accent-text)' : 'var(--text-secondary)'
              }}
            >
              <span className="flex items-center gap-2">
                {item.icon}
                {item.label}
              </span>
              <span className="font-mono-meta text-[11px] opacity-75">{item.count}</span>
            </button>
          )
        })}
      </nav>

      {facets.sources.length > 0 && (
        <div className="mt-5">
          <div className="px-2.5 pb-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            Sources
          </div>
          <div className="flex flex-col gap-0.5">
            {facets.sources.map(({ source, count }) => {
              const active = filter.source === source
              return (
                <button
                  key={source}
                  type="button"
                  onClick={() =>
                    onFilterChange({
                      view: active ? activeView : 'all',
                      source: active ? null : (source as LinkSource)
                    })
                  }
                  className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--bg-subtle)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)'
                  }}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Globe size={12} style={{ color: 'var(--text-muted)' }} />
                    {source}
                  </span>
                  <span className="font-mono-meta text-[11px] opacity-65">{count}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {facets.tags.length > 0 && (
        <div className="mt-5">
          <div className="px-2.5 pb-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            Tags
          </div>
          <div className="flex flex-col gap-0.5">
            {facets.tags.slice(0, 14).map(({ tag, count }) => {
              const active = filter.tag === tag
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    onFilterChange({
                      view: active ? activeView : 'all',
                      tag: active ? null : tag
                    })
                  }
                  className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--bg-subtle)' : 'transparent',
                    color: active ? 'var(--accent-text)' : 'var(--text-secondary)'
                  }}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Hash size={12} style={{ color: 'var(--text-muted)' }} />
                    {tag}
                  </span>
                  <span className="font-mono-meta text-[11px] opacity-65">{count}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </aside>
  )
}
```

- [ ] **Step 3: Create `src/renderer/vault/NoteCard.tsx`**

```tsx
import { useState, type MouseEvent, type ReactElement } from 'react'
import { Check, CheckCircle2, Copy, FileText, Inbox, Pin, Trash2 } from 'lucide-react'
import type { NoteRecord, NoteStatus } from '../../shared/types'
import { MarkdownContent } from '../shared/MarkdownContent'
import { SmartLinkCard } from '../shared/SmartLinkCard'
import { SourceBadge } from '../shared/SourceBadge'

interface NoteCardProps {
  note: NoteRecord
  selected: boolean
  onSelect: (note: NoteRecord) => void
  onSetStatus: (id: string, status: NoteStatus) => void
  onTogglePin: (id: string) => void
  onDelete: (note: NoteRecord) => void
  onFilterTag: (tag: string) => void
}

function formatShortDate(ts: number): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(ts)
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function NoteCard({
  note,
  selected,
  onSelect,
  onSetStatus,
  onTogglePin,
  onDelete,
  onFilterTag
}: NoteCardProps): ReactElement {
  const [copied, setCopied] = useState(false)

  const images = note.attachments.filter((a) => a.kind === 'image')
  const files = note.attachments.filter((a) => a.kind === 'file')
  const visibleLinks = note.links.slice(0, 2)
  const hiddenLinksCount = Math.max(0, note.links.length - visibleLinks.length)

  const handleQuickCopy = (e: MouseEvent): void => {
    e.stopPropagation()
    const payload = note.links[0]?.url ?? note.body
    if (!payload) return
    void window.klipApi.copyText(payload)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <article
      onClick={() => onSelect(note)}
      className="masonry-item group cursor-pointer overflow-hidden rounded-2xl border transition-colors"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: selected
          ? 'var(--accent)'
          : note.pinned
            ? 'var(--border-strong)'
            : 'var(--border-subtle)',
        boxShadow: 'var(--shadow-card)'
      }}
    >
      {/* Smart Clamp: Max 1 hero image + "+N images" badge */}
      {images.length > 0 && (
        <div className="relative overflow-hidden border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <img
            src={`klip-media://${images[0].storedPath}`}
            alt={images[0].originalName}
            loading="lazy"
            className="max-h-64 w-full object-cover"
          />
          {images.length > 1 && (
            <span className="font-mono-meta absolute right-2 bottom-2 rounded-md bg-black/75 px-2 py-0.5 text-[11px] text-[#E8E6E1]">
              +{images.length - 1} images
            </span>
          )}
        </div>
      )}

      <div className="p-4">
        {/* Header: Sources + Pin + Hover Quick Actions */}
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {note.pinned && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' }}
              >
                <Pin size={10} />
                Pinned
              </span>
            )}
            {note.links.slice(0, 2).map((link) => (
              <SourceBadge key={link.id} source={link.source} compact />
            ))}
          </div>

          <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onSetStatus(note.id, note.status === 'inbox' ? 'done' : 'inbox')
              }}
              title={note.status === 'inbox' ? 'Mark Done' : 'Move to Inbox'}
              className="rounded-md p-1"
              style={{ color: note.status === 'done' ? 'var(--accent-text)' : 'var(--text-muted)' }}
            >
              {note.status === 'inbox' ? <CheckCircle2 size={14} /> : <Inbox size={14} />}
            </button>
            <button
              type="button"
              onClick={handleQuickCopy}
              title="Copy primary link or text"
              className="rounded-md p-1"
              style={{ color: copied ? 'var(--accent-text)' : 'var(--text-muted)' }}
            >
              {copied ? <Check size={14} /> : <Copy size={13} />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onTogglePin(note.id)
              }}
              title={note.pinned ? 'Unpin' : 'Pin'}
              className="rounded-md p-1"
              style={{ color: note.pinned ? 'var(--accent-text)' : 'var(--text-muted)' }}
            >
              <Pin size={13} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onDelete(note)
              }}
              title="Delete"
              className="rounded-md p-1"
              style={{ color: 'var(--text-muted)' }}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        {/* Smart Clamp: 6 lines Markdown preview */}
        {note.body && <MarkdownContent content={note.body} clampLines={6} />}

        {/* Smart Clamp: Max 2 SmartLinkCards + "+N more links" */}
        {visibleLinks.length > 0 && (
          <div className="mt-3 flex flex-col gap-2">
            {visibleLinks.map((link) => (
              <SmartLinkCard key={link.id} link={link} />
            ))}
            {hiddenLinksCount > 0 && (
              <span className="font-mono-meta text-[11px]" style={{ color: 'var(--text-muted)' }}>
                +{hiddenLinksCount} more link{hiddenLinksCount > 1 ? 's' : ''}
              </span>
            )}
          </div>
        )}

        {/* File Chips */}
        {files.length > 0 && (
          <div className="mt-2.5 flex flex-col gap-1.5">
            {files.slice(0, 2).map((file) => (
              <button
                key={file.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  void window.klipApi.revealAttachment(file.storedPath)
                }}
                className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <FileText size={13} className="shrink-0" style={{ color: 'var(--text-secondary)' }} />
                  <span className="truncate font-medium">{file.originalName}</span>
                </span>
                <span className="font-mono-meta shrink-0 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {formatBytes(file.sizeBytes)}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Footer: Tags + Monospace Timestamp */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1">
            {note.tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onFilterTag(tag)
                }}
                className="rounded-md px-1.5 py-0.5 text-[11px]"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
              >
                #{tag}
              </button>
            ))}
          </div>
          <span className="font-mono-meta text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {formatShortDate(note.createdAt)}
          </span>
        </div>
      </div>
    </article>
  )
}
```

- [ ] **Step 4: Commit**

```powershell
git add src/renderer/index.html src/renderer/vault/main.tsx src/renderer/vault/TopCommandBar.tsx src/renderer/vault/LeftRail.tsx src/renderer/vault/NoteCard.tsx
git commit -m "feat: build Vault TopCommandBar, collapsible 210px LeftRail, and Smart-Clamp NoteCard"
```

---

## Task 10: Slide-Over Right Drawer (`480px`), Settings Modal (`.zip` Backup) & `VaultApp` Assembly

**Files:**
- Create: `src/renderer/vault/NoteDetailDrawer.tsx`
- Create: `src/renderer/vault/SettingsModal.tsx`
- Create: `src/renderer/vault/VaultApp.tsx`

**Interfaces:**
- Consumes: `TopCommandBar`, `LeftRail`, `NoteCard`, `MarkdownContent`, `SmartLinkCard`, `SourceBadge`, `useTheme`, `window.klipApi`
- Produces: Complete Vault application (`VaultApp`) supporting side-by-side Masonry + `480px` Slide-Over Drawer, `onFocusNote` from duplicate guard, Lightbox, 5-second Undo Delete, and `.zip` Backup/Import

- [ ] **Step 1: Create `src/renderer/vault/NoteDetailDrawer.tsx`**

```tsx
import { useState, type ReactElement } from 'react'
import { Check, CheckCircle2, Copy, FileText, Inbox, Pin, Save, Trash2, X } from 'lucide-react'
import type { NoteRecord, NoteStatus } from '../../shared/types'
import { MarkdownContent } from '../shared/MarkdownContent'
import { SmartLinkCard } from '../shared/SmartLinkCard'
import { SourceBadge } from '../shared/SourceBadge'

interface NoteDetailDrawerProps {
  note: NoteRecord
  onClose: () => void
  onSaveEdit: (id: string, body: string, extraTags: string[]) => Promise<void>
  onSetStatus: (id: string, status: NoteStatus) => void
  onTogglePin: (id: string) => void
  onDelete: (note: NoteRecord) => void
}

export function NoteDetailDrawer({
  note,
  onClose,
  onSaveEdit,
  onSetStatus,
  onTogglePin,
  onDelete
}: NoteDetailDrawerProps): ReactElement {
  const [editing, setEditing] = useState(false)
  const [body, setBody] = useState(note.body)
  const [tagsText, setTagsText] = useState(note.tags.join(', '))
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)

  const handleSave = async (): Promise<void> => {
    setSaving(true)
    try {
      const extraTags = tagsText
        .split(/[,\s]+/)
        .map((t) => t.trim())
        .filter(Boolean)
      await onSaveEdit(note.id, body, extraTags)
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  const handleCopy = (): void => {
    void window.klipApi.copyText(note.body || note.links[0]?.url || '')
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  const images = note.attachments.filter((a) => a.kind === 'image')
  const files = note.attachments.filter((a) => a.kind === 'file')

  return (
    <>
      <aside
        className="flex h-full w-[480px] shrink-0 flex-col border-l"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Drawer Header Actions */}
        <div
          className="flex items-center justify-between gap-2 border-b px-5 py-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSetStatus(note.id, note.status === 'inbox' ? 'done' : 'inbox')}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium"
              style={{
                backgroundColor: note.status === 'done' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                color: note.status === 'done' ? 'var(--accent-text)' : 'var(--text-primary)'
              }}
            >
              {note.status === 'inbox' ? <CheckCircle2 size={13} /> : <Inbox size={13} />}
              {note.status === 'inbox' ? 'Mark Done' : 'Back to Inbox'}
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onTogglePin(note.id)}
              title={note.pinned ? 'Unpin' : 'Pin'}
              className="rounded-lg p-1.5"
              style={{ color: note.pinned ? 'var(--accent-text)' : 'var(--text-muted)' }}
            >
              <Pin size={14} />
            </button>
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="rounded-lg px-2.5 py-1 text-xs font-medium"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
            >
              {editing ? 'Cancel' : 'Edit'}
            </button>
            <button
              type="button"
              onClick={() => {
                onDelete(note)
                onClose()
              }}
              title="Delete note"
              className="rounded-lg p-1.5"
              style={{ color: 'var(--danger)' }}
            >
              <Trash2 size={14} />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close drawer"
              className="rounded-lg p-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {note.links.map((l) => (
                <SourceBadge key={l.id} source={l.source} compact />
              ))}
            </div>
            <span className="font-mono-meta text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(
                note.createdAt
              )}
            </span>
          </div>

          {editing ? (
            <div className="flex flex-col gap-3">
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={10}
                className="w-full rounded-xl border p-3 text-sm leading-relaxed outline-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)'
                }}
              />
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Tags separated by comma (e.g. ai, github, research)"
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)'
                }}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-[#141416]"
                  style={{ backgroundColor: 'var(--accent-bright)' }}
                >
                  <Save size={13} />
                  Save Changes
                </button>
              </div>
            </div>
          ) : (
            <MarkdownContent content={note.body} />
          )}

          {note.tags.length > 0 && !editing && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {note.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-md px-2 py-0.5 text-xs"
                  style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {/* Full Link Cards */}
          {note.links.length > 0 && (
            <div className="mt-5 flex flex-col gap-2.5">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                Links ({note.links.length})
              </div>
              {note.links.map((link) => (
                <SmartLinkCard key={link.id} link={link} />
              ))}
            </div>
          )}

          {/* Full Images Gallery */}
          {images.length > 0 && (
            <div className="mt-5">
              <div className="mb-2 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                Images ({images.length})
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {images.map((img) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setLightboxSrc(`klip-media://${img.storedPath}`)}
                    className="overflow-hidden rounded-xl border"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <img
                      src={`klip-media://${img.storedPath}`}
                      alt={img.originalName}
                      className="h-36 w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Local Files */}
          {files.length > 0 && (
            <div className="mt-5 flex flex-col gap-2">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                Attachments ({files.length})
              </div>
              {files.map((file) => (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => void window.klipApi.revealAttachment(file.storedPath)}
                  className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <span className="flex min-w-0 items-center gap-2 font-medium">
                    <FileText size={14} className="shrink-0" />
                    <span className="truncate">{file.originalName}</span>
                  </span>
                  <span className="shrink-0 text-[11px]" style={{ color: 'var(--accent-text)' }}>
                    Show in Explorer
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* Fullscreen Image Lightbox */}
      {lightboxSrc && (
        <div
          onClick={() => setLightboxSrc(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-6"
        >
          <img
            src={lightboxSrc}
            alt="Full preview"
            className="max-h-full max-w-full rounded-xl object-contain"
          />
        </div>
      )}
    </>
  )
}
```

- [ ] **Step 2: Create `src/renderer/vault/SettingsModal.tsx`**

```tsx
import { useState, type KeyboardEvent, type ReactElement } from 'react'
import { AlertTriangle, Check, Download, FolderOpen, Upload, X } from 'lucide-react'
import type { AppSettings, SettingsStatus, ThemeMode } from '../../shared/types'

interface SettingsModalProps {
  settings: SettingsStatus
  onClose: () => void
  onUpdate: (patch: Partial<AppSettings>) => Promise<SettingsStatus>
}

function eventToAccelerator(e: KeyboardEvent<HTMLInputElement>): string | null {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return null
  const mods: string[] = []
  if (e.ctrlKey || e.metaKey) mods.push('CommandOrControl')
  if (e.altKey) mods.push('Alt')
  if (e.shiftKey) mods.push('Shift')
  if (mods.length === 0) return null
  const keyName = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key
  return [...mods, keyName].join('+')
}

export function SettingsModal({
  settings,
  onClose,
  onUpdate
}: SettingsModalProps): ReactElement {
  const [hotkeyInput, setHotkeyInput] = useState(settings.hotkey)
  const [hotkeyMsg, setHotkeyMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const handleSaveHotkey = async (): Promise<void> => {
    const res = await onUpdate({ hotkey: hotkeyInput })
    if (res.error) {
      setHotkeyMsg({ ok: false, text: res.error })
    } else {
      setHotkeyMsg({ ok: true, text: `Active shortcut: ${res.hotkey.replace('CommandOrControl', 'Ctrl')}` })
    }
  }

  const handleExport = async (): Promise<void> => {
    const res = await window.klipApi.exportBackupZip()
    if (res.canceled) return
    if (res.error) {
      setBackupMsg({ ok: false, text: res.error })
    } else {
      setBackupMsg({ ok: true, text: `Backup exported to ${res.filePath}` })
    }
  }

  const handleImport = async (): Promise<void> => {
    const res = await window.klipApi.importBackupZip()
    if (res.canceled) return
    if (res.error) {
      setBackupMsg({ ok: false, text: res.error })
    } else {
      setBackupMsg({ ok: true, text: `Restored ${res.importedNotes ?? 0} notes from backup.` })
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border p-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-popup)'
        }}
      >
        <div className="flex items-center justify-between pb-3">
          <h2 className="text-sm font-bold">Settings</h2>
          <button type="button" onClick={onClose} style={{ color: 'var(--text-muted)' }}>
            <X size={16} />
          </button>
        </div>

        {/* Global Hotkey */}
        <div className="mt-2">
          <label className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Global Quick Capture Shortcut
          </label>
          <p className="mt-0.5 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            Focus the field below and press a new key combination.
          </p>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              readOnly
              value={hotkeyInput.replace('CommandOrControl', 'Ctrl')}
              onKeyDown={(e) => {
                e.preventDefault()
                const accel = eventToAccelerator(e)
                if (accel) setHotkeyInput(accel)
              }}
              className="font-mono-meta flex-1 rounded-xl border px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)'
              }}
            />
            <button
              type="button"
              onClick={() => void handleSaveHotkey()}
              className="rounded-xl px-3.5 py-2 text-xs font-semibold text-[#141416]"
              style={{ backgroundColor: 'var(--accent-bright)' }}
            >
              Apply
            </button>
          </div>
          {!settings.hotkeyRegistered && !hotkeyMsg && (
            <p className="mt-1.5 flex items-center gap-1 text-xs" style={{ color: 'var(--danger)' }}>
              <AlertTriangle size={13} />
              Current shortcut conflicts with another Windows app.
            </p>
          )}
          {hotkeyMsg && (
            <p
              className="mt-1.5 flex items-center gap-1 text-xs"
              style={{ color: hotkeyMsg.ok ? 'var(--accent-text)' : 'var(--danger)' }}
            >
              {hotkeyMsg.ok ? <Check size={13} /> : <AlertTriangle size={13} />}
              {hotkeyMsg.text}
            </p>
          )}
        </div>

        {/* Theme */}
        <div className="mt-5">
          <label className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Appearance
          </label>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(['system', 'light', 'dark'] as ThemeMode[]).map((mode) => {
              const active = settings.theme === mode
              const label = mode === 'system' ? 'System' : mode === 'light' ? 'Paper Light' : 'Charcoal Dark'
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => void onUpdate({ theme: mode })}
                  className="rounded-xl border py-2 text-xs font-medium"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent-text)' : 'var(--text-secondary)'
                  }}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Windows Startup */}
        <div
          className="mt-5 flex items-center justify-between rounded-xl border px-3.5 py-3"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <div className="text-xs font-semibold">Launch at Windows startup</div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Runs quietly in the System Tray so your shortcut is always ready.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.autoStart}
            onChange={(e) => void onUpdate({ autoStart: e.target.checked })}
            className="h-4 w-4 accent-amber-500"
          />
        </div>

        {/* Local Backup & Restore (.zip) */}
        <div className="mt-5 border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Local Backup &amp; Portability
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <Download size={13} />
              Export Backup (.zip)
            </button>
            <button
              type="button"
              onClick={() => void handleImport()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <Upload size={13} />
              Import Backup (.zip)
            </button>
            <button
              type="button"
              onClick={() => void window.klipApi.openDataFolder()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)'
              }}
            >
              <FolderOpen size={13} />
              Open Data Folder
            </button>
          </div>
          {backupMsg && (
            <p
              className="mt-2 truncate text-xs"
              style={{ color: backupMsg.ok ? 'var(--accent-text)' : 'var(--danger)' }}
            >
              {backupMsg.text}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Create `src/renderer/vault/VaultApp.tsx`**

```tsx
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import { Undo2 } from 'lucide-react'
import type {
  AppSettings,
  NoteRecord,
  NoteSearchFilter,
  NoteStatus,
  SettingsStatus,
  VaultFacets
} from '../../shared/types'
import { useTheme } from '../shared/useTheme'
import { LeftRail } from './LeftRail'
import { NoteCard } from './NoteCard'
import { NoteDetailDrawer } from './NoteDetailDrawer'
import { SettingsModal } from './SettingsModal'
import { TopCommandBar } from './TopCommandBar'

const KIND_PILLS: { id: NonNullable<NoteSearchFilter['kind']>; label: string }[] = [
  { id: 'all', label: 'All types' },
  { id: 'link', label: 'Links' },
  { id: 'image', label: 'Images' },
  { id: 'file', label: 'Files' }
]

export function VaultApp(): ReactElement {
  const [notes, setNotes] = useState<NoteRecord[]>([])
  const [facets, setFacets] = useState<VaultFacets>({
    counts: { inbox: 0, all: 0, done: 0, pinned: 0 },
    sources: [],
    tags: []
  })
  const [filter, setFilter] = useState<NoteSearchFilter>({ view: 'inbox', kind: 'all', query: '' })
  const [railOpen, setRailOpen] = useState(true)
  const [selectedNote, setSelectedNote] = useState<NoteRecord | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settings, setSettings] = useState<SettingsStatus>({
    hotkey: 'CommandOrControl+Shift+Space',
    theme: 'system',
    autoStart: false,
    hotkeyRegistered: true
  })

  const [pendingDelete, setPendingDelete] = useState<NoteRecord | null>(null)
  const deleteTimerRef = useRef<number | null>(null)
  const pendingDeleteRef = useRef<NoteRecord | null>(null)

  const resolvedTheme = useTheme(settings.theme)

  const refreshData = useCallback(async (activeFilter: NoteSearchFilter) => {
    const [nextNotes, nextFacets] = await Promise.all([
      window.klipApi.listNotes(activeFilter),
      window.klipApi.listFacets()
    ])
    setNotes(nextNotes)
    setFacets(nextFacets)
    setSelectedNote((cur) => (cur ? nextNotes.find((n) => n.id === cur.id) ?? cur : null))
  }, [])

  useEffect(() => {
    void window.klipApi.getSettings().then(setSettings)
  }, [])

  useEffect(() => {
    void refreshData(filter)
  }, [filter, refreshData])

  useEffect(() => {
    const offChanged = window.klipApi.onNotesChanged(() => {
      void refreshData(filter)
    })
    const offFocus = window.klipApi.onFocusNote((noteId) => {
      setFilter({ view: 'all', kind: 'all', query: '', source: null, tag: null })
      void window.klipApi.listNotes({ view: 'all' }).then((all) => {
        const found = all.find((n) => n.id === noteId) ?? null
        setSelectedNote(found)
      })
    })
    return () => {
      offChanged()
      offFocus()
    }
  }, [filter, refreshData])

  useEffect(() => {
    const onUnload = (): void => {
      if (pendingDeleteRef.current) {
        void window.klipApi.deleteNote(pendingDeleteRef.current.id)
      }
    }
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [])

  const handleScheduleDelete = (note: NoteRecord): void => {
    if (deleteTimerRef.current && pendingDeleteRef.current) {
      window.clearTimeout(deleteTimerRef.current)
      void window.klipApi.deleteNote(pendingDeleteRef.current.id)
    }
    pendingDeleteRef.current = note
    setPendingDelete(note)
    if (selectedNote?.id === note.id) setSelectedNote(null)

    deleteTimerRef.current = window.setTimeout(() => {
      const target = pendingDeleteRef.current
      pendingDeleteRef.current = null
      deleteTimerRef.current = null
      setPendingDelete(null)
      if (target) void window.klipApi.deleteNote(target.id)
    }, 5000)
  }

  const handleUndoDelete = (): void => {
    if (deleteTimerRef.current) window.clearTimeout(deleteTimerRef.current)
    deleteTimerRef.current = null
    pendingDeleteRef.current = null
    setPendingDelete(null)
  }

  const handleSetStatus = async (id: string, status: NoteStatus): Promise<void> => {
    const updated = await window.klipApi.setNoteStatus(id, status)
    if (selectedNote?.id === id) setSelectedNote(updated)
  }

  const handleTogglePin = async (id: string): Promise<void> => {
    const updated = await window.klipApi.togglePin(id)
    if (selectedNote?.id === id) setSelectedNote(updated)
  }

  const handleSaveEdit = async (id: string, body: string, extraTags: string[]): Promise<void> => {
    const updated = await window.klipApi.updateNote(id, { body, extraTags })
    if (selectedNote?.id === id) setSelectedNote(updated)
  }

  const handleUpdateSettings = async (patch: Partial<AppSettings>): Promise<SettingsStatus> => {
    const updated = await window.klipApi.updateSettings(patch)
    setSettings(updated)
    return updated
  }

  const visibleNotes = pendingDelete ? notes.filter((n) => n.id !== pendingDelete.id) : notes
  const activeKind = filter.kind ?? 'all'

  return (
    <div className="flex h-full flex-col" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      <TopCommandBar
        query={filter.query ?? ''}
        railOpen={railOpen}
        resolvedTheme={resolvedTheme}
        hotkeyLabel={settings.hotkey}
        hotkeyConflict={!settings.hotkeyRegistered}
        onQueryChange={(query) => setFilter((prev) => ({ ...prev, query }))}
        onToggleRail={() => setRailOpen((v) => !v)}
        onToggleTheme={() =>
          void handleUpdateSettings({ theme: resolvedTheme === 'dark' ? 'light' : 'dark' })
        }
        onOpenSettings={() => setSettingsOpen(true)}
        onQuickCapture={() => void window.klipApi.showCapture()}
      />

      <div className="flex min-h-0 flex-1">
        <LeftRail
          open={railOpen}
          filter={filter}
          facets={facets}
          onFilterChange={(patch) => setFilter((prev) => ({ ...prev, ...patch }))}
        />

        <main className="flex-1 overflow-y-auto px-5 py-4">
          {/* Kind Strip + Active Filter Context */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {KIND_PILLS.map((pill) => {
                const active = activeKind === pill.id
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setFilter((prev) => ({ ...prev, kind: pill.id }))}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--text-primary)' : 'var(--bg-subtle)',
                      color: active ? 'var(--bg-canvas)' : 'var(--text-secondary)'
                    }}
                  >
                    {pill.label}
                  </button>
                )
              })}
            </div>
            <span className="font-mono-meta text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {visibleNotes.length} {visibleNotes.length === 1 ? 'note' : 'notes'}
            </span>
          </div>

          {visibleNotes.length === 0 ? (
            <div
              className="mx-auto mt-16 max-w-md rounded-2xl border p-8 text-center"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <p className="text-sm font-semibold">
                {filter.view === 'inbox' ? 'Your Inbox is clear' : 'No matching notes'}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                Press <kbd className="kbd-cap">{settings.hotkey.replace('CommandOrControl', 'Ctrl')}</kbd>{' '}
                from anywhere to catch a GitHub repo, Threads link, or screenshot.
              </p>
            </div>
          ) : (
            <div className={`masonry-grid ${selectedNote ? 'drawer-open' : ''}`}>
              {visibleNotes.map((note) => (
                <NoteCard
                  key={note.id}
                  note={note}
                  selected={selectedNote?.id === note.id}
                  onSelect={setSelectedNote}
                  onSetStatus={(id, status) => void handleSetStatus(id, status)}
                  onTogglePin={(id) => void handleTogglePin(id)}
                  onDelete={handleScheduleDelete}
                  onFilterTag={(tag) => setFilter((prev) => ({ ...prev, view: 'all', tag }))}
                />
              ))}
            </div>
          )}
        </main>

        {selectedNote && (
          <NoteDetailDrawer
            key={selectedNote.id}
            note={selectedNote}
            onClose={() => setSelectedNote(null)}
            onSaveEdit={handleSaveEdit}
            onSetStatus={(id, status) => void handleSetStatus(id, status)}
            onTogglePin={(id) => void handleTogglePin(id)}
            onDelete={handleScheduleDelete}
          />
        )}
      </div>

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onUpdate={handleUpdateSettings}
        />
      )}

      {pendingDelete && (
        <div
          className="fixed right-5 bottom-5 z-50 flex items-center gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-popup)'
          }}
        >
          <span>Note deleted.</span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="inline-flex items-center gap-1 font-semibold"
            style={{ color: 'var(--accent-text)' }}
          >
            <Undo2 size={13} />
            Undo
          </button>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Run TypeScript typecheck across both Node and Web targets**

Run: `npm run typecheck`
Expected: Exit code `0`.

- [ ] **Step 5: Commit**

```powershell
git add src/renderer/vault/NoteDetailDrawer.tsx src/renderer/vault/SettingsModal.tsx src/renderer/vault/VaultApp.tsx
git commit -m "feat: assemble VaultApp with 480px Slide-Over Drawer, Undo Delete, and .zip Backup Settings"
```

---

## Task 11: Security Audit (`sast-analyzers`), Full Verification & Windows Portable `.exe` Packaging

**Files:**
- Verify: `src/`, `tests/`, `out/`, `dist/`

**Interfaces:**
- Consumes: all previous tasks
- Produces: verified test suite, zero lint/type/high-SAST findings, production Electron bundle, and `dist/KlipStash-Portable-1.0.0.exe`

- [ ] **Step 1: Run complete Vitest TDD suite**

Run: `npm test`
Expected: All 5 suites (`parsers.test.ts`, `notesRepo.test.ts`, `attachments.test.ts`, `backup.test.ts`, `linkFetcher.test.ts`) pass with `0` failures.

- [ ] **Step 2: Run TypeScript, ESLint security rules, and npm audit (`sast-analyzers`)**

Run:
```powershell
npm run typecheck
npm run lint
npm audit --audit-level=high
```
Expected: `0` TypeScript errors, `0` ESLint/security errors, and `0` unmitigated high/critical runtime vulnerabilities.

- [ ] **Step 3: Build production Electron bundles**

Run: `npm run build`
Expected: Exit code `0`; `out/main/index.js`, `out/preload/index.js`, `out/renderer/index.html`, and `out/renderer/capture.html` generated cleanly.

- [ ] **Step 4: Package Windows x64 Portable `.exe`**

Run: `npm run package:win`
Expected: Exit code `0`; `dist/KlipStash-Portable-1.0.0.exe` generated on disk.

- [ ] **Step 5: Verify executable artifact and run Windows smoke checklist**

Run:
```powershell
Get-Item 'dist\KlipStash-Portable-*.exe' | Select-Object Name, Length
```
Expected: File exists with non-zero byte size.

Manual Windows daily-driver smoke checklist:
1. Launch `KlipStash-Portable-1.0.0.exe` → Vault opens in Studio Reading palette + `Clipped Card / Subtle K` icon appears in System Tray.
2. Focus a browser, press `Ctrl+Shift+Space` → frosted-glass Spotlight popup opens centered top-third on cursor's active monitor.
3. Paste a trending GitHub repo URL + a Threads URL + press `Ctrl+V` with a Windows screenshot → source badges & thumbnail appear instantly.
4. Click outside popup (unpinned) → auto-hides; press `Ctrl+Shift+Space` → unfinished draft & screenshot remain intact; toggle **Pin** → stays floating over browser.
5. Press `Ctrl+Enter` → saves immediately into `Inbox`, popup hides, GitHub Smart Card resolves stars & language in background, Threads falls back cleanly with `@handle`.
6. Paste the same GitHub URL again in Quick Capture → live duplicate banner *"Already saved..."* appears; click **Open Existing** → Vault focuses and opens that note in the `480px` Slide-Over Right Drawer.
7. In Vault: test `Inbox` → `Mark Done`, 1-click `Copy`, `Ctrl+K` instant search, collapsible `210px` Left Rail, adaptive `3 -> 2` Masonry columns, Lightbox image zoom, and 5-second Undo Delete.
8. In Settings: test Paper Light / Charcoal Dark toggle, custom shortcut rebind, Windows Auto-Start toggle, `Export Backup (.zip)`, and `Import Backup (.zip)`.

- [ ] **Step 6: Final commit**

```powershell
git status
```
Ensure working tree is clean (all code committed) before offering to push to `https://github.com/ALIFKA-HUB/klipstash`.
