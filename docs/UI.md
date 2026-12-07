# KlipStash UI System and Component Guide

Complete visual design specification, token reference, component inventory, Smart Clamp rules, and keyboard interaction matrix for the **KlipStash** Windows desktop application (`Electron 45` + `React 19` + `Tailwind CSS 4`). All screenshots below are captured directly from production builds of the desktop app.

---

## 1. Visual Language: Studio Reading

KlipStash follows a **Precision Craft** visual language built around a **Hybrid Surface** hierarchy so rapid capture feels weightless while long-form triage stays effortless on the eyes:

- **Subtle Frosted Glass (`.popup-glass`)** is reserved strictly for the frameless **Spotlight Quick Capture** window (`capture.html`). It uses `backdrop-filter: blur(22px) saturate(140%)`, a `1px` top-edge refraction highlight (`inset 0 1px 0 rgba(255, 255, 255, 0.06)`), and deep elevation shadow (`--shadow-popup`) so the popup floats cleanly over browsers, editors, and terminals.
- **Solid Matte Surfaces (`--bg-canvas`, `--bg-surface`)** power the **Vault** window (`index.html`), Left Rail, Masonry cards, Slide-Over Drawer, and Settings Modal. Warm Obsidian Charcoal avoids pure-black OLED halation in Dark Mode, while warm Paper Sand eliminates stark white glare in Light Mode.

### Brand Mark ("Clipped Card / Subtle K")

- **Geometry:** Warm Charcoal squircle (`#141416`, `#2E2E35` hairline border), a vertical Warm Off-White card monolith (`#E8E6E1`) on the left, and a symmetrical 45-degree Muted Amber wedge (`#E09132`) on the right forming an understated "K".
- **Assets:**
  - Renderer SVG component: [`src/renderer/shared/BrandMark.tsx`](../src/renderer/shared/BrandMark.tsx)
  - Tray & window PNG icon (`256x256`, 4x4 SSAA): [`resources/icon.png`](../resources/icon.png)
  - Windows executable multi-size ICO (`16 / 32 / 48 / 256px`): [`resources/icon.ico`](../resources/icon.ico)
  - Generator script: [`scripts/generate-icon.mjs`](../scripts/generate-icon.mjs)

---

## 2. Eye-Comfort Color and Typography Tokens

Source of truth: [`src/renderer/styles/tokens.css`](../src/renderer/styles/tokens.css) and [`src/renderer/styles/global.css`](../src/renderer/styles/global.css).

### Color & Elevation Token Table

