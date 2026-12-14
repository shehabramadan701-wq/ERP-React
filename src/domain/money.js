// Money is kept in EGP with two decimals. Rounding goes through the decimal
// string form so values like 1.005 round the way an accountant expects.

export function round2(n) {
  const value = Number(n) || 0
  const abs = Math.abs(value)
  if (abs < 1e-6) return 0
  const rounded = Number(`${Math.round(Number(`${abs}e2`))}e-2`)
  return value < 0 ? -rounded : rounded
}

// Whole piasters, for exact comparisons (a journal entry balances or it doesn't).
export const toPiasters = (n) => Math.round(round2(n) * 100)
