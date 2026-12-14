// Shared state for the seed modules: one deterministic random stream and one "today".
// Modules are evaluated in import order, so the data is identical on every load.
import { createRandom, today, daysAgo, daysFrom, isoDate, isoDateTime } from './random'

export const r = createRandom()
export const NOW = today()
export const HISTORY_DAYS = 365
export const START = daysAgo(HISTORY_DAYS)

export { daysAgo, daysFrom, isoDate, isoDateTime }
