import { describe, expect, it } from 'vitest'
import {
  buildSafeMarkdownFilename,
  serializeNoteToMarkdown
} from '../src/main/storage/markdownExport'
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
    },
    {
      id: 'lnk-2',
      url: 'https://www.threads.net/@dev/post/abc',
      normalizedUrl: 'https://www.threads.net/@dev/post/abc',
      domain: 'threads.net',
      source: 'Threads',
      title: null,
      description: null,
      imageUrl: null,
      meta: { kind: 'social', handle: '@dev' },
      fetchStatus: 'failed'
    },
    {
      id: 'lnk-3',
      url: 'https://youtu.be/dQw4w9WgXcQ',
      normalizedUrl: 'https://youtube.com/watch?v=dQw4w9WgXcQ',
      domain: 'youtu.be',
      source: 'YouTube',
      title: 'Local-First Architecture Talk',
      description: 'YouTube · DevConf',
      imageUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
      meta: { kind: 'youtube', videoId: 'dQw4w9WgXcQ', channel: 'DevConf' },
      fetchStatus: 'ok'
    },
    {
      id: 'lnk-4',
      url: 'https://obsidian.md/help',
      normalizedUrl: 'https://obsidian.md/help',
      domain: 'obsidian.md',
      source: 'Web',
      title: 'Obsidian Help Guide',
      description: 'Official documentation for local Markdown vaults',
      imageUrl: null,
      meta: { kind: 'web' },
      fetchStatus: 'ok'
    }
  ],
  attachments: [
    {
      id: 'att-1',
      kind: 'image',
      originalName: 'screenshot.png',
      storedPath: '11111111-1111-1111-1111-111111111111.png',
      mimeType: 'image/png',
      sizeBytes: 245760,
      width: 1280,
      height: 720
    },
    {
      id: 'att-2',
      kind: 'file',
      originalName: 'architecture-spec.pdf',
      storedPath: '22222222-2222-2222-2222-222222222222.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1572864,
      width: null,
      height: null
    },
    {
      id: 'att-3',
      kind: 'file',
      originalName: 'notes.txt',
      storedPath: '33333333-3333-3333-3333-333333333333.txt',
      mimeType: 'text/plain',
      sizeBytes: 512,
      width: null,
      height: null
    }
  ],
  createdAt: Date.UTC(2026, 11, 6, 10, 0, 0),
  updatedAt: Date.UTC(2026, 11, 6, 10, 5, 0)
}