| CSS Token | Studio Reading Dark (`[data-theme="dark"]`) | Paper Light (`:root`) | UI Role |
|---|---|---|---|
| `--bg-canvas` | `#141416` | `#f4f2ec` | Primary Vault window canvas and Left Rail background |
| `--bg-surface` | `#1c1c20` | `#fbfbf9` | Masonry NoteCard, Slide-Over Drawer, Settings Modal surface |
| `--bg-subtle` | `#242429` | `#eae7df` | Tag chips, file chips, keyboard caps, hover states |
| `--bg-elevated` | `#242429` | `#ffffff` | Undo Delete toast, elevated overlays, dropdown surfaces |
| `--bg-popup-glass` | `rgba(24, 24, 28, 0.86)` | `rgba(251, 251, 249, 0.88)` | Frosted glass fill for `.popup-glass` Spotlight popup |
| `--border-subtle` | `#2e2e35` | `#dfdcd2` | Standard `1px` structural borders for cards, rails, and dividers |
| `--border-strong` | `#3f3f49` | `#cbc6b8` | Pinned card border, active hover border, modal frames, textareas |
| `--text-primary` | `#e8e6e1` | `#232220` | Primary titles, Markdown body copy, active values |
| `--text-secondary` | `#9f9da6` | `#65635d` | Descriptions, inactive navigation items, tag chip labels |
| `--text-muted` | `#72707a` | `#8a867e` | Timestamps, URL domains, section headers, shortcut hints |
| `--accent` | `#e09132` | `#b86b11` | Muted Amber primary brand accent, selected card & focus outlines |
| `--accent-bright` | `#e8a44f` | `#e09132` | High-emphasis accent hover and highlight state |
| `--accent-soft` | `rgba(224, 145, 50, 0.14)` | `rgba(184, 107, 17, 0.12)` | Active view pill, pinned badge, Duplicate Guard banner, text selection |
| `--accent-text` | `#ebb063` | `#9a570b` | High-contrast accent text for links, badges, and active labels |
| `--danger` | `#e26d6d` | `#c43d3d` | Destructive delete actions, hotkey conflict alerts, validation errors |
| `--danger-soft` | `rgba(226, 109, 109, 0.14)` | `rgba(196, 61, 61, 0.11)` | Danger alert backgrounds and destructive hover pills |
| `--shadow-card` | `0 1px 2px rgba(0, 0, 0, 0.34), 0 8px 24px rgba(0, 0, 0, 0.22)` | `0 1px 2px rgba(35, 34, 32, 0.04), 0 6px 18px rgba(35, 34, 32, 0.03)` | Subtle ambient lift on Vault cards |
| `--shadow-popup` | `0 24px 64px rgba(0, 0, 0, 0.62)` | `0 20px 56px rgba(20, 20, 22, 0.24)` | Deep floating depth on Spotlight Quick Capture popup |

### Offline Typography & Shape Scale

Both font families are bundled locally via `@fontsource-variable` so KlipStash renders identically with zero internet access:

| Token / Class | Value | Usage |
|---|---|---|
| `--font-sans` | `'Plus Jakarta Sans Variable', 'Segoe UI', system-ui, -apple-system, sans-serif` | Primary UI chrome, headings, and Markdown reading body |
| `--font-mono` | `'JetBrains Mono Variable', 'Cascadia Code', Consolas, monospace` | `.kbd-cap` shortcut pills, GitHub star counters, domains, inline code, file sizes, timestamps |
| `.kbd-cap` | `11px` mono, `padding: 1px 6px`, `border-radius: 5px`, `--bg-subtle` fill + `--border-subtle` border | Keyboard shortcut badges across Capture, Vault, and Settings |
| Corner Radius | `6px` (`rounded-md`) badges & chips, `8px` (`rounded-lg`) inputs & buttons, `12px` (`rounded-xl`) `SmartLinkCard`, `16px` (`rounded-2xl`) Spotlight Popup & Vault `NoteCard` | Consistent nested radius geometry |

---

## 3. Window and Layout Architecture

```mermaid
flowchart LR
    Tray["Windows System Tray (icon.png)"] --> Hotkey["Global Hotkey (Ctrl+Shift+Space)"]
    Hotkey --> Capture["Spotlight Quick Capture (capture.html | 580x360 Frosted Glass)"]
    Tray --> Vault["Vault Window (index.html | 1240x800 Solid Matte)"]
    Capture -- "Duplicate Guard: Open Existing" --> Drawer["Slide-Over Right Drawer (~480px)"]
    Capture -- "Ctrl+Enter Save" --> DB["Local SQLite WASM (vault.db) + klip-media://"]
    DB -- "IPC Broadcast" --> Vault
    Vault --> TopBar["Top Command Bar (Ctrl+K | + Capture | Theme | Settings)"]
    Vault --> Rail["Collapsible Left Rail (210px | Views, Sources, Tags)"]
    Vault --> Grid["Adaptive Masonry Grid (3 cols -> 2 cols with Drawer)"]
    Grid -- "Click / Enter" --> Drawer
    TopBar -- "Settings Icon" --> Settings["Settings Modal (Hotkey, Theme, Startup, .zip Backup)"]
```

### Electron BrowserWindow Specs (`src/main/windows.ts`)

