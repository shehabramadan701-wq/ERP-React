import { describe, expect, test } from 'vitest'
import { documentTotals, lineAmount, VAT_RATE } from './documents'
import { round2, toPiasters } from './money'

describe('money', () => {
  test('round2 rounds half away from zero to two decimals', () => {
    expect(round2(41.958)).toBe(41.96)
    expect(round2(1.005)).toBe(1.01)
    expect(round2(-2.675)).toBe(-2.68)
  })

  test('toPiasters gives whole piasters', () => {
    expect(toPiasters(341.66)).toBe(34166)
    expect(toPiasters(0.1 + 0.2)).toBe(30)
  })
})

describe('documentTotals', () => {
  test('fractional unit prices keep exact two-decimal totals', () => {
    expect(documentTotals([{ quantity: 333, unit_price: 0.9 }])).toEqual({ subtotal: 299.7, tax: 41.96, total: 341.66 })
  })

  test('tax is charged once on the subtotal, not per line', () => {
    const lines = [
      { quantity: 333, unit_price: 1.5 },
      { quantity: 250, unit_price: 2.25 },
    ]
    expect(documentTotals(lines)).toEqual({ subtotal: 1062, tax: 148.68, total: 1210.68 })
  })

  test('a line discount reduces the line before tax', () => {
    expect(lineAmount({ quantity: 1000, unit_price: 1.5, discount_pct: 10 })).toBe(1350)
    expect(documentTotals([{ quantity: 1000, unit_price: 1.5, discount_pct: 10 }]).subtotal).toBe(1350)
  })

  test('non-taxable documents carry no tax', () => {
    expect(documentTotals([{ quantity: 2, unit_price: 100 }], { taxable: false })).toEqual({ subtotal: 200, tax: 0, total: 200 })
  })

  test('empty or blank lines count as zero', () => {
    expect(documentTotals([])).toEqual({ subtotal: 0, tax: 0, total: 0 })
    expect(documentTotals([{ quantity: '', unit_price: '' }])).toEqual({ subtotal: 0, tax: 0, total: 0 })
  })

  test('VAT is 14%', () => {
    expect(VAT_RATE).toBe(0.14)
  })
})
