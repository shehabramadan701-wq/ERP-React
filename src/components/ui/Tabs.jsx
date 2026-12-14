import { useSearchParams } from 'react-router'

// Tabs stored in ?tab= so the back button and refresh keep the user's place.
export function useTab(tabs) {
  const [params, setParams] = useSearchParams()
  const current = tabs.some((t) => t.id === params.get('tab')) ? params.get('tab') : tabs[0].id
  const select = (id) => setParams(id === tabs[0].id ? {} : { tab: id }, { replace: true })
  return [current, select]
}

export function Tabs({ tabs, current, onSelect }) {
  const onKeyDown = (e) => {
    const i = tabs.findIndex((t) => t.id === current)
    // RTL: ArrowLeft moves forward.
    if (e.key === 'ArrowLeft') onSelect(tabs[(i + 1) % tabs.length].id)
    if (e.key === 'ArrowRight') onSelect(tabs[(i - 1 + tabs.length) % tabs.length].id)
  }
  return (
    <div role="tablist" className="no-scrollbar mb-5 flex gap-1 overflow-x-auto border-b border-line" onKeyDown={onKeyDown}>
      {tabs.map((t) => {
        const active = t.id === current
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onSelect(t.id)}
            className={`relative flex shrink-0 items-center gap-2 whitespace-nowrap px-3 pb-3 pt-1 text-sm transition-colors ${
              active ? 'text-fg after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-fg' : 'text-fg-3 hover:text-fg-2'
            }`}
          >
            {t.label}
            {t.count != null ? <span className="num text-2xs text-fg-3">{t.count}</span> : null}
          </button>
        )
      })}
    </div>
  )
}
