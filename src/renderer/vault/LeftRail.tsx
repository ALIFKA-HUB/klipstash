import { memo, type CSSProperties, type ReactElement } from 'react'
import { Archive, CheckCircle2, Globe, Hash, Inbox, Pin } from 'lucide-react'
import type { LinkSource, NoteSearchFilter, VaultFacets } from '../../shared/types'

interface LeftRailProps {
  open: boolean
  filter: NoteSearchFilter
  facets: VaultFacets
  onFilterChange: (patch: Partial<NoteSearchFilter>) => void
}

type ViewKey = NonNullable<NoteSearchFilter['view']>

interface ViewMeta {
  id: ViewKey
  label: string
  icon: ReactElement
}

const VIEW_DEFINITIONS: readonly ViewMeta[] = [
  { id: 'inbox', label: 'Inbox', icon: <Inbox size={14} aria-hidden="true" /> },
  { id: 'all', label: 'All Notes', icon: <Archive size={14} aria-hidden="true" /> },
  { id: 'done', label: 'Done', icon: <CheckCircle2 size={14} aria-hidden="true" /> },
  { id: 'pinned', label: 'Pinned', icon: <Pin size={14} aria-hidden="true" /> }
]

const ASIDE_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-canvas)',
  borderColor: 'var(--border-subtle)'
}

const SECTION_LABEL_STYLE: CSSProperties = { color: 'var(--text-muted)' }
const MUTED_ICON_STYLE: CSSProperties = { color: 'var(--text-muted)' }

const VIEW_ACTIVE_STYLE: CSSProperties = {
  backgroundColor: 'var(--accent-soft)',
  color: 'var(--accent-text)'
}

const VIEW_INACTIVE_STYLE: CSSProperties = {
  backgroundColor: 'transparent',
  color: 'var(--text-secondary)'
}

const SOURCE_ACTIVE_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-subtle)',
  color: 'var(--text-primary)'
}

const TAG_ACTIVE_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-subtle)',
  color: 'var(--accent-text)'
}

/** Collapsible 210px Vault navigation rail showing Inbox/All/Done/Pinned counts, Sources, and #tags. */
export const LeftRail = memo(function LeftRail({
  open,
  filter,
  facets,
  onFilterChange
}: LeftRailProps): ReactElement | null {
  if (!open) return null

  const activeView: ViewKey = filter.view ?? 'inbox'

  const getCount = (viewId: ViewKey): number => {
    switch (viewId) {
      case 'inbox':
        return facets.counts.inbox
      case 'all':
        return facets.counts.all
      case 'done':
        return facets.counts.done
      case 'pinned':
        return facets.counts.pinned
    }
  }

  return (
    <aside
      aria-label="Vault filters"
      className="flex w-[210px] shrink-0 flex-col overflow-y-auto border-r px-3 py-4"
      style={ASIDE_STYLE}
    >
      <nav aria-label="Views" className="flex flex-col gap-0.5">
        {VIEW_DEFINITIONS.map((item) => {
          const active = activeView === item.id && !filter.source && !filter.tag
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onFilterChange({ view: item.id, source: null, tag: null })}
              className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors hover:bg-[var(--bg-subtle)]"
              style={active ? VIEW_ACTIVE_STYLE : VIEW_INACTIVE_STYLE}
            >
              <span className="flex items-center gap-2">
                {item.icon}
                {item.label}
              </span>
              <span className="font-mono-meta text-[11px] opacity-75">{getCount(item.id)}</span>
            </button>
          )
        })}
      </nav>

      {facets.sources.length > 0 && (
        <div className="mt-5">
          <div className="px-2.5 pb-1.5 text-[11px] font-semibold" style={SECTION_LABEL_STYLE}>
            Sources
          </div>
          <div className="flex flex-col gap-0.5">
            {facets.sources.map(({ source, count }) => {
              const active = filter.source === source
              return (
                <button
                  key={source}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onFilterChange({
                      view: active ? activeView : 'all',
                      source: active ? null : (source as LinkSource)
                    })
                  }
                  className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors hover:bg-[var(--bg-subtle)]"
                  style={active ? SOURCE_ACTIVE_STYLE : VIEW_INACTIVE_STYLE}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Globe size={12} className="shrink-0" style={MUTED_ICON_STYLE} aria-hidden="true" />
                    <span className="truncate">{source}</span>
                  </span>
                  <span className="font-mono-meta shrink-0 text-[11px] opacity-65">{count}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {facets.tags.length > 0 && (
        <div className="mt-5">
          <div className="px-2.5 pb-1.5 text-[11px] font-semibold" style={SECTION_LABEL_STYLE}>
            Tags
          </div>
          <div className="flex flex-col gap-0.5">
            {facets.tags.slice(0, 14).map(({ tag, count }) => {
              const active = filter.tag === tag
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onFilterChange({
                      view: active ? activeView : 'all',
                      tag: active ? null : tag
                    })
                  }
                  className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors hover:bg-[var(--bg-subtle)]"
                  style={active ? TAG_ACTIVE_STYLE : VIEW_INACTIVE_STYLE}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Hash size={12} className="shrink-0" style={MUTED_ICON_STYLE} aria-hidden="true" />
                    <span className="truncate">{tag}</span>
                  </span>
                  <span className="font-mono-meta shrink-0 text-[11px] opacity-65">{count}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </aside>
  )
})
