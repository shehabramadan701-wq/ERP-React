import { useMemo, useState } from 'react'
import { useWidth, niceStep, r1 } from './useWidth'

/**
 * Single-series time line. One colour, 2px line, hairline grid,
 * crosshair + tooltip on hover and keyboard, dashed average reference line.
 * Time runs left → right even inside the RTL layout.
 */
export function LineChart({ data, height = 260, formatY, formatValue, formatX, formatTooltipDate, label, referenceLabel = 'المتوسط' }) {
  const [wrapRef, width] = useWidth()
  const [active, setActive] = useState(null)

  const pad = { top: 16, right: 92, bottom: 30, left: 48 }
  const innerW = Math.max(10, width - pad.left - pad.right)
  const innerH = height - pad.top - pad.bottom

  const geo = useMemo(() => {
    const values = data.map((d) => d.value)
    let max = 0
    let total = 0
    for (const v of values) {
      if (v > max) max = v
      total += v
    }
    const step = niceStep(max / 4)
    const top = Math.ceil(max / step) * step || 1
    const ticks = []
    for (let v = 0; v <= top + 1e-9; v += step) ticks.push(v)
    const x = (i) => pad.left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW)
    const y = (v) => pad.top + innerH - (v / top) * innerH
    const path = data.map((d, i) => `${i ? 'L' : 'M'}${r1(x(i))} ${r1(y(d.value))}`).join('')
    const avg = data.length ? total / data.length : 0
    const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(innerW / 90))))
    const xTicks = data.map((d, i) => i).filter((i) => i % labelEvery === 0 || i === data.length - 1)
    if (xTicks.length > 1 && xTicks.at(-1) - xTicks.at(-2) < labelEvery * 0.6) xTicks.splice(-2, 1)
    return { ticks, x, y, path, avg, xTicks }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, innerW, innerH])

  const indexFromPointer = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left - pad.left
    return Math.max(0, Math.min(data.length - 1, Math.round((px / innerW) * (data.length - 1))))
  }

  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') setActive((i) => Math.min(data.length - 1, (i ?? -1) + 1))
    else if (e.key === 'ArrowLeft') setActive((i) => Math.max(0, (i ?? data.length) - 1))
    else if (e.key === 'Escape') setActive(null)
    else return
    e.preventDefault()
  }

  const point = active != null ? data[active] : null
  const ax = active != null ? geo.x(active) : 0
  const tooltipLeft = Math.min(Math.max(ax, 80), width - 80)

  return (
    <div ref={wrapRef} dir="ltr" className="relative select-none">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={label}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        className="block rounded-md focus-visible:outline-offset-4"
      >
        {geo.ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right + 4} y1={r1(geo.y(t))} y2={r1(geo.y(t))} stroke="var(--line-soft)" strokeWidth="1" />
            <text x={pad.left - 10} y={geo.y(t)} dy="0.32em" textAnchor="end" fill="var(--text-3)" fontSize="11" className="num">
              {formatY(t)}
            </text>
          </g>
        ))}
        {geo.xTicks.map((i) => (
          <text key={i} x={geo.x(i)} y={height - 8} textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'} fill="var(--text-3)" fontSize="11">
            {formatX(data[i].date)}
          </text>
        ))}

        {/* Average reference line, named at its end */}
        <line
          x1={pad.left}
          x2={width - pad.right + 4}
          y1={r1(geo.y(geo.avg))}
          y2={r1(geo.y(geo.avg))}
          stroke="var(--text-3)"
          strokeWidth="1.5"
          strokeDasharray="6 4"
        />
        <text x={width - pad.right + 12} y={geo.y(geo.avg)} dy="0.32em" textAnchor="start" fill="var(--text-2)" fontSize="11">
          {formatY(geo.avg)} {referenceLabel}
        </text>

        <path d={geo.path} fill="none" stroke="var(--data)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />

        {point ? (
          <g pointerEvents="none">
            <line x1={ax} x2={ax} y1={pad.top} y2={pad.top + innerH} stroke="var(--text-3)" strokeWidth="1" />
            <circle cx={ax} cy={geo.y(point.value)} r="4.5" fill="var(--data)" stroke="var(--surface)" strokeWidth="2" />
          </g>
        ) : null}

        <rect
          x={pad.left}
          y={pad.top}
          width={innerW}
          height={innerH}
          fill="transparent"
          onPointerMove={(e) => setActive(indexFromPointer(e))}
          onPointerLeave={() => setActive(null)}
        />
      </svg>

      {point ? (
        <div
          className="floating pointer-events-none absolute top-0 z-10 -translate-x-1/2 px-3 py-2 text-xs"
          style={{ left: tooltipLeft }}
          dir="rtl"
        >
          <div className="text-sm font-medium text-fg">{formatValue(point.value)}</div>
          <div className="mt-0.5 text-fg-3">{(formatTooltipDate ?? formatX)(point.date)}</div>
        </div>
      ) : null}

      {/* Screen-reader table view */}
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}>
              <th scope="row">{(formatTooltipDate ?? formatX)(d.date)}</th>
              <td>{formatValue(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
