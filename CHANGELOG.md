# Changelog

All notable changes to **KlipStash** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-07

### Added
- **Obsidian-Friendly Markdown Note Export:** Export any note from `NoteDetailDrawer` via `Export .md` with YAML frontmatter (`id`, `status`, `pinned`, `created_at`, `updated_at`, `tags`), Markdown body, enriched `## Links` summaries (GitHub stars/language, Threads/X `@handle`, YouTube channel, Web links), `## Attachments` metadata, Windows-safe filename sanitization (blocking reserved device names and clamping to 64 characters), and inline export status feedback.
- **Lightweight GitHub Releases Update Checker:** Manual `Check for Updates` card in `SettingsModal` backed by a TDD SemVer comparator and hardened `api.github.com/repos/ALIFKA-HUB/klipstash/releases/latest` client (5s timeout, 128 KB stream cap, manual redirect rejection, and strict `https://github.com/ALIFKA-HUB/klipstash/releases/` URL validation).
- **Visual Documentation & Showcase:** Showcase `README.md`, Studio Reading design guide (`docs/UI.md`), and 6 verified Electron desktop UI screenshots under `docs/screenshots/`.
- **Automated Windows CI/CD & SHA-256 Checksums:** Windows GitHub Actions CI workflow (`.github/workflows/ci.yml` running tests, typecheck, ESLint security checks, Electron build, production `npm audit`, and icon check), deterministic SHA-256 checksum generator (`scripts/generate-checksums.mjs` + `tests/checksums.test.ts`), and tag-triggered (`v*`) Windows Portable `.exe` release workflow (`.github/workflows/release-win.yml`) publishing `KlipStash-Portable-<version>.exe` alongside `SHA256SUMS.txt`.

### Fixed
- Added explicit `30s` timeout on the 250 MB zip-bomb guard test in `tests/backup.test.ts` to prevent CI runner timeouts.

## [1.0.0] - 2026-12-06

### Added
- **Spotlight Quick Capture (`Ctrl+Shift+Space`):** Frameless frosted-glass (`.popup-glass`) quick capture window positioned on the active monitor with `Pin` always-on-top mode, persistent SQLite draft storage, `Ctrl+V` clipboard screenshot paste, and drag-and-drop file staging.
- **Studio Reading Masonry Vault:** Adaptive 1/2/3-column Masonry Grid, collapsible `210px` Left Rail (`Inbox`, `All Notes`, `Done`, `Pinned`, auto-detected `Sources`, `#tags`), `Ctrl+K` global search bar, Smart Clamp note cards, `~480px` Slide-Over Detail Drawer with inline Markdown editing and Lightbox zoom, and a 5-second Undo Delete toast.
- **Platform-Aware Smart Link Cards & Duplicate Guard:** Enriched cards for GitHub repositories (REST API stars & language), Threads/X posts (`@handle` login-wall fallback), YouTube videos (oEmbed + `i.ytimg.com` thumbnails), and generic Open Graph web links, paired with live Duplicate Link Guard detection and one-click `Open Existing`.
- **Local-First Storage & Backup:** Offline SQLite WASM (`sql.js`) database (`vault.db`), local UUID attachment store via `klip-media://`, and portable `.zip` backup export and import (`fflate`) from Settings.
- **Eye-Comfort Themes & Offline Assets:** Obsidian Charcoal Dark and Paper Sand Light themes (`System / Light / Dark`), locally bundled `Plus Jakarta Sans Variable` and `JetBrains Mono Variable` fonts, Windows system tray integration, optional Windows startup launch, and custom brand icons (`resources/icon.png`, `resources/icon.ico`).
- **Windows x64 Portable Build:** Electron 45 + `electron-vite` 6 + `electron-builder` 26 portable executable packaging (`KlipStash-Portable-1.0.0.exe`).

### Security
- Enforced `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, strict CSP, and blocked `will-navigate`, `will-attach-webview`, and `setWindowOpenHandler` on all BrowserWindows.
- Hardened `klip-media://` to accept only flat validated UUID filenames with `X-Content-Type-Options: nosniff`.
- Hardened outbound link metadata fetching with DNS resolution SSRF checks blocking loopback, private IPv4/IPv6, link-local, CGNAT, and multicast ranges, max 3 redirect hops, 5s timeout, and 512 KB body cap.
- Hardened `.zip` backup imports against Zip-Slip path traversal, oversize archives (5,000 entries / 250 MB cap), invalid SQLite headers, and corrupt databases (`PRAGMA integrity_check` with atomic rollback).
- Disabled raw HTML execution in `react-markdown` and restricted external links strictly to `http:` and `https:`.
