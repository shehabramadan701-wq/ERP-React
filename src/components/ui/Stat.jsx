// One figure with its label, for summary strips above tables.
export function Stat({ label, value, unit, note, tone }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-fg-3">{label}</div>
      <div className="mt-1.5 flex items-baseline gap-1.5">
        <span className={`num text-xl font-medium leading-none ${tone === 'bad' ? 'text-bad' : tone === 'warn' ? 'text-warn' : ''}`}>{value}</span>
        {unit ? <span className="text-xs text-fg-3">{unit}</span> : null}
      </div>
      {note ? <div className="mt-1.5 truncate text-2xs text-fg-3">{note}</div> : null}
    </div>
  )
}

export function StatStrip({ children }) {
  return <section className="panel mb-6 grid grid-cols-2 gap-x-6 gap-y-5 p-5 sm:grid-cols-4">{children}</section>
}
