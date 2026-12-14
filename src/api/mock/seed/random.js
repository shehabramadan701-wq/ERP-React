// Deterministic random so the dummy data looks the same on every reload.

export function createRandom(seed = 20261214) {
  let s = seed >>> 0
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    int: (min, max) => Math.floor(next() * (max - min + 1)) + min,
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (p) => next() < p,
    round: (value, step) => Math.round(value / step) * step,
  }
}

const DAY = 86_400_000

// Midnight today, local time.
export function today() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

export const daysAgo = (n, base = today()) => new Date(base.getTime() - n * DAY)
export const daysFrom = (n, base = today()) => new Date(base.getTime() + n * DAY)

export function isoDate(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export const isoDateTime = (d) => d.toISOString()
