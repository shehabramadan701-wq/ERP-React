import { ChevronLeft, ChevronRight } from 'lucide-react'
import { number } from '../../lib/format'

// Reads Laravel's paginator meta directly.
export function Pagination({ meta, onPage, noun = 'سجل' }) {
  if (!meta || meta.total === 0) return null
  const { current_page: page, last_page: last, from, to, total } = meta

  const pages = []
  for (let p = 1; p <= last; p++) {
    if (p === 1 || p === last || Math.abs(p - page) <= 1) pages.push(p)
    else if (pages.at(-1) !== '…') pages.push('…')
  }

  return (
    <nav aria-label="الصفحات" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
      <p className="text-xs text-fg-3">
        <span className="num ltr">
          {number(from)}–{number(to)}
        </span>{' '}
        من <span className="num">{number(total)}</span> {noun}
      </p>
      {last > 1 ? (
        <div className="flex items-center gap-1">
          <button type="button" className="btn btn-ghost btn-icon btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="الصفحة السابقة">
            <ChevronRight />
          </button>
          {pages.map((p, i) =>
            p === '…' ? (
              <span key={`gap-${i}`} className="px-1 text-xs text-fg-3">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPage(p)}
                aria-current={p === page ? 'page' : undefined}
                className={`num h-7 min-w-7 rounded-md px-1.5 text-xs ${p === page ? 'bg-surface-3 text-fg' : 'text-fg-2 hover:bg-surface-2'}`}
              >
                {p}
              </button>
            ),
          )}
          <button type="button" className="btn btn-ghost btn-icon btn-sm" disabled={page >= last} onClick={() => onPage(page + 1)} aria-label="الصفحة التالية">
            <ChevronLeft />
          </button>
        </div>
      ) : null}
    </nav>
  )
}