| Window | Entry File | Default Size | Minimum Size | Chrome & Lifecycle |
|---|---|---|---|---|
| **Quick Capture** | `src/renderer/capture.html` | `580 x 360` | `460 x 260` | `frame: false`, `transparent: true`, `skipTaskbar: true`, `alwaysOnTop: true`, positioned in the upper-third of the active cursor display. Auto-hides on blur unless pinned; hides instead of destroying on close. |
| **Vault** | `src/renderer/index.html` | `1240 x 800` | `880 x 580` | `autoHideMenuBar: true`, solid `#141416` initial background to prevent white flash on launch, hides to system tray on window close until full quit. |

### Adaptive Masonry Breakpoints (`src/renderer/styles/global.css`)

| Viewport Width | Default Grid (`.masonry-grid`) | With Drawer Open (`.masonry-grid.drawer-open`) |
|---|---|---|
| `< 760px` | `1` column (`16px` gap) | `1` column |
| `760px - 1179px` | `2` columns (`16px` gap) | `2` columns |
| `>= 1180px` | `3` columns (`16px` gap) | `2` columns (preserves comfortable card reading width beside the `480px` drawer) |

---

## 4. Visual Showcase (Captured from Desktop App)

### Vault Window: Studio Reading Dark Mode

3-column Adaptive Masonry Grid, collapsible `210px` Left Rail (`Inbox`, `All Notes`, `Done`, `Pinned`, auto-detected `Sources`, and `#tags`), and sticky `Ctrl+K` Top Command Bar.

![Vault Window Dark](./screenshots/app-vault-dark.png)

### Vault Window: Slide-Over Right Drawer Open

Selecting any card opens the `~480px` Slide-Over Detail Drawer on the right while the Masonry Grid adapts smoothly from 3 columns to 2 columns so full context remains visible. Supports full Markdown rendering, inline editing (`Ctrl+Enter`), full image gallery with Lightbox zoom, and file actions (`Show in Explorer`).

![Vault Slide-Over Drawer Dark](./screenshots/app-vault-drawer-dark.png)

### Vault Window: Paper Light Mode

Warm Paper Sand (`#F4F2EC`) canvas paired with `#FBFBF9` cards and `#B86B11` Muted Amber accents for daytime eye comfort.

![Vault Window Paper Light](./screenshots/app-vault-light.png)

### Settings Modal

Interactive global shortcut recorder with OS conflict warning, `System / Paper Light / Charcoal Dark` appearance selector, `Launch at Windows startup` toggle, and local `.zip` backup/import controls plus `Open Data Folder`.

![Settings Modal Dark](./screenshots/app-settings-dark.png)

### Spotlight Quick Capture Popup: Dark Mode + Live Duplicate Link Guard

Frosted glass `.popup-glass` overlay showing real-time URL extraction, GitHub source badge, live Amber Duplicate Link Guard banner with one-click `Open Existing`, inline `#ai-sdk` tag detection, and staged screenshot attachment preview.

![Spotlight Quick Capture Dark](./screenshots/app-capture-dark.png)

### Spotlight Quick Capture Popup: Paper Light Mode

Full light-theme parity with translucent paper glass (`rgba(251, 251, 249, 0.88)`), live multi-source detection (`GitHub` + `Threads`), manual tag chips, and Attach / Clear / Save controls.

![Spotlight Quick Capture Paper Light](./screenshots/app-capture-light.png)

---

## 5. Desktop Component Inventory

