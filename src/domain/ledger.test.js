import { describe, expect, test } from 'vitest'
import { assertBalanced, balances, signedBalance, trialBalance } from './ledger'

const entry = (date, lines, status = 'posted') => ({ date, status, lines })

describe('assertBalanced', () => {
  test('accepts an entry whose debits equal its credits', () => {
    expect(() =>
      assertBalanced([
        { account: '1105', debit: 341.66 },
        { account: '4101', credit: 299.7 },
        { account: '2103', credit: 41.96 },
      ]),
    ).not.toThrow()
  })

  test('rejects a one-piaster difference', () => {
    expect(() => assertBalanced([{ account: '1105', debit: 100 }, { account: '4101', credit: 99.99 }])).toThrow('unbalanced')
  })

  test('rejects an entry with no amounts', () => {
    expect(() => assertBalanced([{ account: '1105', debit: 0 }, { account: '4101', credit: 0 }])).toThrow()
  })

  test('rejects a line with neither side', () => {
    expect(() =>
      assertBalanced([{ account: '1105', debit: 50 }, { account: '4101', credit: 50 }, { account: '2103' }]),
    ).toThrow('empty-line')
  })
})

describe('balances', () => {
  const journal = [
    entry('2026-01-10', [{ account: '1102', debit: 1000 }, { account: '3101', credit: 1000 }]),
    entry('2026-02-01', [{ account: '1105', debit: 500 }, { account: '4101', credit: 500 }]),
    entry('2026-02-05', [{ account: '1102', debit: 200 }, { account: '1105', credit: 200 }]),
    entry('2026-02-06', [{ account: '5202', debit: 9999 }, { account: '1101', credit: 9999 }], 'draft'),
  ]

  test('nets debit minus credit per account and ignores drafts', () => {
    const b = balances(journal)
    expect(b.get('1102')).toBe(1200)
    expect(b.get('1105')).toBe(300)
    expect(b.get('4101')).toBe(-500)
    expect(b.has('5202')).toBe(false)
  })

  test('respects an inclusive date window', () => {
    expect(balances(journal, { to: '2026-02-01' }).get('1105')).toBe(500)
    expect(balances(journal, { from: '2026-02-02' }).get('1102')).toBe(200)
  })

  test('signedBalance shows revenue and liabilities as positive', () => {
    expect(signedBalance('revenue', -500)).toBe(500)
    expect(signedBalance('liability', -40)).toBe(40)
    expect(signedBalance('asset', 300)).toBe(300)
  })

  test('trial balance totals are equal', () => {
    const accounts = [
      { code: '1102', name: 'بنك', type: 'asset' },
      { code: '1105', name: 'العملاء', type: 'asset' },
      { code: '3101', name: 'رأس المال', type: 'equity' },
      { code: '4101', name: 'المبيعات', type: 'revenue' },
      { code: '5202', name: 'إيجار', type: 'expense' },
    ]
    const tb = trialBalance(journal, accounts)
    expect(tb.debit).toBe(1500)
    expect(tb.credit).toBe(1500)
    expect(tb.rows.map((r) => r.code)).toEqual(['1102', '1105', '3101', '4101'])
    expect(tb.rows.find((r) => r.code === '4101')).toMatchObject({ debit: 0, credit: 500 })
  })
})
