import { r1 } from './useWidth'

// De-emphasised trend line; only the latest point wears the data colour.
export function Sparkline({ values, width = 120, height = 36, label }) {
  if (!values?.length) return null
  let min = Infinity
  let max = -Infinity
  for (const v of values) {
    if (v < min) min = v
    if (v > max) max = v
  }
  const span = max - min || 1
  const x = (i) => 4 + (i / (values.length - 1)) * (width - 8)
  const y = (v) => 4 + (1 - (v - min) / span) * (height - 8)
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${r1(x(i))} ${r1(y(v))}`).join('')
  const last = values.length - 1
  return (
    <svg width={width} height={height} role="img" aria-label={label} className="block overflow-visible" style={{ direction: 'ltr' }}>
      <path d={d} fill="none" stroke="var(--text-3)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last)} cy={y(values[last])} r="4" fill="var(--data)" stroke="var(--surface)" strokeWidth="2" />
    </svg>
  )
}
