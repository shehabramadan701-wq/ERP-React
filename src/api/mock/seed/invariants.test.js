import { describe, expect, test, vi } from 'vitest'
import { balances, trialBalance } from '../../../domain/ledger'
import { round2 } from '../../../domain/money'
import { db } from './db'

const net = (code) => balances(db.journal).get(code) ?? 0
const leaves = () => db.accounts.filter((a) => !db.accounts.some((c) => c.parent_code === a.code))
const stockValue = (type) =>
  round2(
    db.products
      .filter((p) => p.type === type)
      .reduce((s, p) => s + Object.values(db.stock[p.id] ?? {}).reduce((q, x) => q + x, 0) * p.cost_price, 0),
  )

describe('Mercado seed', () => {
  test('the trial balance balances', () => {
    const tb = trialBalance(db.journal, leaves())
    expect(tb.debit).toBeGreaterThan(0)
    expect(tb.debit).toBe(tb.credit)
  })

  test('customers account equals what issued invoices still owe', () => {
    const owed = round2(db.invoices.filter((i) => !i.is_draft).reduce((s, i) => s + i.total - i.paid, 0))
    expect(net('1105')).toBe(owed)
  })

  test('output VAT equals the tax on issued invoices', () => {
    const tax = round2(db.invoices.filter((i) => !i.is_draft).reduce((s, i) => s + i.tax, 0))
    expect(-net('2103')).toBe(tax)
  })

  test('invoice paid amounts match recorded payments', () => {
    for (const inv of db.invoices) {
      const paid = round2(db.payments.filter((p) => p.invoice_id === inv.id).reduce((s, p) => s + p.amount, 0))
      expect(paid).toBe(inv.paid)
    }
  })

  test('inventory accounts equal stock on hand at cost', () => {
    expect(net('1106')).toBe(stockValue('material'))
    expect(net('1107')).toBe(stockValue('stocked'))
  })

  test('stock is never negative', () => {
    for (const byWarehouse of Object.values(db.stock)) {
      for (const qty of Object.values(byWarehouse)) expect(qty).toBeGreaterThanOrEqual(0)
    }
  })

  test('printed products and services carry no stock', () => {
    for (const p of db.products.filter((x) => x.type === 'printed' || x.type === 'service')) {
      expect(db.stock[p.id]).toBeUndefined()
    }
  })

  test('every invoice line names its business line', () => {
    for (const inv of db.invoices) for (const it of inv.items) expect(['ads', 'print']).toContain(it.line)
  })

  test('both business lines and a year of history are present', () => {
    const lines = new Set(db.invoices.flatMap((i) => i.items.map((it) => it.line)))
    expect(lines).toEqual(new Set(['ads', 'print']))
    const dates = db.invoices.map((i) => i.issue_date).sort()
    const spanDays = (new Date(dates.at(-1)) - new Date(dates[0])) / 86_400_000
    expect(spanDays).toBeGreaterThan(330)
  })

  test('cash and bank accounts never end below zero', () => {
    for (const code of ['1101', '1102', '1103', '1104']) expect(net(code)).toBeGreaterThanOrEqual(0)
  })

  test('some materials sit below their reorder level so alerts have something to say', () => {
    const low = db.products.filter(
      (p) => p.type === 'material' && Object.values(db.stock[p.id]).reduce((s, q) => s + q, 0) <= p.reorder_level,
    )
    expect(low.length).toBeGreaterThanOrEqual(2)
  })

  test('demo users exist with the agreed emails', () => {
    const emails = db.users.slice(0, 7).map((u) => u.email)
    expect(emails).toEqual([
      'admin@mercado.test',
      'accountant@mercado.test',
      'sales@mercado.test',
      'production@mercado.test',
      'store@mercado.test',
      'hr@mercado.test',
      'marketing@mercado.test',
    ])
  })

  test('the seed is deterministic', async () => {
    const first = { number: db.invoices[0].number, total: db.invoices[0].total, journal: db.journal.length }
    vi.resetModules()
    const again = (await import('./db')).db
    expect({ number: again.invoices[0].number, total: again.invoices[0].total, journal: again.journal.length }).toEqual(first)
  })
})
