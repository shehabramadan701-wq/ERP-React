import { ArrowDown, ArrowUp } from 'lucide-react'

/**
 * A change against a named period. Plain text, coloured only by whether the
 * direction is good for the business (upIsGood=false for things like churn).
 */
export function Delta({ value, format, suffix, upIsGood = true, className = '' }) {
  if (value == null || Number.isNaN(value)) return null
  const up = value > 0
  const flat = value === 0
  const good = flat ? null : up === upIsGood
  const Icon = up ? ArrowUp : ArrowDown
  return (
    <span className={`inline-flex items-center gap-1 text-xs text-fg-2 ${className}`}>
      {flat ? null : <Icon className={`size-3.5 ${good ? 'text-good' : 'text-bad'}`} aria-hidden="true" />}
      <span className="ltr">{format(value)}</span>
      {suffix ? <span>{suffix}</span> : null}
    </span>
  )
}
