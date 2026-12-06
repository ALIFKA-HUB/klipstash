import { memo, useMemo, type CSSProperties, type ReactElement } from 'react'
import ReactMarkdown, { type Components, type UrlTransform } from 'react-markdown'

interface MarkdownContentProps {
  content: string
  clampLines?: number
}

function getSafeHttpUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString()
    }
    return null
  } catch {
    return null
  }
}

function getSafeImageUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null
  try {
    const parsed = new URL(rawUrl)
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'klip-media:'
    ) {
      return parsed.toString()
    }
    return null
  } catch {
    return null
  }
}

const sanitizeMarkdownUrl: UrlTransform = (url, key) => {
  if (key === 'src') {
    return getSafeImageUrl(url) ?? ''
  }
  return getSafeHttpUrl(url) ?? ''
}

const MARKDOWN_COMPONENTS: Components = {
  a: ({ href, children }) => {
    const safeHref = getSafeHttpUrl(href)
    if (!safeHref) {
      return <span className="underline decoration-dotted opacity-75">{children}</span>
    }
    return (
      <a
        href={safeHref}
        rel="noreferrer noopener"
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void window.klipApi.openExternalUrl(safeHref)
        }}
      >
        {children}
      </a>
    )
  }
}

/** Renders Markdown without raw HTML plugins and restricts external links to http/https. */
export const MarkdownContent = memo(function MarkdownContent({
  content,
  clampLines
}: MarkdownContentProps): ReactElement {
  const clampStyle = useMemo<CSSProperties | undefined>(
    () =>
      clampLines
        ? {
            display: '-webkit-box',
            WebkitLineClamp: clampLines,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden'
          }
        : undefined,
    [clampLines]
  )

  return (
    <div className="markdown-body text-[13.5px] leading-[1.6]" style={clampStyle}>
      <ReactMarkdown components={MARKDOWN_COMPONENTS} urlTransform={sanitizeMarkdownUrl}>
        {content}
      </ReactMarkdown>
    </div>
  )
})
