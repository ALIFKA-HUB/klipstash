import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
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
  it('computes deterministic SHA-256 hex digest matching Node crypto', () => {
    const sample = join(dir, 'KlipStash-Portable-1.0.0.exe')
    const payload = 'klipstash-binary-fixture'
    writeFileSync(sample, payload, 'utf8')

    const expected = createHash('sha256').update(payload, 'utf8').digest('hex')
    const hash = computeSha256File(sample)

    expect(hash).toMatch(/^[a-f0-9]{64}$/)
    expect(hash).toBe(expected)
  })

  it('writes standard SHA256SUMS format with two spaces and basenames for multiple artifacts', () => {
    const first = join(dir, 'KlipStash-Portable-1.0.0.exe')
    const second = join(dir, 'KlipStash-Notes.txt')
    writeFileSync(first, 'portable-exe-bytes', 'utf8')
    writeFileSync(second, 'release-notes-bytes', 'utf8')

    const hashFirst = computeSha256File(first)
    const hashSecond = computeSha256File(second)
    const out = join(dir, 'SHA256SUMS.txt')

    const content = writeChecksumsFile([first, second], out)
    const expected = `${hashFirst}  KlipStash-Portable-1.0.0.exe\n${hashSecond}  KlipStash-Notes.txt\n`

    expect(content).toBe(expected)
    expect(readFileSync(out, 'utf8')).toBe(expected)
  })

  it('supports direct CLI invocation and exits non-zero when arguments are missing', () => {
    const scriptPath = resolve(process.cwd(), 'scripts/generate-checksums.mjs')
    const sample = join(dir, 'KlipStash-Portable-1.0.0.exe')
    const out = join(dir, 'SHA256SUMS.txt')
    writeFileSync(sample, 'cli-fixture-bytes', 'utf8')

    execFileSync(process.execPath, [scriptPath, out, sample], { stdio: 'pipe' })
    const expectedHash = computeSha256File(sample)
    expect(readFileSync(out, 'utf8')).toBe(`${expectedHash}  KlipStash-Portable-1.0.0.exe\n`)

    expect(() =>
      execFileSync(process.execPath, [scriptPath, out], { stdio: 'pipe' })
    ).toThrow()
  })
})
