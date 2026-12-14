import { useWidth } from './useWidth'

const FILLS = ['var(--seq-1)', 'var(--seq-2)', 'var(--seq-3)', 'var(--seq-4)']
const INK = ['#141414', '#ffffff', '#ffffff', '#ffffff']

/**
 * One whole split into ordered parts (e.g. receivables by age).
 * Each block prints its share only when it fits; the legend names the parts.
 */
export function SegmentedBar({ parts, format, label }) {
  const [ref, width] = useWidth()
  const total = parts.reduce((s, p) => s + p.value, 0) || 1
  const visible = parts.filter((p) => p.value > 0)
  const gaps = (visible.length - 1) * 2

  return (
    <div>
      <div ref={ref} role="img" aria-label={label} className="flex h-7 gap-0.5">
        {parts.map((p, i) => {
          if (p.value <= 0) return null
          const share = p.value / total
          const px = share * (width - gaps)
          const text = `${Math.round(share * 100)}%`
          const fits = px > text.length * 7 + 14
          return (
            <div
              key={p.label}
              tabIndex={0}
              title={`${p.label}: ${format(p.value)} (${text})`}
              className="flex items-center rounded-[4px] px-2 text-2xs font-medium outline-offset-2"
              style={{ width: `${share * 100}%`, background: FILLS[i], color: INK[i] }}
            >
              {fits ? <span>{text}</span> : null}
            </div>
          )
        })}
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        {parts.map((p, i) => (
          <li key={p.label} className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-fg-2">
              <span className="size-2.5 flex-none rounded-[3px]" style={{ background: FILLS[i] }} aria-hidden="true" />
              <span className="truncate">{p.label}</span>
            </div>
            <div className="mt-1 ps-[18px] text-sm text-fg">{format(p.value)}</div>
          </li>
        ))}
      </ul>
    </div>
  )
}
