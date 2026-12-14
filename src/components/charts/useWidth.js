import { useLayoutEffect, useRef, useState } from 'react'

export function useWidth(initial = 600) {
  const ref = useRef(null)
  const [width, setWidth] = useState(initial)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth)
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width]
}

// Round tick step: 1, 2, 2.5, 5 × 10^n
export function niceStep(raw) {
  const pow = 10 ** Math.floor(Math.log10(raw || 1))
  const n = raw / pow
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10
  return step * pow
}

export const r1 = (n) => Math.round(n * 10) / 10