| Component | Source File | Primary Responsibilities |
|---|---|---|
| **QuickCaptureApp** | [`src/renderer/capture/QuickCaptureApp.tsx`](../src/renderer/capture/QuickCaptureApp.tsx) | Frameless `580px` Spotlight popup, auto-hide on blur when unpinned, `Pin` always-on-top toggle, SQLite draft persistence, `Ctrl+V` clipboard screenshot paste, drag-and-drop file staging via `webUtils.getPathForFile`, live Duplicate Link Guard (`Open Existing`), and live theme sync via `onSettingsChanged`. |
| **VaultApp** | [`src/renderer/vault/VaultApp.tsx`](../src/renderer/vault/VaultApp.tsx) | Root Vault state manager handling `view` (`inbox`/`all`/`done`/`pinned`), `kind`, `source`, `tag`, and 100ms-debounced `query` filters; listens to `onFocusNote` from Duplicate Guard; coordinates layered `Esc` dismissal and the 5-second **Undo Delete** toast (with `beforeunload` flush). |
| **TopCommandBar** | [`src/renderer/vault/TopCommandBar.tsx`](../src/renderer/vault/TopCommandBar.tsx) | Sticky header featuring Left Rail toggle, global `Ctrl+K` search input with clear button, `+ Capture` button, quick Dark/Light theme toggle, and Settings trigger (displays warning indicator if global hotkey registration conflicted). |
| **LeftRail** | [`src/renderer/vault/LeftRail.tsx`](../src/renderer/vault/LeftRail.tsx) | Collapsible `210px` navigation sidebar showing live counters for `Inbox`, `All Notes`, `Done`, and `Pinned`, auto-detected `Sources` (`GitHub`, `Threads`, `X`, `YouTube`, `Reddit`, `Hacker News`, `Web`), and top `#tags`. |
| **NoteCard** | [`src/renderer/vault/NoteCard.tsx`](../src/renderer/vault/NoteCard.tsx) | `React.memo` Masonry card implementing **Smart Clamp** limits, source badges, timestamp metadata, clickable `#tag` chips, and hover / `:focus-within` quick actions (`Mark Done` / `Inbox`, 1-click `Copy`, `Pin`, `Delete`). |
| **SmartLinkCard** | [`src/renderer/shared/SmartLinkCard.tsx`](../src/renderer/shared/SmartLinkCard.tsx) | Renders 4 platform-aware rich link cards: **GitHub Repo** (`owner/repo`, formatted stars pill, language color dot), **Threads / X** (`@handle` fallback resilient to login walls), **YouTube** (`i.ytimg.com` thumbnail + channel), and **Generic Web OG**. |
| **NoteDetailDrawer** | [`src/renderer/vault/NoteDetailDrawer.tsx`](../src/renderer/vault/NoteDetailDrawer.tsx) | `~480px` slide-over reader and editor: full Markdown body, inline edit mode (`Ctrl+Enter` to save), complete attachment gallery with **Lightbox zoom**, full link list, file chips (`Show in Explorer`), and triage actions. |
| **SettingsModal** | [`src/renderer/vault/SettingsModal.tsx`](../src/renderer/vault/SettingsModal.tsx) | Global shortcut recorder with live conflict feedback, `System / Light / Dark` theme switcher, Windows startup toggle, `Export Backup (.zip)`, `Import Backup (.zip)`, and `Open Data Folder`. |
| **MarkdownContent** | [`src/renderer/shared/MarkdownContent.tsx`](../src/renderer/shared/MarkdownContent.tsx) | Safe `react-markdown` renderer with zero `rehype-raw` HTML injection; routes `http:` and `https:` links strictly through `window.klipApi.openExternalUrl`. |
| **BrandMark** | [`src/renderer/shared/BrandMark.tsx`](../src/renderer/shared/BrandMark.tsx) | Inline SVG "Clipped Card / Subtle K" mark scaled cleanly for headers and empty states. |
| **SourceBadge** | [`src/renderer/shared/SourceBadge.tsx`](../src/renderer/shared/SourceBadge.tsx) | Compact platform source pill (`GitHub`, `Threads`, `X`, `YouTube`, `Reddit`, `Hacker News`, `Web`). |
| **useTheme** | [`src/renderer/shared/useTheme.ts`](../src/renderer/shared/useTheme.ts) | Resolves `system | light | dark` preference against OS `prefers-color-scheme` and toggles `document.documentElement.dataset.theme`. |

