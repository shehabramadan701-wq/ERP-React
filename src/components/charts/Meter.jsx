// Capacity meter: the fill carries severity, the track is a quiet step of the surface.
export function Meter({ value, label }) {
  const tone = value >= 0.9 ? 'var(--bad)' : value >= 0.75 ? 'var(--warn)' : 'var(--data)'
  return (
    <div className="flex items-center gap-3">
      <div className="h-2 w-28 rounded-full bg-surface-3" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-label={label}>
        <div className="h-full rounded-full" style={{ width: `${Math.max(2, value * 100)}%`, background: tone }} />
      </div>
      <span className="num w-10 text-xs text-fg-2">{Math.round(value * 100)}%</span>
    </div>
  )
}
