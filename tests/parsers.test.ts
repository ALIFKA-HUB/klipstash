import { describe, expect, it } from 'vitest'
import {
  classifySource,
  extractInlineTags,
  extractUrls,
  inferInitialSmartMeta,
  mergeTags,
  normalizeTag,
  normalizeUrlForDedup
} from '../src/shared/parsers'

describe('classifySource', () => {
  it('classifies supported research platforms and falls back to Web', () => {
    expect(classifySource('github.com')).toBe('GitHub')
    expect(classifySource('gist.github.com')).toBe('GitHub')
    expect(classifySource('www.threads.net')).toBe('Threads')
    expect(classifySource('threads.com')).toBe('Threads')
    expect(classifySource('x.com')).toBe('X')
    expect(classifySource('twitter.com')).toBe('X')
    expect(classifySource('mobile.twitter.com')).toBe('X')
    expect(classifySource('youtu.be')).toBe('YouTube')
    expect(classifySource('www.youtube.com')).toBe('YouTube')
    expect(classifySource('old.reddit.com')).toBe('Reddit')
    expect(classifySource('redd.it')).toBe('Reddit')
    expect(classifySource('news.ycombinator.com')).toBe('Hacker News')
    expect(classifySource('astro.build')).toBe('Web')
  })
})

describe('normalizeUrlForDedup', () => {
  it('strips www prefix, tracking params, trailing slashes, and hash fragments', () => {
    expect(
      normalizeUrlForDedup('https://www.github.com/vercel/ai/?utm_source=threads&ref=share#readme')
    ).toBe('https://github.com/vercel/ai')
    expect(normalizeUrlForDedup('https://github.com/vercel/ai')).toBe(
      'https://github.com/vercel/ai'
    )
    expect(normalizeUrlForDedup('https://www.example.com/')).toBe('https://example.com')
  })

  it('keeps non-tracking query parameters in deterministic sorted order', () => {
    expect(normalizeUrlForDedup('https://example.com/search/?z=2&utm_medium=social&a=1')).toBe(
      'https://example.com/search?a=1&z=2'
    )
  })

  it('returns trimmed input when given a non-URL string', () => {
    expect(normalizeUrlForDedup('  not-a-valid-url  ')).toBe('not-a-valid-url')
  })
})