---

## 6. Smart Clamp Rules (`NoteCard.tsx`)

To keep the Masonry Grid scannable regardless of how long a pasted snippet or link dump is, every `NoteCard` enforces strict visual clamping:

| Content Type | Masonry Card Limit | Overflow Behavior | Full View |
|---|---|---|---|
| **Image Attachments** | Max `1` hero preview (`klip-media://`) | Shows `+N images` badge when additional images are attached | Full gallery + Lightbox zoom inside `NoteDetailDrawer` |
| **Markdown Body** | Max `6` lines clamped | Ellipsis truncation preserving readable rhythm | Full rendered Markdown + inline editing inside `NoteDetailDrawer` |
| **Smart Link Cards** | Max `2` `SmartLinkCard` previews | Shows `+N more links` indicator below the second card | Every extracted link card listed in `NoteDetailDrawer` |
| **File Attachments** | Max `2` compact file chips (name + size) | Shows `+N more files` indicator | All files listed with `Show in Explorer` action in `NoteDetailDrawer` |
| **Quick Actions** | Revealed on card hover or `:focus-within` | `Mark Done` / `Move to Inbox`, 1-click `Copy`, `Pin`, `Delete` (5s Undo toast) | Always visible in `NoteDetailDrawer` header |

---

## 7. Keyboard Shortcut and Interaction Matrix

| Shortcut | Context | Behavior |
|---|---|---|
| `Ctrl+Shift+Space` | Global OS (customizable in Settings) | Toggles the Spotlight Quick Capture popup on the active cursor monitor |
| `Ctrl+Enter` | Quick Capture Popup | Saves the note, tags, extracted links, and staged attachments into `Inbox` |
| `Ctrl+Enter` | Note Detail Drawer (Edit Mode) | Commits inline Markdown and tag edits directly to SQLite |
| `Ctrl+V` | Quick Capture Popup | Pastes clipboard screenshots directly as local `klip-media://` image attachments |
| `Ctrl+K` | Vault Window | Focuses and selects the Top Command Bar global search field |
| `Esc` | Quick Capture Popup | Hides the popup immediately while keeping the draft and staged attachments persisted in SQLite |
| `Esc` | Vault Window (layered priority) | 1. Closes Image Lightbox -> 2. Exits Drawer Edit Mode -> 3. Closes Settings Modal -> 4. Closes Slide-Over Drawer -> 5. Clears Search query |
| `Enter` / `Space` | Focused `NoteCard` | Opens the selected note in the Slide-Over Detail Drawer |

---

## 8. Accessibility, Motion, and UI Security Invariants

- **Reduced Transparency:** `.popup-glass` switches automatically to solid `var(--bg-surface)` with `backdrop-filter: none` whenever `@media (prefers-reduced-transparency: reduce)` is active.
- **Reduced Motion:** All CSS animations and transitions collapse to `0.01ms` under `@media (prefers-reduced-motion: reduce)`.
- **Keyboard Focus Visibility:** Global `:focus-visible` renders a `2px solid var(--accent)` outline with `2px` offset across all interactive controls, cards, and link cards.
- **Electron Renderer Isolation:** Both `capture.html` and `index.html` run with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, blocked `will-navigate`, blocked `will-attach-webview`, and denied `setWindowOpenHandler`.
- **Content Security Policy:** Both HTML entry points enforce `default-src 'self'; font-src 'self' data:; img-src 'self' klip-media: https: data:; style-src 'self' 'unsafe-inline';`.
- **Local Media Guard:** `klip-media://` (`src/main/storage/protocol.ts`) only serves flat validated UUID filenames resolved inside the local attachments directory with `X-Content-Type-Options: nosniff` and `Cache-Control: private, max-age=31536000, immutable`.
