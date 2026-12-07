# KlipStash Post-v1 Staged Implementation Plan (Go-Live, CI/CD, and v1.1)

> **Execution Model:** Execute **one Stage at a time** (Stage 1 -> Stage 2 -> Stage 3) across `ALIFKA-HUB/klipstash` (`C:\Users\ASUS\Documents\ALIFKA\PROJECT\DesktopApp\KlipStash`) and `ALIFKA-HUB/klipstash-landing` (`C:\Users\ASUS\Documents\ALIFKA\PROJECT\WebApp\klipstash-landing`). Every PR merges into default branch `main` via `gh pr merge --merge --delete-branch` (preserving every atomic commit and generating authentic GitHub contribution history with zero spam commits). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Take KlipStash from verified local v1.0 builds to a fully documented, publicly deployable product with automated Windows CI/CD releases and high-value v1.1 upgrades (Markdown export, GitHub Release update checker, and 9:16 + 1:1 Remotion social launch cuts).

**Architecture:** Three independent, releasable stages cleanly split into 10 atomic feature PRs across both repositories. Each stage passes all unit tests, TypeScript checks, ESLint security gates, production builds, and `npm audit --omit=dev --audit-level=high` before merging to `main`.

**Tech Stack:** Electron 45 + `electron-vite` 6 + React 19 + TypeScript 5.9 + Tailwind CSS 4 + `sql.js` WASM + `fflate` + `electron-builder` 26 (`ALIFKA-HUB/klipstash`); Vite 8 + React 19 + Tailwind CSS 4 + Remotion `4.0.548` + Vitest 5 (`ALIFKA-HUB/klipstash-landing`); GitHub Actions + GitHub Pages / Vercel.

## Global Constraints

- **Two Repositories (Exclusive Paths):**
  - Desktop App: `C:\Users\ASUS\Documents\ALIFKA\PROJECT\DesktopApp\KlipStash` (`ALIFKA-HUB/klipstash`, default branch `main`)
  - Landing Page: `C:\Users\ASUS\Documents\ALIFKA\PROJECT\WebApp\klipstash-landing` (`ALIFKA-HUB/klipstash-landing`, default branch `main`)
- **Authentic GitHub Contribution Pacing (Zero Spam / Zero Empty Commits):**
  - Every commit must contain a meaningful, cohesive change that leaves tests, typecheck, and lint green.
  - Every feature branch merges via real merge commit (`gh pr merge --merge --delete-branch`), never `--squash`, so all atomic commits + PR creation + merge commit count on `main`.
  - Pacing breakdown (ideal for 1 stage per day or staged execution):
    - **Stage 1 (Go-Live, Visual Docs & Deploy):** 3 PRs, 11 atomic commits + 3 PRs + 3 merges = **17 contributions**
    - **Stage 2 (GitHub Actions CI/CD & Release Automation):** 3 PRs, 9 atomic commits + 3 PRs + 3 merges = **15 contributions**
    - **Stage 3 (v1.1 Features & Remotion Social Cuts):** 4 PRs, 14 atomic commits + 4 PRs + 4 merges = **22 contributions**
- **Locked Visual & Copy Rules:**
  - Concise English across UI, READMEs, and Remotion cuts.
  - Studio Reading palette: Dark (`#141416`, `#1C1C20`, `#242429`, `#2E2E35`, `#E8E6E1`, `#9F9DA6`, `#E09132`) and Paper Light (`#F4F2EC`, `#FBFBF9`, `#EAE7DF`, `#DFDCD2`, `#232220`, `#65635D`, `#B86B11`).
  - Zero em-dashes (`—`) or en-dashes (`–`) in `klipstash-landing` UI copy, docs, and Remotion compositions.
  - Zero CSS transitions/animations inside `src/remotion/**` (frame-driven `useCurrentFrame()` + `interpolate()` / `Easing.spring()` only).
  - Strict TDD (`test-driven-development`) for all new logic modules in Stage 2 and Stage 3 (`generate-checksums`, `markdownExport`, `checkRelease`, `socialTimeline`).
  - Security gates (`sast-analyzers`): `npm audit --omit=dev --audit-level=high` must exit 0; SSRF/URL validation on external fetches; safe filename sanitization on Markdown exports; zero raw HTML injection.

---

## Stage Overview & Contribution Map

| Stage | Scope | Repo(s) | PRs | Atomic Commits | Est. GH Contributions |
|---|---|---|---:|---:|---:|
| **Stage 1** | Visual README Showcase, `docs/UI.md`, SEO/OG Meta & Deploy Setup (GitHub Pages + Vercel) | Both | 3 (PR A, B, C) | 11 | **17** |
| **Stage 2** | GitHub Actions CI Gates, SHA-256 Checksum Tooling & Tag-Triggered Windows Release Workflow | Both | 3 (PR D, E, F) | 9 | **15** |
| **Stage 3** | v1.1 Markdown Export (TDD), Release Update Checker (TDD), Remotion 9:16 + 1:1 Launch Pack & v1.1.0 Release | Both | 4 (PR G, H, I, J) | 14 | **22** |

---

## Stage 1: Go-Live, Visual Docs & Landing Deploy Readiness (17 Contributions)

