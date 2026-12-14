// Writing to the ledger and numbering documents. Used by the seed and by the
// mock handlers, so data made at runtime follows the same rules.
import { assertBalanced } from '../../../domain/ledger'
import { round2 } from '../../../domain/money'

// Per-year running numbers: sequence(db, 'INV', '2026') → 1, 2, 3…
export function sequence(db, prefix, year) {
  const key = `${prefix}-${year}`
  db.sequences[key] = (db.sequences[key] ?? 0) + 1
  return db.sequences[key]
}

export const docNumber = (db, prefix, date, pad = 5) => {
  const year = String(date).slice(0, 4)
  return `${prefix}-${year}-${String(sequence(db, prefix, year)).padStart(pad, '0')}`
}

// post(db, { date: 'YYYY-MM-DD', description, source: { type, id }, lines: [{ account, debit | credit }] })
export function post(db, { date, description, source = null, lines, created_by = 2, status = 'posted' }) {
  const clean = lines
    .map((l) => ({ account: l.account, debit: round2(l.debit ?? 0), credit: round2(l.credit ?? 0) }))
    .filter((l) => l.debit || l.credit)
  assertBalanced(clean)
  const entry = {
    id: db.journal.length + 1,
    number: docNumber(db, 'JV', date, 4),
    date,
    description,
    source,
    status,
    created_by,
    lines: clean,
  }
  db.journal.push(entry)
  return entry
}
