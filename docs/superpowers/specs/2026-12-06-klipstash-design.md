# KlipStash — Complete Product & Technical Specification (v1)

- **Desktop App Repo:** `https://github.com/ALIFKA-HUB/klipstash` (`C:\Users\ASUS\Documents\ALIFKA\PROJECT\DesktopApp\KlipStash`)
- **Landing Page Repo:** `https://github.com/ALIFKA-HUB/klipstash-landing` (`C:\Users\ASUS\Documents\ALIFKA\PROJECT\WebApp\klipstash-landing`)
- **Build Order:** Desktop App v1 first → Landing Page second
- **Language:** Concise English across both Desktop App UI & Landing Page
- **Visual Direction:** Precision Craft — Hybrid Subtle Frosted Glass (Quick Capture Popup) + Solid Matte (Vault)
- **Eye-Comfort Palette ("Studio Reading"):**
  - Dark: Canvas `#141416`, Card `#1C1C20`, Elevated `#242429`, Border `#2E2E35`, Text `#E8E6E1`, Secondary `#9F9DA6`, Accent `#E09132`
  - Light: Canvas `#F4F2EC`, Card `#FBFBF9`, Subtle `#EAE7DF`, Border `#DFDCD2`, Text `#232220`, Secondary `#65635D`, Accent `#B86B11`
- **Typography (Bundled Offline):** `Plus Jakarta Sans` (UI & reading) + `JetBrains Mono` (code, `<kbd>`, GitHub stars, domains, timestamps)
- **Vault Layout:** Clean Top Search Bar (`Ctrl+K`) + Collapsible Slim Left Rail (`210px`) + Adaptive Masonry Grid (3 col → 2 col when drawer opens) + Slide-Over Right Drawer (`~480px`)
- **Logo Mark (`brandkit`):** Clipped Card / Subtle K (Warm Charcoal `#141416`, Warm Off-White `#E8E6E1`, Muted Amber `#E09132`, scalable 16px Tray → 256px App Icon)
- **Date:** 2026-12-06

---

## 1. Desktop App: Real-World Scenarios & Exact Outcomes

1. **GitHub Trending Repo Link (`github.com/owner/repo`)**: Immediate local save + `GitHub` badge; background fetch calls public GitHub REST API (`api.github.com/repos/owner/repo`, falling back to OG HTML on rate limit) to populate `ownerRepo`, `description`, `stars`, and `language` → renders Dedicated GitHub Repo Smart Card.
2. **Threads / X Post Link**: Immediately parses `@handle` & platform locally (works offline); background oEmbed/OG fetch with 5s timeout; if blocked by login wall, renders a Clean Social Smart Card (`@handle` + platform badge + clickable URL) paired with user's pasted quote or screenshot.
3. **YouTube Link**: Extracts video ID locally for thumbnail + fetches oEmbed title/channel → YouTube Smart Card.
4. **Duplicate Link Guard**: Live URL check inside Quick Capture popup shows subtle banner (*"Already saved X days ago"*) with **[Open Existing]** (jumps directly to Vault with that note opened in the right Side Drawer) or allows saving as a new note anyway.
5. **Heavy Mixed-Content Cards (Smart Clamp)**: Masonry cards clamp cleanly (max 1 hero image + `+N images`, 5–6 lines body, 1–2 Smart Link Cards + `+N more links`, compact file chips). Click opens full content in right **Slide-Over Side Drawer (`~500px`)** while keeping the Masonry grid visible on the left.
6. **Inbox Triage (`Inbox` / `Done` / `All`) + 1-Click Copy**: Every capture starts in `Inbox` (with live count badge); one checkmark marks it `Done` (still searchable in `All`/`Done`). Hover actions on cards: `Mark Done`, `Copy` (1-click primary URL or note body), `Pin`, `Delete` (5s Undo toast).
7. **Spotlight Quick Capture Popup**: Centered top-third on cursor's active monitor (`580px` wide, auto-growing height), unpinned auto-hides on blur while preserving draft & staged attachments in SQLite, `Pin` toggle locks always-on-top & draggable, `Ctrl+V` clipboard screenshot paste, drag-and-drop local files (`webUtils.getPathForFile`, 25 MB/file, max 10/note), `Ctrl+Enter` Save, `Esc` Hide.
8. **Local Backup & Restore (`.zip`) + Open Data Folder**: Settings includes 1-click **Export Backup (`.zip`)** (`vault.db` + `attachments/` + `manifest.json`), **Import Backup (`.zip`)** with Zip-Slip & SQLite validation, and **Open Data Folder**.
9. **Windows Integration**: System Tray resident, customizable global hotkey (`Ctrl+Shift+Space` default) with non-crashing conflict warning, `Launch at Windows startup` toggle, Windows x64 Portable `.exe` via `electron-builder`.

---

## 2. Desktop App: Technical & Security Blueprint

- **Stack:** Electron + `electron-vite` + React 19 + TypeScript + Tailwind CSS v4 + `sql.js` (WASM SQLite loaded via `wasmBinary` + atomic `vault.db.tmp` rename) + `react-markdown` + `lucide-react` + `fflate` + `electron-builder`.
- **SQLite Tables:** `notes(id, body, status, pinned, created_at, updated_at)`, `note_links(id, note_id, url, normalized_url, domain, source, title, description, image_url, meta_json, fetch_status)`, `note_attachments(...)`, `note_tags(note_id, tag)`, `drafts(...)`, `settings(key, value)`.
- **Security Hardening:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP, `klip-media://` flat `<uuid>.<ext>` protocol guard, `http:`/`https:`-only `openExternalUrl()`, `react-markdown` without raw HTML, SSRF IP blocker + 5s timeout + 512 KB cap on link fetcher, Zip-Slip guard on backup import.

---

## 3. Landing Page (`klipstash-landing`) Scope (Phase 2 — After Desktop App v1)

- **Stack:** Vite + React 19 + TypeScript + Tailwind CSS v4.
- **Visual Direction:** Same **Precision Craft** system (obsidian dark default + light/dark toggle, Warm Amber accent, monospace keycaps).
- **Sections:**
  1. Hero + Live Interactive Quick Capture Playground (in-browser simulation where visitors trigger the Spotlight box, pick preset GitHub/Threads/Screenshot captures or type text, and watch Smart Cards land into a live mini Masonry Vault) + Download `.exe` CTA (GitHub Releases).
  2. Real-World Scenario Showcase (GitHub Smart Cards, Threads fallback, Duplicate Guard, Inbox → Done triage).
  3. Local-First Privacy & Backup Guarantees.
  4. Final Download CTA & Footer.