### Task 1 (PR A — `ALIFKA-HUB/klipstash`): Desktop App Screenshots, `docs/UI.md`, Showcase `README.md` & Plan

**Branch:** `docs/readme-and-ui-showcase` (base: `main`)

**Files:**
- Copy into `docs/screenshots/`: `app-vault-dark.png`, `app-vault-drawer-dark.png`, `app-vault-light.png`, `app-settings-dark.png`, `app-capture-dark.png`, `app-capture-light.png` (from `C:\Users\ASUS\.gemini\antigravity\brain\97be241e-5f3d-4c71-bf32-8e6b0bfb8958\ui-screenshots\`)
- Create: `docs/UI.md`
- Create: `README.md`
- Commit: `docs/superpowers/plans/2026-12-07-post-v1-staged-roadmap.md`

**Interfaces:**
- Consumes: 6 verified Electron 45.6.1 desktop PNGs and `src/renderer/styles/tokens.css`
- Produces: GitHub-renderable visual showcase `README.md` and `docs/UI.md`

- [x] **Step 1: Create branch and commit the staged roadmap plan**

```powershell
Set-Location 'C:\Users\ASUS\Documents\ALIFKA\PROJECT\DesktopApp\KlipStash'
git checkout main
git pull --ff-only origin main
git checkout -b docs/readme-and-ui-showcase
git add docs/superpowers/plans/2026-12-07-post-v1-staged-roadmap.md
git commit -m "docs: add post-v1 staged implementation roadmap plan"
```

- [x] **Step 2: Copy the 6 verified Electron UI screenshots into `docs/screenshots/` and commit**

```powershell
New-Item -ItemType Directory -Force -Path 'docs\screenshots' | Out-Null
$src = 'C:\Users\ASUS\.gemini\antigravity\brain\97be241e-5f3d-4c71-bf32-8e6b0bfb8958\ui-screenshots'
foreach ($f in @('app-vault-dark.png','app-vault-drawer-dark.png','app-vault-light.png','app-settings-dark.png','app-capture-dark.png','app-capture-light.png')) {
  Copy-Item (Join-Path $src $f) (Join-Path 'docs\screenshots' $f) -Force
}
git add docs/screenshots/*.png
git commit -m "docs: add desktop UI screenshots for Vault, Drawer, Quick Capture, and Settings"
```

- [x] **Step 3: Create `docs/UI.md` with relative image links (`./screenshots/*.png`), token table, component inventory, and shortcut matrix**

Create `docs/UI.md` documenting:
- Hybrid surface rules (`.popup-glass` Frosted Glass on Quick Capture + Solid Matte on Vault)
- Exact Dark (`#141416`..`#E09132`) and Paper Light (`#F4F2EC`..`#B86B11`) CSS token table
- Relative markdown images (`![Vault Dark](./screenshots/app-vault-dark.png)`, etc.) for all 6 screenshots
- Component responsibility table (`QuickCaptureApp`, `VaultApp`, `TopCommandBar`, `LeftRail`, `NoteCard`, `SmartLinkCard`, `NoteDetailDrawer`, `SettingsModal`, `MarkdownContent`)
- Full keyboard shortcut matrix (`Ctrl+Shift+Space`, `Ctrl+K`, `Ctrl+Enter`, `Ctrl+V`, layered `Esc`)

Commit:
```powershell
git add docs/UI.md
git commit -m "docs: add Studio Reading UI system and component guide"
```

- [x] **Step 4: Create showcase `README.md` with hero Vault preview, download link, security summary, and build commands**

Create `README.md` containing:
- Brand header (`KlipStash — Catch fast. Find anytime.`) + direct link to `https://github.com/ALIFKA-HUB/klipstash/releases/latest`
- Embedded `docs/screenshots/app-vault-dark.png`, `docs/screenshots/app-capture-dark.png`, and `docs/screenshots/app-vault-drawer-dark.png`
- Core capabilities (GitHub REST API Smart Cards, Threads/X login-wall fallback, YouTube oEmbed, Live Duplicate Link Guard, Inbox/Done triage, Local SQLite WASM + `.zip` backup)
- Security architecture (`sandbox: true`, `contextIsolation: true`, `klip-media://` flat UUID guard, DNS SSRF + 3-hop redirect blocker, Zip-Slip + `PRAGMA integrity_check` guard)
- Local development and Windows Portable `.exe` packaging commands (`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run package:win`)

Verify & commit:
```powershell
npm test; if ($LASTEXITCODE -ne 0) { exit 1 }
git add README.md
git commit -m "docs: add KlipStash README with visual showcase and Windows download guide"
```

- [x] **Step 5: Push PR A and merge to `main` via `--merge`**

```powershell
git push -u origin docs/readme-and-ui-showcase
gh pr create --base main --head docs/readme-and-ui-showcase --title "docs: add desktop UI screenshots, docs/UI.md, and showcase README" --body "Adds verified Electron desktop UI screenshots, Studio Reading design guide, post-v1 staged roadmap plan, and visual README with Windows Portable download link."
gh pr merge --merge --delete-branch
git checkout main
git pull --ff-only origin main
```

---

### Task 2 (PR B — `ALIFKA-HUB/klipstash-landing`): Landing Screenshots, `docs/UI.md`, README Previews & SEO/OG Metadata (TDD)

**Branch:** `feat/seo-og-and-ui-docs` (base: `main`)

**Files:**
- Copy into `docs/screenshots/`: `landing-hero-dark.png`, `landing-hero-light.png`, `landing-remotion-dark.png`, `landing-scenarios-dark.png`, `landing-privacy-footer-dark.png`, `landing-mobile-dark.png`
- Create: `docs/UI.md`
- Modify: `README.md`
- Modify: `index.html` (Open Graph `og:title`, `og:description`, `og:type`, `og:image`, `twitter:card`, `twitter:image`, `theme-color`)
- Create: `public/robots.txt`
- Test: `tests/seo.test.ts`

**Interfaces:**
- Consumes: `index.html`, `public/media/klipstash-poster.png`, `public/favicon.svg`
- Produces: Complete OG/Twitter social cards, `public/robots.txt`, verified `tests/seo.test.ts`, and visual `README.md` + `docs/UI.md`

- [x] **Step 1: Create branch and commit the 6 verified Landing screenshots**

```powershell
Set-Location 'C:\Users\ASUS\Documents\ALIFKA\PROJECT\WebApp\klipstash-landing'
git checkout main
git pull --ff-only origin main
git checkout -b feat/seo-og-and-ui-docs
New-Item -ItemType Directory -Force -Path 'docs\screenshots' | Out-Null
$src = 'C:\Users\ASUS\.gemini\antigravity\brain\97be241e-5f3d-4c71-bf32-8e6b0bfb8958\ui-screenshots'
foreach ($f in @('landing-hero-dark.png','landing-hero-light.png','landing-remotion-dark.png','landing-scenarios-dark.png','landing-privacy-footer-dark.png','landing-mobile-dark.png')) {
  Copy-Item (Join-Path $src $f) (Join-Path 'docs\screenshots' $f) -Force
}
git add docs/screenshots/*.png
git commit -m "docs: add landing page UI screenshots for Hero, Remotion, Scenarios, and Mobile"
```

- [x] **Step 2: Create `docs/UI.md` and embed visual previews in `README.md` (zero em/en-dashes)**

Add relative links to `./screenshots/landing-hero-dark.png`, `./screenshots/landing-remotion-dark.png`, `./screenshots/landing-scenarios-dark.png`, and `./screenshots/landing-mobile-dark.png` inside `docs/UI.md` and `README.md`.

```powershell
git add docs/UI.md README.md
git commit -m "docs: add landing UI guide and embed visual previews in README"
```

- [x] **Step 3: Write failing SEO metadata & public asset test in `tests/seo.test.ts` (RED)**

```ts
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(process.cwd())

describe('Landing SEO and social card metadata', () => {
  it('declares Open Graph, Twitter Card, and theme-color metadata in index.html', () => {
    const html = readFileSync(resolve(ROOT, 'index.html'), 'utf8')
    expect(html).toContain('property="og:title"')
    expect(html).toContain('property="og:description"')
    expect(html).toContain('property="og:type"')
    expect(html).toContain('property="og:image"')
    expect(html).toContain('name="twitter:card" content="summary_large_image"')
    expect(html).toContain('name="theme-color" content="#141416"')
    expect(html).not.toMatch(/[\u2013\u2014]/)
  })

  it('ships robots.txt, favicon.svg, and 1080p poster image under public/', () => {
    expect(existsSync(resolve(ROOT, 'public/robots.txt'))).toBe(true)
    expect(existsSync(resolve(ROOT, 'public/favicon.svg'))).toBe(true)
    expect(existsSync(resolve(ROOT, 'public/media/klipstash-poster.png'))).toBe(true)
  })
})
```

Run: `npx vitest run tests/seo.test.ts` -> Expected: FAIL (missing `og:title` and `public/robots.txt`).

- [x] **Step 4: Update `index.html` with OG/Twitter metadata + relative `./favicon.svg` and create `public/robots.txt` (GREEN)**

Update `index.html` head tags:
```html
    <meta name="theme-color" content="#141416" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="KlipStash - Catch fast. Find anytime." />
    <meta
      property="og:description"
      content="Local-first Windows quick capture and visual research vault. Save GitHub repos, Threads posts, YouTube talks, and screenshots to offline SQLite with one hotkey."
    />
    <meta property="og:image" content="./media/klipstash-poster.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="KlipStash - Catch fast. Find anytime." />
    <meta
      name="twitter:description"
      content="Local-first Windows quick capture and visual research vault powered by offline SQLite."
    />
    <meta name="twitter:image" content="./media/klipstash-poster.png" />
    <link rel="icon" type="image/svg+xml" href="./favicon.svg" />
```

Create `public/robots.txt`:
```text
User-agent: *
Allow: /
```

Run `npx vitest run tests/seo.test.ts` -> Expected: PASS (2/2).

Commit SEO assets and tests cleanly in 2 atomic commits:
```powershell
git add index.html public/robots.txt
git commit -m "feat(seo): add Open Graph, Twitter Card, theme-color meta, and robots.txt"
git add tests/seo.test.ts
git commit -m "test(seo): add HTML social metadata and public media asset verification tests"
```

- [x] **Step 5: Verify full suite, push PR B, and merge to `main` via `--merge`**

```powershell
npm test; if ($LASTEXITCODE -ne 0) { exit 1 }
npm run typecheck; if ($LASTEXITCODE -ne 0) { exit 1 }
npm run lint; if ($LASTEXITCODE -ne 0) { exit 1 }
npm run build; if ($LASTEXITCODE -ne 0) { exit 1 }
git push -u origin feat/seo-og-and-ui-docs
gh pr create --base main --head feat/seo-og-and-ui-docs --title "feat(seo): add Open Graph social cards, robots.txt, and visual UI docs" --body "Adds 6 Retina landing screenshots, docs/UI.md, README visual showcase, Open Graph / Twitter Card metadata, public/robots.txt, and SEO Vitest checks."
gh pr merge --merge --delete-branch
git checkout main
git pull --ff-only origin main
```

---

### Task 3 (PR C — `ALIFKA-HUB/klipstash-landing`): Production Deploy Config (Vercel Security Headers + GitHub Pages Workflow)

**Branch:** `feat/deploy-config` (base: `main`)

**Files:**
- Create: `vercel.json`
- Modify: `vite.config.ts`
- Modify: `src/components/RemotionShowcaseSection.tsx:29-31`
- Create: `.github/workflows/deploy-pages.yml`

**Interfaces:**
- Consumes: `import.meta.env.BASE_URL` in Vite build
- Produces: Zero-404 subpath-compatible Vite build (`GITHUB_PAGES=true npm run build`), production `vercel.json` headers, and automated `.github/workflows/deploy-pages.yml`

- [x] **Step 1: Create branch and add `vercel.json` with strict security & immutable asset cache headers**

Create `vercel.json`:
```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": "vite",
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "headers": [
    {
      "source": "/assets/(.*)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }
      ]
    },
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "X-Frame-Options", "value": "DENY" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
        { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=()" }
      ]
    }
  ]
}
```

```powershell
git checkout -b feat/deploy-config
git add vercel.json
git commit -m "chore(deploy): add Vercel security headers and immutable asset caching config"
```

- [x] **Step 2: Support configurable Vite base path for GitHub Pages and Vercel**

Update `vite.config.ts`:
```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const basePath = process.env.VITE_BASE_PATH ?? '/'

export default defineConfig({
  base: basePath,
  plugins: [react(), tailwindcss()]
})
```

Update `src/components/RemotionShowcaseSection.tsx` line 30 so the poster resolves under any base path:
```tsx
const POSTER_SRC = `${import.meta.env.BASE_URL}media/klipstash-poster.png`
```
(Replace `src="/media/klipstash-poster.png"` with `src={POSTER_SRC}`.)

Verify both root build (`npm run build`) and subpath build (`$env:VITE_BASE_PATH='/klipstash-landing/'; npm run build; Remove-Item Env:VITE_BASE_PATH`):
```powershell
npm run typecheck; npm run lint; npm run build
git add vite.config.ts src/components/RemotionShowcaseSection.tsx
git commit -m "chore(deploy): support configurable Vite base path for GitHub Pages and Vercel"
```

- [x] **Step 3: Add `.github/workflows/deploy-pages.yml` and commit**

Create `.github/workflows/deploy-pages.yml`:
```yaml
name: Deploy Landing Page to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - name: Install dependencies
        run: npm ci
      - name: Run quality checks
        run: |
          npm test
          npm run typecheck
          npm run lint
      - name: Build static bundle for GitHub Pages
        env:
          VITE_BASE_PATH: /klipstash-landing/
        run: npm run build
      - name: Upload Pages artifact
        uses: actions/upload-pages-artifact@v3
        with:
          path: ./dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
```

```powershell
git add .github/workflows/deploy-pages.yml
git commit -m "ci(deploy): add GitHub Pages deployment workflow for landing page"
```

- [x] **Step 4: Push PR C, merge to `main`, and (with user confirmation) flip visibility / activate live deployment**

```powershell
git push -u origin feat/deploy-config
gh pr create --base main --head feat/deploy-config --title "feat(deploy): add Vercel headers, subpath base config, and GitHub Pages workflow" --body "Configures production security headers for Vercel, subpath-safe BASE_URL asset resolution for /klipstash-landing/, and automated GitHub Pages deployment on push to main."
gh pr merge --merge --delete-branch
git checkout main
git pull --ff-only origin main
```

---

## Stage 2: GitHub Actions CI/CD & Automated Windows Release (15 Contributions)

### Task 4 (PR D — `ALIFKA-HUB/klipstash`): Desktop App CI Workflow & README Status Badges

**Branch:** `ci/quality-gates` (base: `main`)

**Files:**
- Create: `.github/workflows/ci.yml`
- Modify: `README.md`

- [x] **Step 1: Create `.github/workflows/ci.yml` with Node/Electron test, typecheck, lint, and build jobs**

```yaml
name: Desktop App CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

jobs:
  verify:
    runs-on: windows-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - name: Install dependencies
        run: npm ci
      - name: Run unit tests
        run: npm test
      - name: Run TypeScript typecheck
        run: npm run typecheck
      - name: Run ESLint security and style checks
        run: npm run lint
      - name: Build Electron bundles
        run: npm run build
```

Commit:
```powershell
git checkout -b ci/quality-gates
git add .github/workflows/ci.yml
git commit -m "ci: add Windows GitHub Actions workflow for tests, typecheck, lint, and Electron build"
```

- [x] **Step 2: Add production `npm audit --omit=dev --audit-level=high` and icon asset check to `.github/workflows/ci.yml`**

Append steps to `verify` job:
```yaml
      - name: Production dependency audit
        run: npm audit --omit=dev --audit-level=high
      - name: Verify brand icons exist
        shell: pwsh
        run: |
          if (-not (Test-Path 'resources/icon.png') -or -not (Test-Path 'resources/icon.ico')) {
            throw 'Missing resources/icon.png or resources/icon.ico'
          }
```

Commit:
```powershell
git add .github/workflows/ci.yml
git commit -m "ci: add production npm audit gate and brand icon verification step"
```

- [x] **Step 3: Add CI workflow badge and verification section to `README.md`, then push & merge PR D (`--merge`)**

```powershell
git add README.md
git commit -m "docs: add GitHub Actions CI badge and verification notes to README"
git push -u origin ci/quality-gates
gh pr create --base main --head ci/quality-gates --title "ci: add Windows quality gates, prod audit, and CI badge" --body "Adds GitHub Actions CI on windows-latest running unit tests, typecheck, ESLint security checks, Electron build, and production audit."
gh pr merge --merge --delete-branch
git checkout main
git pull --ff-only origin main
```

---

### Task 5 (PR E — `ALIFKA-HUB/klipstash`): SHA-256 Checksum Generator (TDD) & Tag-Triggered Windows Release Workflow

**Branch:** `ci/windows-release-automation` (base: `main`)

**Files:**
- Create: `scripts/generate-checksums.mjs`
- Test: `tests/checksums.test.ts`
- Create: `.github/workflows/release-win.yml`
- Create: `CHANGELOG.md`

**Interfaces:**
- Produces: `scripts/generate-checksums.mjs` exporting `computeSha256File(filePath: string): string` and `writeChecksumsFile(filePaths: string[], outputPath: string): string` + CLI runner.

- [x] **Step 1: Write failing unit tests in `tests/checksums.test.ts` (RED)**

```ts
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { computeSha256File, writeChecksumsFile } from '../scripts/generate-checksums.mjs'

let dir = ''

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'klipstash-sha-'))
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('generate-checksums', () => {
  it('computes deterministic SHA-256 hex digest and writes SHA256SUMS format', () => {
    const sample = join(dir, 'KlipStash-Portable-1.0.0.exe')
    writeFileSync(sample, 'klipstash-binary-fixture', 'utf8')
    const hash = computeSha256File(sample)
    expect(hash).toMatch(/^[a-f0-9]{64}$/)

    const out = join(dir, 'SHA256SUMS.txt')
    writeChecksumsFile([sample], out)
    expect(readFileSync(out, 'utf8')).toBe(`${hash}  KlipStash-Portable-1.0.0.exe\n`)
  })
})
```

Run: `npx vitest run tests/checksums.test.ts` -> Expected: FAIL (module not found).

- [x] **Step 2: Implement `scripts/generate-checksums.mjs` (GREEN) and commit**

```js
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export function computeSha256File(filePath) {
  const bytes = readFileSync(filePath)
  return createHash('sha256').update(bytes).digest('hex')
}

export function writeChecksumsFile(filePaths, outputPath) {
  const lines = filePaths.map((fp) => `${computeSha256File(fp)}  ${basename(fp)}`)
  const content = `${lines.join('\n')}\n`
  writeFileSync(outputPath, content, 'utf8')
  return content
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  const args = process.argv.slice(2)
  if (args.length < 2) {
    console.error('Usage: node scripts/generate-checksums.mjs <output-file> <artifact...>')
    process.exit(1)
  }
  const [outputPath, ...artifacts] = args
  writeChecksumsFile(artifacts, outputPath)
}
```

Run `npx vitest run tests/checksums.test.ts`, `npm run typecheck`, `npm run lint` -> Expected: PASS.
Commit:
```powershell
git checkout -b ci/windows-release-automation
git add scripts/generate-checksums.mjs tests/checksums.test.ts
git commit -m "chore(release): add SHA-256 checksum generator script with TDD tests"
```

- [x] **Step 3: Create `.github/workflows/release-win.yml` and commit**

```yaml
name: Release Windows Portable

on:
  push:
    tags:
      - 'v*'

permissions:
  contents: write

jobs:
  release-win:
    runs-on: windows-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - name: Install dependencies
        run: npm ci
      - name: Verify tests, types, and lint
        run: |
          npm test
          npm run typecheck
          npm run lint
      - name: Build and package Windows x64 Portable .exe
        run: npm run package:win
      - name: Generate SHA256SUMS.txt
        shell: pwsh
        run: |
          $exe = Get-ChildItem dist\KlipStash-Portable-*.exe | Select-Object -First 1
          if (-not $exe) { throw 'Portable .exe not found in dist/' }
          node scripts/generate-checksums.mjs dist/SHA256SUMS.txt $exe.FullName
      - name: Publish GitHub Release
        env:
          GH_TOKEN: ${{ github.token }}
        shell: pwsh
        run: |
          $exe = Get-ChildItem dist\KlipStash-Portable-*.exe | Select-Object -First 1
          gh release create "${{ github.ref_name }}" $exe.FullName dist/SHA256SUMS.txt --title "KlipStash ${{ github.ref_name }}" --generate-notes
```

```powershell
git add .github/workflows/release-win.yml
git commit -m "ci: add tag-triggered Windows Portable .exe GitHub Release workflow"
```

- [x] **Step 4: Add `CHANGELOG.md`, push PR E, and merge to `main` via `--merge`**

Create `CHANGELOG.md` documenting `v1.0.0` (2026-12-06) release items and `Unreleased` section.

```powershell
git add CHANGELOG.md
git commit -m "docs: add CHANGELOG.md with v1.0.0 release notes"
git push -u origin ci/windows-release-automation
gh pr create --base main --head ci/windows-release-automation --title "ci: add automated Windows portable release workflow, SHA-256 checksums, and changelog" --body "Adds TDD SHA-256 checksum generator, tag-triggered windows-latest release workflow uploading Portable .exe + SHA256SUMS.txt, and CHANGELOG.md."
gh pr merge --merge --delete-branch
git checkout main
git pull --ff-only origin main
```

---

### Task 6 (PR F — `ALIFKA-HUB/klipstash-landing`): Landing CI Workflow & Automated Brand/Copy Regression Guard

**Branch:** `ci/landing-quality-gates` (base: `main`)

**Files:**
- Create: `scripts/check-copy.mjs`
- Modify: `package.json` (add `"check:copy": "node scripts/check-copy.mjs"`)
- Create: `.github/workflows/ci.yml`
- Modify: `README.md`

- [x] **Step 1: Add `scripts/check-copy.mjs` enforcing zero em/en-dashes and zero placeholder tokens across `index.html`, `src/`, `README.md`, and `docs/UI.md`**

```js
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'

const ROOT = process.cwd()
const TARGETS = ['index.html', 'README.md', 'docs/UI.md', 'src']
const ALLOWED_EXT = new Set(['.ts', '.tsx', '.css', '.html', '.md'])
const BANNED_DASH = /[\u2013\u2014]/

function collectFiles(targetPath) {
  const full = resolve(ROOT, targetPath)
  const stat = statSync(full)
  if (stat.isFile()) return [full]
  const out = []
  for (const entry of readdirSync(full)) {
    const next = join(full, entry)
    const nextStat = statSync(next)
    if (nextStat.isDirectory()) out.push(...collectFiles(next))
    else if (ALLOWED_EXT.has(extname(entry))) out.push(next)
  }
  return out
}

const failures = []
for (const target of TARGETS) {
  for (const file of collectFiles(target)) {
    const content = readFileSync(file, 'utf8')
    if (BANNED_DASH.test(content)) {
      failures.push(`Em/en-dash detected in ${file}`)
    }
  }
}

if (failures.length > 0) {
  for (const msg of failures) console.error(msg)
  process.exit(1)
}
console.log('Copy hygiene check passed: 0 em/en-dashes found.')
```

Add `"check:copy": "node scripts/check-copy.mjs"` to `package.json`, run `npm run check:copy` (exit 0), and commit:
```powershell
git checkout -b ci/landing-quality-gates
git add scripts/check-copy.mjs package.json
git commit -m "ci: add automated copy hygiene regression check script"
```

- [x] **Step 2: Create `.github/workflows/ci.yml` running tests, typecheck, lint, copy check, prod audit, Vite build, and Remotion composition verification**

```yaml
name: Landing Page CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

concurrency:
  group: landing-ci-${{ github.ref }}
  cancel-in-progress: true

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - name: Install dependencies
        run: npm ci
      - name: Run Vitest unit tests
        run: npm test
      - name: Run TypeScript typecheck
        run: npm run typecheck
      - name: Run ESLint security and style checks
        run: npm run lint
      - name: Run copy hygiene check
        run: npm run check:copy
      - name: Production dependency audit
        run: npm audit --omit=dev --audit-level=high
      - name: Build production Vite bundle
        run: npm run build
      - name: Verify Remotion compositions
        run: npx remotion compositions src/remotion/index.ts
```

```powershell
git add .github/workflows/ci.yml
git commit -m "ci: add GitHub Actions workflow for tests, lint, audit, Vite build, and Remotion checks"
```

- [x] **Step 3: Update `README.md` with CI status badge, push PR F, and merge to `main` via `--merge`**

```powershell
git add README.md
git commit -m "docs: add CI badge and copy hygiene check command to README"
git push -u origin ci/landing-quality-gates
gh pr create --base main --head ci/landing-quality-gates --title "ci: add landing CI quality gates and automated copy hygiene check" --body "Adds GitHub Actions CI running tests, typecheck, ESLint, copy check, prod audit, Vite build, and Remotion composition verification."
gh pr merge --merge --delete-branch
git checkout main
git pull --ff-only origin main
```

---

## Stage 3: v1.1 High-Value Features & Remotion Social Launch Pack (22 Contributions)

### Task 7 (PR G — `ALIFKA-HUB/klipstash`): Obsidian-Friendly Markdown Note Export (TDD)

**Branch:** `feat/markdown-export` (base: `main`)

**Files:**
- Create: `src/main/storage/markdownExport.ts`
- Test: `tests/markdownExport.test.ts`
- Modify: `src/shared/types.ts` (add `MarkdownExportResult`)
- Modify: `src/shared/ipc.ts` (add `NOTES_EXPORT_MARKDOWN` + `exportNoteMarkdown(id: string): Promise<MarkdownExportResult>`)
- Modify: `src/main/ipcHandlers.ts`
- Modify: `src/preload/index.ts`
- Modify: `src/renderer/vault/NoteDetailDrawer.tsx`

**Interfaces:**
- Consumes: `NoteRecord` from `src/shared/types.ts`
- Produces:
  - `serializeNoteToMarkdown(note: NoteRecord): string` (YAML frontmatter `id`, `status`, `pinned`, `created_at`, `updated_at`, `tags` + Markdown body + formatted `## Links` + `## Attachments`)
  - `buildSafeMarkdownFilename(note: NoteRecord): string` (strips Windows illegal chars `<>:"/\|?*`, enforces `.md`, max 64 chars)
  - `window.klipApi.exportNoteMarkdown(id: string): Promise<MarkdownExportResult>`

- [x] **Step 1: Write failing tests in `tests/markdownExport.test.ts` (RED)**

```ts
import { describe, expect, it } from 'vitest'
import { buildSafeMarkdownFilename, serializeNoteToMarkdown } from '../src/main/storage/markdownExport'
import type { NoteRecord } from '../src/shared/types'

const sampleNote: NoteRecord = {
  id: 'note-123',
  body: 'Evaluate https://github.com/vercel/ai #ai-sdk',
  status: 'inbox',
  pinned: true,
  tags: ['ai-sdk', 'research'],
  links: [
    {
      id: 'lnk-1',
      url: 'https://github.com/vercel/ai',
      normalizedUrl: 'https://github.com/vercel/ai',
      domain: 'github.com',
      source: 'GitHub',
      title: 'vercel/ai',
      description: 'The AI Toolkit for TypeScript',
      imageUrl: null,
      meta: { kind: 'github', ownerRepo: 'vercel/ai', stars: 14800, language: 'TypeScript' },
      fetchStatus: 'ok'
    }
  ],
  attachments: [],
  createdAt: Date.UTC(2026, 11, 6, 10, 0, 0),
  updatedAt: Date.UTC(2026, 11, 6, 10, 5, 0)
}

describe('markdownExport', () => {
  it('serializes YAML frontmatter, body, and smart link summary cleanly', () => {
    const md = serializeNoteToMarkdown(sampleNote)
    expect(md).toContain('---\nid: note-123\nstatus: inbox\npinned: true')
    expect(md).toContain('  - ai-sdk\n  - research')
    expect(md).toContain('Evaluate https://github.com/vercel/ai #ai-sdk')
    expect(md).toContain('## Links')
    expect(md).toContain('[vercel/ai](https://github.com/vercel/ai)')
  })

  it('builds Windows-safe slugged .md filename', () => {
    const file = buildSafeMarkdownFilename({ ...sampleNote, body: 'Test: <bad>/file*name? #tag' })
    expect(file).toMatch(/^[a-z0-9-]+\.md$/)
    expect(file).not.toMatch(/[<>:"/\\|?*]/)
  })
})
```

Run `npx vitest run tests/markdownExport.test.ts` -> Expected: FAIL. Commit test file only AFTER implementation or commit RED+GREEN cleanly per step:
- Commit 1: `test(export): add TDD tests for Markdown frontmatter serializer and safe filenames` (paired cleanly or immediately followed by implementation commit)
- Commit 2: `feat(export): implement pure Markdown serializer with YAML frontmatter and Windows-safe filenames` (`src/main/storage/markdownExport.ts`)
- Commit 3: `feat(ipc): expose NOTES_EXPORT_MARKDOWN save dialog handler and preload method` (`src/shared/types.ts`, `src/shared/ipc.ts`, `src/main/ipcHandlers.ts`, `src/preload/index.ts`)
- Commit 4: `feat(vault): add Export .md action in NoteDetailDrawer` (`src/renderer/vault/NoteDetailDrawer.tsx`)
- Verify `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` -> push PR G and merge `--merge`.

---

### Task 8 (PR H — `ALIFKA-HUB/klipstash`): Lightweight GitHub Releases Update Checker (TDD)

**Branch:** `feat/release-update-checker` (base: `main`)

**Files:**
- Create: `src/main/updater/checkRelease.ts`
- Test: `tests/updateChecker.test.ts`
- Modify: `src/shared/types.ts` (add `UpdateCheckResult`)
- Modify: `src/shared/ipc.ts` (add `APP_CHECK_UPDATES` + `checkForUpdates(): Promise<UpdateCheckResult>`)
- Modify: `src/main/ipcHandlers.ts`
- Modify: `src/preload/index.ts`
- Modify: `src/renderer/vault/SettingsModal.tsx`

**Interfaces:**
- Produces:
  - `compareSemver(current: string, latest: string): -1 | 0 | 1`
  - `checkLatestGitHubRelease(currentVersion: string, options?: { fetchImpl?: typeof fetch; timeoutMs?: number }): Promise<UpdateCheckResult>` (strictly fetches pinned HTTPS URL `https://api.github.com/repos/ALIFKA-HUB/klipstash/releases/latest`, 5s timeout, 128 KB stream cap, validates release `html_url` starts with `https://github.com/ALIFKA-HUB/klipstash/releases/`)
  - Settings UI button `Check for Updates` showing `Up to date (v1.0.0)` or `Update available (vX.Y.Z)` with safe `Open Release` external link button.

**Atomic Commits (4 commits + PR H + merge = 6 contributions):**
1. `test(updater): add TDD tests for semver comparison and GitHub release response parser`
2. `feat(updater): implement timeout-capped GitHub Releases latest version checker`
3. `feat(ipc): expose APP_CHECK_UPDATES IPC route and preload bridge`
4. `feat(settings): add Check for Updates control in SettingsModal`

- [x] **Completed:** SemVer comparator, timeout/size-capped GitHub Releases checker (`tests/updateChecker.test.ts`), `APP_CHECK_UPDATES` IPC route, and `SettingsModal` Check for Updates card merged into `main`.

---

### Task 9 (PR I — `ALIFKA-HUB/klipstash-landing`): Remotion 9:16 Vertical Reel & 1:1 Square Promo Cuts

**Branch:** `feat/remotion-social-cuts` (base: `main`)

**Files:**
- Create: `src/remotion/social/socialTimeline.ts` (`VERTICAL_WIDTH = 1080`, `VERTICAL_HEIGHT = 1920`, `SQUARE_SIZE = 1080`, `SOCIAL_FPS = 60`, `SOCIAL_DURATION_FRAMES = 720` / 12.00s)
- Create: `src/remotion/social/VerticalCanvas.tsx`
- Create: `src/remotion/social/KlipStashVerticalReel.tsx` (1080×1920 @ 60fps portrait composition for Reels/Shorts/TikTok)
- Create: `src/remotion/social/KlipStashSquareCut.tsx` (1080×1080 @ 60fps square composition for Threads/X/LinkedIn)
- Modify: `src/remotion/Root.tsx` (add `<Folder name="Social">` registering `KlipStashVerticalReel` and `KlipStashSquareCut` with inline metadata)
- Modify: `package.json` (add `"remotion:render:vertical"` and `"remotion:render:square"`)
- Test: `tests/socialCompositions.test.ts`

**Atomic Commits (5 commits + PR I + merge = 7 contributions):**
1. `feat(remotion): add 1080x1920 and 1080x1080 social timeline constants and VerticalCanvas`
2. `feat(remotion): build 9:16 KlipStashVerticalReel 60fps portrait launch film`
3. `feat(remotion): build 1:1 KlipStashSquareCut 60fps Threads and X launch film`
4. `feat(remotion): register social compositions in Studio Root and add CLI render scripts`
5. `test(remotion): add aspect ratio and duration tests for vertical and square cuts`

Verify: `npx remotion compositions src/remotion/index.ts` lists 9 compositions (`KlipStashLaunchFilm`, `KlipStashLaunchFilmLight`, 5 scenes, `KlipStashVerticalReel`, `KlipStashSquareCut`), plus `npm test`, `npm run typecheck`, `npm run lint`, `npm run check:copy`, `npm run build`.

---

### Task 10 (PR J — `ALIFKA-HUB/klipstash`): Bump & Release `v1.1.0`

**Branch:** `release/v1.1.0` (base: `main`)

**Files:**
- Modify: `package.json` (`"version": "1.1.0"`), `package-lock.json`, `CHANGELOG.md`

- [x] **Step 1:** Bump version to `1.1.0`, update `CHANGELOG.md` with Markdown Export and Update Checker notes, run full verification (`npm test`, `npm run typecheck`, `npm run lint`, `npm audit --omit=dev --audit-level=high`, `npm run build`, `npm run package:win`), generate `dist/SHA256SUMS.txt`.
- [x] **Step 2:** Commit `chore(release): bump KlipStash to v1.1.0 and update CHANGELOG.md`, open PR J, merge `--merge` to `main`.
- [x] **Step 3:** Tag `v1.1.0` on `main` (`git tag v1.1.0 && git push origin v1.1.0`) — triggers automated `.github/workflows/release-win.yml` (or publish directly via `gh release create v1.1.0`).

---

## Self-Review Verification

- **Coverage:** Every option proposed (#1 Go-Live + README Showcase + Deploy, #2 GitHub Actions CI/CD + Release Automation, #3 v1.1 Features + Remotion Social Cuts) maps to concrete PRs and tasks.
- **Zero Placeholders:** Every task specifies exact paths, exact types/interfaces, runnable code/YAML/test blocks, and exact git/gh verification commands.
- **Type & Path Consistency:** `RemotionShowcaseSection.tsx` `BASE_URL` fix matches `vite.config.ts` `VITE_BASE_PATH`; `IPC.NOTES_EXPORT_MARKDOWN` & `IPC.APP_CHECK_UPDATES` extend existing `src/shared/ipc.ts` cleanly; `RemotionRoot` preserves inline metadata rules from `remotion-interactivity`.
- **Contribution Pacing:** Stage 1 (**17**), Stage 2 (**15**), Stage 3 (**22**) — all authentic atomic commits & merged PRs on `main`, executable across separate days for a consistent green streak.
