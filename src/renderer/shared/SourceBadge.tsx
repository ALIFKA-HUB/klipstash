import { memo, type CSSProperties, type ReactElement } from 'react'
import type { LinkSource } from '../../shared/types'

const SOURCE_STYLE: Record<LinkSource, CSSProperties> = {
  GitHub: { backgroundColor: 'rgba(148, 163, 184, 0.14)', color: 'var(--text-primary)' },
  Threads: { backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' },
  X: { backgroundColor: 'rgba(148, 163, 184, 0.14)', color: 'var(--text-primary)' },
  YouTube: { backgroundColor: 'rgba(220, 38, 38, 0.13)', color: '#d45050' },
  Reddit: { backgroundColor: 'rgba(234, 88, 12, 0.13)', color: '#d96b27' },
  'Hacker News': { backgroundColor: 'rgba(224, 145, 50, 0.15)', color: 'var(--accent-text)' },
  Web: { backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }
}

interface SourceBadgeProps {
  source: LinkSource
  compact?: boolean
}

/** Compact platform source pill for detected note links. */
export const SourceBadge = memo(function SourceBadge({
  source,
  compact = false
}: SourceBadgeProps): ReactElement {
  return (
    <span
      className={
        compact
          ? 'inline-flex items-center rounded-md px-[7px] py-[2px] text-[11px] font-medium'
          : 'inline-flex items-center rounded-md px-[9px] py-[3px] text-xs font-medium'
      }
      style={SOURCE_STYLE[source]}
    >
      {source}
    </span>
  )
})