describe('markdownExport', () => {
  it('serializes YAML frontmatter, Markdown body, smart links, and attachments cleanly', () => {
    const md = serializeNoteToMarkdown(sampleNote)

    expect(md).toContain(
      [
        '---',
        'id: note-123',
        'status: inbox',
        'pinned: true',
        'created_at: 2026-12-06T10:00:00.000Z',
        'updated_at: 2026-12-06T10:05:00.000Z',
        'tags:',
        '  - ai-sdk',
        '  - research',
        '---'
      ].join('\n')
    )

    expect(md).toContain('Evaluate https://github.com/vercel/ai #ai-sdk')

    expect(md).toContain('## Links')
    expect(md).toContain('[vercel/ai](https://github.com/vercel/ai)')
    expect(md).toContain('TypeScript')
    expect(md).toContain('14,800 stars')
    expect(md).toContain('Threads')
    expect(md).toContain('@dev')
    expect(md).toContain('(https://www.threads.net/@dev/post/abc)')
    expect(md).toContain('[Local-First Architecture Talk](https://youtu.be/dQw4w9WgXcQ)')
    expect(md).toContain('DevConf')
    expect(md).toContain('[Obsidian Help Guide](https://obsidian.md/help)')

    expect(md).toContain('## Attachments')
    expect(md).toContain('screenshot.png')
    expect(md).toContain('image')
    expect(md).toContain('240.0 KB')
    expect(md).toContain('architecture-spec.pdf')
    expect(md).toContain('file')
    expect(md).toContain('1.5 MB')
    expect(md).toContain('notes.txt')
    expect(md).toContain('512 B')
    expect(md.endsWith('\n')).toBe(true)
  })

  it('omits empty Links and Attachments sections and formats empty tags as YAML empty list', () => {
    const minimal: NoteRecord = {
      ...sampleNote,
      id: 'plain-1',
      status: 'done',
      pinned: false,
      tags: [],
      links: [],
      attachments: [],
      body: 'Simple research summary.'
    }

    const md = serializeNoteToMarkdown(minimal)
    expect(md).toContain('tags: []')
    expect(md).toContain('status: done')
    expect(md).toContain('pinned: false')
    expect(md).toContain('Simple research summary.')
    expect(md).not.toContain('## Links')
    expect(md).not.toContain('## Attachments')
  })

  it('safely quotes special YAML scalars and escapes brackets in Markdown link titles', () => {
    const tricky: NoteRecord = {
      ...sampleNote,
      id: 'note:special\nline',
      tags: ['true', 'a: b'],
      links: [
        {
          id: 'lnk-x',
          url: 'https://example.com/a(1)',
          normalizedUrl: 'https://example.com/a(1)',
          domain: 'example.com',
          source: 'Web',
          title: 'Spec [v2]\nDraft',
          description: null,
          imageUrl: null,
          meta: { kind: 'web' },
          fetchStatus: 'ok'
        }
      ],
      attachments: []
    }

    const md = serializeNoteToMarkdown(tricky)
    expect(md).toContain('id: "note:special\\nline"')
    expect(md).toContain('  - "true"')
    expect(md).toContain('  - "a: b"')
    expect(md).toContain('[Spec \\[v2\\] Draft](https://example.com/a%281%29)')
  })

  it('builds Windows-safe slugged .md filename stripping illegal characters', () => {
    const file = buildSafeMarkdownFilename({
      ...sampleNote,
      body: 'Test: <bad>/file*name? "quoted" |pipe| #tag'
    })
    expect(file).toMatch(/^[a-z0-9-]+\.md$/)
    expect(file).not.toMatch(/[<>:"/\\|?*]/)
    expect(file.length).toBeLessThanOrEqual(64)
  })

  it('blocks Windows reserved device names regardless of casing', () => {
    const reserved = ['CON', 'PRN', 'AUX', 'NUL', 'COM1', 'COM9', 'LPT1', 'LPT9', 'con', 'nul']
    for (const name of reserved) {
      const file = buildSafeMarkdownFilename({ ...sampleNote, body: name })
      expect(file).toMatch(/^[a-z0-9-]+\.md$/)
      expect(file).not.toBe(`${name.toLowerCase()}.md`)
      expect(file.length).toBeLessThanOrEqual(64)
    }
  })

  it('clamps filename total length to at most 64 characters without trailing hyphens', () => {
    const longBody =
      'Architecting a resilient offline-first local SQLite desktop research vault with instant Markdown portability and zero telemetry'
    const file = buildSafeMarkdownFilename({ ...sampleNote, body: longBody })
    expect(file.length).toBeLessThanOrEqual(64)
    expect(file.endsWith('.md')).toBe(true)
    expect(file).not.toMatch(/-\.md$/)
    expect(file).toMatch(/^[a-z0-9-]+\.md$/)
  })

  it('falls back to klipstash-note-<shortId>.md when body has no slug characters', () => {
    const id = 'abcdef12-3456-7890-abcd-ef1234567890'
    expect(buildSafeMarkdownFilename({ ...sampleNote, id, body: '' })).toBe(
      'klipstash-note-abcdef12.md'
    )
    expect(buildSafeMarkdownFilename({ ...sampleNote, id, body: '   ??? *** ///   ' })).toBe(
      'klipstash-note-abcdef12.md'
    )
    expect(buildSafeMarkdownFilename({ ...sampleNote, id, body: '🚀✨ 日本語' })).toBe(
      'klipstash-note-abcdef12.md'
    )
  })
})
