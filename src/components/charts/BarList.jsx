// Horizontal bars, one colour, sorted by the caller. Bars grow from the
// start edge (right, in Arabic); the value sits at the row end.
export function BarList({ rows, format, total }) {
  let max = 0
  for (const r of rows) if (r.value > max) max = r.value
  const sum = total ?? rows.reduce((s, r) => s + r.value, 0)
  return (
    <ul className="flex flex-col gap-3.5">
      {rows.map((r) => {
        const share = sum ? r.value / sum : 0
        return (
          <li
            key={r.label}
            tabIndex={0}
            title={`${r.label}: ${format(r.value)} (${Math.round(share * 100)}%)`}
            className="group rounded-md outline-offset-4"
          >
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate text-fg-2 group-hover:text-fg">{r.label}</span>
              <span className="flex flex-none items-baseline gap-2">
                <span className="text-fg">{format(r.value)}</span>
                <span className="w-8 text-2xs text-fg-3">{Math.round(share * 100)}%</span>
              </span>
            </div>
            <div className="h-2.5 rounded-e-[4px]">
              <div
                className="h-full rounded-e-[4px] bg-data transition-[filter] group-hover:brightness-110"
                style={{ width: `${Math.max(1.5, (r.value / (max || 1)) * 100)}%` }}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