describe('extractUrls & inferInitialSmartMeta', () => {
  it('extracts GitHub owner/repo, Threads @handle, X @handle, and YouTube videoId locally', () => {
    const text = [
      'Repo (https://github.com/vercel/ai/),',
      'thread https://www.threads.net/@zuck/post/C8abc123.',
      'tweet https://x.com/rauchg/status/1800000000000000000!',
      'video https://youtu.be/dQw4w9WgXcQ?t=10'
    ].join(' ')

    const links = extractUrls(text)
    expect(links).toHaveLength(4)

    expect(links[0]).toMatchObject({
      url: 'https://github.com/vercel/ai/',
      normalizedUrl: 'https://github.com/vercel/ai',
      domain: 'github.com',
      source: 'GitHub',
      initialMeta: { kind: 'github', ownerRepo: 'vercel/ai', stars: null, language: null }
    })
    expect(links[1]).toMatchObject({
      source: 'Threads',
      domain: 'threads.net',
      initialMeta: { kind: 'social', handle: '@zuck' }
    })
    expect(links[2]).toMatchObject({
      source: 'X',
      domain: 'x.com',
      initialMeta: { kind: 'social', handle: '@rauchg' }
    })
    expect(links[3]).toMatchObject({
      source: 'YouTube',
      domain: 'youtu.be',
      initialMeta: { kind: 'youtube', videoId: 'dQw4w9WgXcQ', channel: null }
    })
  })

  it('supports watch, shorts, and embed YouTube URLs and .git GitHub URLs', () => {
    const links = extractUrls(
      [
        'https://www.youtube.com/watch?v=abc123XYZ00&feature=share',
        'https://youtube.com/shorts/short99_aa',
        'https://www.youtube.com/embed/embed12_bb',
        'https://github.com/octocat/Hello-World.git'
      ].join(' ')
    )

    expect(links).toHaveLength(4)
    expect(links[0].initialMeta).toEqual({
      kind: 'youtube',
      videoId: 'abc123XYZ00',
      channel: null
    })
    expect(links[1].initialMeta).toEqual({
      kind: 'youtube',
      videoId: 'short99_aa',
      channel: null
    })
    expect(links[2].initialMeta).toEqual({
      kind: 'youtube',
      videoId: 'embed12_bb',
      channel: null
    })
    expect(links[3].initialMeta).toEqual({
      kind: 'github',
      ownerRepo: 'octocat/Hello-World',
      stars: null,
      language: null
    })
  })

  it('handles reserved platform paths and missing handles safely', () => {
    expect(inferInitialSmartMeta(new URL('https://github.com/trending/typescript'), 'GitHub')).toEqual({
      kind: 'web'
    })
    expect(inferInitialSmartMeta(new URL('https://gist.github.com/octocat/12345'), 'GitHub')).toEqual({
      kind: 'web'
    })
    expect(inferInitialSmartMeta(new URL('https://x.com/explore'), 'X')).toEqual({
      kind: 'social',
      handle: null
    })
    expect(inferInitialSmartMeta(new URL('https://threads.com/zuck/post/1'), 'Threads')).toEqual({
      kind: 'social',
      handle: '@zuck'
    })
    expect(inferInitialSmartMeta(new URL('https://www.threads.net/'), 'Threads')).toEqual({
      kind: 'social',
      handle: null
    })
    expect(inferInitialSmartMeta(new URL('https://www.youtube.com/@veritasium'), 'YouTube')).toEqual({
      kind: 'web'
    })
    expect(inferInitialSmartMeta(new URL('https://news.ycombinator.com/item?id=1'), 'Hacker News')).toEqual({
      kind: 'web'
    })
  })

  it('deduplicates equivalent URLs and ignores unsafe protocols', () => {
    const text = [
      'https://github.com/vercel/ai',
      'https://www.github.com/vercel/ai/?utm_medium=social#top',
      'https://example.com/docs?b=2&a=1',
      'http://example.com/plain',
      'javascript:alert(1)',
      'file:///C:/Windows/win.ini',
      'data:text/html,<script>alert(1)</script>'
    ].join(' ')

    const links = extractUrls(text)
    expect(links).toHaveLength(3)
    expect(links.map((l) => l.normalizedUrl)).toEqual([
      'https://github.com/vercel/ai',
      'https://example.com/docs?a=1&b=2',
      'http://example.com/plain'
    ])
  })
})

describe('normalizeTag, extractInlineTags, and mergeTags', () => {
  it('normalizes valid tags and rejects hex colors and malformed tokens', () => {
    expect(normalizeTag(' #Desktop_App ')).toBe('desktop_app')
    expect(normalizeTag('AI-Tools')).toBe('ai-tools')
    expect(normalizeTag('#E09132')).toBeNull()
    expect(normalizeTag('#fff')).toBeNull()
    expect(normalizeTag('#ff00aa88')).toBeNull()
    expect(normalizeTag('#141416')).toBeNull()
    expect(normalizeTag('#123abc')).toBeNull()
    expect(normalizeTag('###')).toBeNull()
    expect(normalizeTag(`#${'a'.repeat(33)}`)).toBeNull()
  })

  it('extracts inline tags while ignoring URL fragments, markdown headings, and hex colors', () => {
    const note = [
      '# Research Heading',
      'Check #AI-Tools (#Electron) and #Rust #rust',
      'https://example.com/a#intro',
      'Palette #E09132 #141416 #abc'
    ].join('\n')

    expect(extractInlineTags(note)).toEqual(['ai-tools', 'electron', 'rust'])
  })

  it('merges inline tags with extra tags without duplicates', () => {
    expect(mergeTags('Study #electron', ['#Electron', 'windows', '#E09132', ''])).toEqual([
      'electron',
      'windows'
    ])
  })
})
