// Totals for any document with item lines: quotes, orders, invoices, bills, returns.
// The UI and the mock API both use these, so the number on screen is the number saved.
import { round2 } from './money.js'

export const VAT_RATE = 0.14

export function lineAmount({ quantity, unit_price, discount_pct = 0 }) {
  const gross = (Number(quantity) || 0) * (Number(unit_price) || 0)
  return round2(gross * (1 - (Number(discount_pct) || 0) / 100))
}

export function documentTotals(lines, { vatRate = VAT_RATE, taxable = true } = {}) {
  const subtotal = round2(lines.reduce((sum, line) => sum + lineAmount(line), 0))
  const tax = taxable ? round2(subtotal * vatRate) : 0
  return { subtotal, tax, total: round2(subtotal + tax) }
}
