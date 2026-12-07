import type { NoteAttachment, NoteLink, NoteRecord } from '../../shared/types'

const MAX_FILENAME_LENGTH = 64
const MARKDOWN_EXTENSION = '.md'
const MAX_STEM_LENGTH = MAX_FILENAME_LENGTH - MARKDOWN_EXTENSION.length

const SAFE_YAML_SCALAR_RE = /^[A-Za-z0-9._-]+$/
const YAML_RESERVED_LITERALS = new Set(['true', 'false', 'null', 'yes', 'no', 'on', 'off', '~'])
const WINDOWS_RESERVED_DEVICE_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

function formatYamlScalar(value: string): string {
  if (
    value.length > 0 &&
    SAFE_YAML_SCALAR_RE.test(value) &&
    !YAML_RESERVED_LITERALS.has(value.toLowerCase()) &&
    Number.isNaN(Number(value))
  ) {
    return value
  }
  return JSON.stringify(value)
}

function formatIsoTimestamp(ts: number): string {
  return Number.isFinite(ts) ? new Date(ts).toISOString() : new Date(0).toISOString()
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function escapeMarkdownLabel(value: string): string {
  return collapseWhitespace(value).replace(/[[\]]/g, (ch) => `\\${ch}`)
}

function escapeMarkdownUrl(url: string): string {
  return url
    .trim()
    .replace(/\s/g, '%20')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29')
}

function formatSocialHandle(handle: string | null): string | null {
  if (!handle) return null
  const clean = collapseWhitespace(handle)
  if (!clean) return null
  return clean.startsWith('@') ? clean : `@${clean}`
}

function formatLinkLine(link: NoteLink): string {
  const safeUrl = escapeMarkdownUrl(link.url)
  const details: string[] = [link.source]
  let rawLabel = link.title ?? link.domain

  if (link.meta.kind === 'github') {
    rawLabel = link.title ?? link.meta.ownerRepo ?? link.domain
    if (link.meta.language) {
      details.push(collapseWhitespace(link.meta.language))
    }
    if (link.meta.stars !== null && Number.isFinite(link.meta.stars)) {
      details.push(`${link.meta.stars.toLocaleString('en-US')} stars`)
    }
  } else if (link.meta.kind === 'social') {
    const handle = formatSocialHandle(link.meta.handle)
    rawLabel = link.title ?? (handle ? `${handle} on ${link.source}` : link.domain)
    if (handle) {
      details.push(handle)
    }
  } else if (link.meta.kind === 'youtube') {
    rawLabel = link.title ?? 'YouTube Video'
    if (link.meta.channel) {
      details.push(collapseWhitespace(link.meta.channel))
    }
  } else if (link.title && link.domain && link.title !== link.domain) {
    details.push(link.domain)
  }

  const label = escapeMarkdownLabel(rawLabel || link.url)
  const description = link.description ? collapseWhitespace(link.description) : ''
  const isRedundantYoutubeDesc =
    link.meta.kind === 'youtube' &&
    link.meta.channel !== null &&
    description === `YouTube · ${link.meta.channel}`

  const metaSuffix = details.length > 0 ? ` (${details.join(', ')})` : ''
  const descSuffix = description && !isRedundantYoutubeDesc ? ` - ${description}` : ''
  return `- [${label}](${safeUrl})${metaSuffix}${descSuffix}`
}

function formatAttachmentLine(attachment: NoteAttachment): string {
  const safeName = collapseWhitespace(attachment.originalName).replace(/`/g, "'") || 'attachment'
  const details: string[] = [attachment.kind, formatBytes(attachment.sizeBytes)]
  if (
    attachment.kind === 'image' &&
    attachment.width !== null &&
    attachment.height !== null &&
    attachment.width > 0 &&
    attachment.height > 0
  ) {
    details.push(`${attachment.width}x${attachment.height}`)
  }
  return `- \`${safeName}\` (${details.join(', ')})`
}

function buildFallbackFilename(noteId: string): string {
  const shortId = noteId
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 8)
  return `klipstash-note-${shortId || 'note'}${MARKDOWN_EXTENSION}`
}

/** Builds a Windows-safe, ASCII-slugged `.md` filename capped at 64 characters. */
export function buildSafeMarkdownFilename(note: NoteRecord): string {
  const firstLine =
    note.body
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? ''

  const asciiBase = firstLine
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[<>:"/\\|?*]/g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  if (!asciiBase) {
    return buildFallbackFilename(note.id)
  }

  let stem = WINDOWS_RESERVED_DEVICE_RE.test(asciiBase) ? `note-${asciiBase}` : asciiBase
  if (stem.length > MAX_STEM_LENGTH) {
    stem = stem.slice(0, MAX_STEM_LENGTH).replace(/-+$/, '')
  }

  if (!stem || WINDOWS_RESERVED_DEVICE_RE.test(stem)) {
    return buildFallbackFilename(note.id)
  }

  return `${stem}${MARKDOWN_EXTENSION}`
}

/** Serializes a KlipStash note into Obsidian-compatible Markdown with YAML frontmatter. */
export function serializeNoteToMarkdown(note: NoteRecord): string {
  const frontmatterLines = [
    '---',
    `id: ${formatYamlScalar(note.id)}`,
    `status: ${note.status}`,
    `pinned: ${note.pinned ? 'true' : 'false'}`,
    `created_at: ${formatIsoTimestamp(note.createdAt)}`,
    `updated_at: ${formatIsoTimestamp(note.updatedAt)}`
  ]

  if (note.tags.length === 0) {
    frontmatterLines.push('tags: []')
  } else {
    frontmatterLines.push('tags:')
    for (const tag of note.tags) {
      frontmatterLines.push(`  - ${formatYamlScalar(tag)}`)
    }
  }
  frontmatterLines.push('---')

  const sections: string[] = [frontmatterLines.join('\n')]

  const trimmedBody = note.body.replace(/\r\n/g, '\n').trim()
  if (trimmedBody.length > 0) {
    sections.push(trimmedBody)
  }

  if (note.links.length > 0) {
    const linkLines = ['## Links', '', ...note.links.map(formatLinkLine)]
    sections.push(linkLines.join('\n'))
  }

  if (note.attachments.length > 0) {
    const attachmentLines = ['## Attachments', '', ...note.attachments.map(formatAttachmentLine)]
    sections.push(attachmentLines.join('\n'))
  }

  return `${sections.join('\n\n')}\n`
}
