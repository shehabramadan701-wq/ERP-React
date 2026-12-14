import { describe, expect, test } from 'vitest'
import { balances, trialBalance } from '../../../domain/ledger'
import { round2 } from '../../../domain/money'
import { db } from '../seed/db'
import { productByKey } from '../seed/catalog'
import { callApi } from '../testing'

const net = (code) => balances(db.journal).get(code) ?? 0
const leaves = () => db.accounts.filter((a) => !db.accounts.some((c) => c.parent_code === a.code))
const company = () => db.customers.find((c) => c.type === 'company')
const onHand = (key) => Object.values(db.stock[productByKey[key].id]).reduce((s, q) => s + q, 0)
const issue = (items, extra = {}) =>
  callApi('POST', '/invoices', {
    as: 'sales@mercado.test',
    body: { customer_id: company().id, issue_date: '2026-12-14', due_date: '2026-12-28', items, ...extra },
  })

describe('invoices post to the ledger', () => {
  test('a stocked line and a service line: balanced entry, AR and VAT move, stock only for the stocked line', () => {
    const before = { ar: net('1105'), vat: net('2103'), cogs: net('5102'), goods: net('1107'), movements: db.movements.length, pens: onHand('pen') }
    const pen = productByKey.pen
    const res = issue([
      { product_id: pen.id, quantity: 200, unit_price: pen.b2b_price },
      { product_id: productByKey.logo.id, quantity: 1, unit_price: 6500 },
    ])
    expect(res.status).toBe(201)
    const inv = res.body.data
    const tb = trialBalance(db.journal, leaves())
    expect(tb.debit).toBe(tb.credit)
    expect(round2(net('1105') - before.ar)).toBe(inv.total)
    expect(round2(before.vat - net('2103'))).toBe(inv.tax)
    expect(round2(net('5102') - before.cogs)).toBe(200 * pen.cost_price)
    expect(round2(before.goods - net('1107'))).toBe(200 * pen.cost_price)
    expect(onHand('pen')).toBe(before.pens - 200)
    const made = db.movements.slice(0, db.movements.length - before.movements)
    expect(made.length).toBeGreaterThan(0)
    expect(made.every((m) => m.product_id === pen.id && m.type === 'out')).toBe(true)
  })

  test('printed products are made to order: no stock check, no movement', () => {
    const movements = db.movements.length
    const res = issue([{ product_id: productByKey.cards.id, quantity: 100_000, unit_price: 1.5 }])
    expect(res.status).toBe(201)
    expect(db.movements.length).toBe(movements)
  })

  test('a stocked line above what is on hand is refused', () => {
    const res = issue([{ product_id: productByKey.mug.id, quantity: onHand('mug') + 1, unit_price: 85 }])
    expect(res.status).toBe(422)
    expect(res.body.errors['items.0.quantity'][0]).toContain('المتاح')
  })

  test('fractional prices give exact totals and a balanced entry', () => {
    const res = issue([{ product_id: productByKey.stickers.id, quantity: 333, unit_price: 0.9 }])
    expect(res.body.data).toMatchObject({ subtotal: 299.7, tax: 41.96, total: 341.66 })
    const entry = db.journal.findLast((j) => j.source?.type === 'invoice' && j.source.id === res.body.data.id)
    const sum = (k) => round2(entry.lines.reduce((s, l) => s + l[k], 0))
    expect(sum('debit')).toBe(341.66)
    expect(sum('credit')).toBe(341.66)
  })

  test('a draft posts nothing', () => {
    const entries = db.journal.length
    const res = issue([{ product_id: productByKey.logo.id, quantity: 1, unit_price: 6500 }], { draft: true })
    expect(res.status).toBe(201)
    expect(res.body.data.status).toBe('draft')
    expect(db.journal.length).toBe(entries)
  })
})

describe('payments', () => {
  const openInvoice = () => db.invoices.find((i) => !i.is_draft && i.total - i.paid - (i.credited ?? 0) > 100)

  test('more than the balance by one piaster is refused on amount', () => {
    const inv = openInvoice()
    const res = callApi('POST', `/invoices/${inv.id}/payments`, { as: 'accountant@mercado.test', body: { amount: round2(inv.total - inv.paid - (inv.credited ?? 0) + 0.01) } })
    expect(res.status).toBe(422)
    expect(res.body.errors.amount).toBeTruthy()
  })

  test('a Paymob payment moves 1104 up and 1105 down by the amount', () => {
    const inv = openInvoice()
    const before = { paymob: net('1104'), ar: net('1105'), payments: db.payments.length }
    const res = callApi('POST', `/invoices/${inv.id}/payments`, { as: 'accountant@mercado.test', body: { amount: 100, account: '1104' } })
    expect(res.status).toBe(200)
    expect(round2(net('1104') - before.paymob)).toBe(100)
    expect(round2(before.ar - net('1105'))).toBe(100)
    expect(db.payments.length).toBe(before.payments + 1)
    expect(db.payments.at(-1)).toMatchObject({ invoice_id: inv.id, amount: 100, account: '1104' })
  })

  test('only cash and bank accounts take payments', () => {
    const inv = openInvoice()
    const res = callApi('POST', `/invoices/${inv.id}/payments`, { as: 'accountant@mercado.test', body: { amount: 10, account: '5209' } })
    expect(res.status).toBe(422)
    expect(res.body.errors.account).toBeTruthy()
  })
})

describe('stock movements', () => {
  test('an adjustment of −2 on a material moves 1106 down and 5208 up by 2 × cost', () => {
    const ink = productByKey.ink
    const before = { stock: net('1106'), diff: net('5208') }
    const res = callApi('POST', '/stock-movements', { as: 'store@mercado.test', body: { type: 'adjustment', product_id: ink.id, quantity: -2, from_warehouse_id: 1 } })
    expect(res.status).toBe(201)
    expect(round2(before.stock - net('1106'))).toBe(2 * ink.cost_price)
    expect(round2(net('5208') - before.diff)).toBe(2 * ink.cost_price)
  })

  test('goods in post to stock against purchases to be settled; transfers post nothing', () => {
    const pen = productByKey.pen
    const before = { goods: net('1107'), clearing: net('2105'), entries: db.journal.length }
    expect(callApi('POST', '/stock-movements', { as: 'store@mercado.test', body: { type: 'in', product_id: pen.id, quantity: 100, to_warehouse_id: 3 } }).status).toBe(201)
    expect(round2(net('1107') - before.goods)).toBe(100 * pen.cost_price)
    expect(round2(before.clearing - net('2105'))).toBe(100 * pen.cost_price)
    const entries = db.journal.length
    expect(callApi('POST', '/stock-movements', { as: 'store@mercado.test', body: { type: 'transfer', product_id: pen.id, quantity: 10, from_warehouse_id: 3, to_warehouse_id: 4 } }).status).toBe(201)
    expect(db.journal.length).toBe(entries)
  })

  test('a material cannot go to the showroom', () => {
    const res = callApi('POST', '/stock-movements', { as: 'store@mercado.test', body: { type: 'in', product_id: productByKey.ink.id, quantity: 5, to_warehouse_id: 4 } })
    expect(res.status).toBe(422)
    expect(res.body.errors.to_warehouse_id).toBeTruthy()
  })

  test('after all of the above the books still agree with invoices and stock', () => {
    const tb = trialBalance(db.journal, leaves())
    expect(tb.debit).toBe(tb.credit)
    const owed = round2(db.invoices.filter((i) => !i.is_draft).reduce((s, i) => s + i.total - i.paid - (i.credited ?? 0), 0))
    expect(net('1105')).toBe(owed)
    const value = (type) => round2(db.products.filter((p) => p.type === type).reduce((s, p) => s + Object.values(db.stock[p.id] ?? {}).reduce((q, x) => q + x, 0) * p.cost_price, 0))
    expect(net('1106')).toBe(value('material'))
    expect(net('1107')).toBe(value('stocked'))
  })
})

describe('reads', () => {
  test('accounts carry ledger balances and groups roll up', () => {
    const { data } = callApi('GET', '/accounts', { as: 'accountant@mercado.test' }).body
    const byCode = Object.fromEntries(data.map((a) => [a.code, a]))
    expect(byCode['1105'].balance).toBe(net('1105'))
    expect(byCode['2103'].balance).toBe(-net('2103'))
    expect(byCode['11'].is_group).toBe(true)
    const kids = data.filter((a) => a.parent_code === '11').reduce((s, a) => s + a.balance, 0)
    expect(byCode['11'].balance).toBe(round2(kids))
  })

  test('journal entries show their source and account codes', () => {
    const { data } = callApi('GET', '/journal-entries', { as: 'accountant@mercado.test', query: { search: 'INV' } }).body
    expect(data[0].source?.type).toBeTruthy()
    expect(data[0].lines[0].account.code).toMatch(/^\d{4}$/)
  })

  test('products expose type, line and B2B price; made-to-order items have no stock', () => {
    const { data } = callApi('GET', '/products', { query: { type: 'printed', per_page: 100 } }).body
    expect(data.length).toBeGreaterThan(5)
    expect(data.every((p) => p.type === 'printed' && p.stock_qty === null && p.stock_level === null)).toBe(true)
    expect(data[0]).toMatchObject({ line: 'print', line_label: 'طباعة' })
    expect(data[0].b2b_price).toBeLessThan(data[0].sale_price)
    const ads = callApi('GET', '/products', { query: { line: 'ads', per_page: 100 } }).body.data
    expect(ads.length).toBeGreaterThan(0)
    expect(ads.every((p) => p.line === 'ads')).toBe(true)
  })

  test('the dashboard splits revenue by business line', () => {
    const { data } = callApi('GET', '/dashboard/summary', { query: { period: 30 } }).body
    expect(data.by_line.map((l) => l.id).sort()).toEqual(['ads', 'print'])
    const split = round2(data.by_line.reduce((s, l) => s + l.amount, 0))
    expect(split).toBe(data.revenue.total)
    expect(data.revenue.series).toHaveLength(30)
  })
})

describe('the books stay with the stock', () => {
  const value = (type) => round2(db.products.filter((p) => p.type === type).reduce((s, p) => s + Object.values(db.stock[p.id] ?? {}).reduce((q, x) => q + x, 0) * p.cost_price, 0))
  const asBody = (p, extra = {}) => ({
    name: p.name, sku: p.sku, type: p.type, line: p.line, category_id: p.category_id, unit: p.unit,
    cost_price: p.cost_price, sale_price: p.sale_price, b2b_price: p.b2b_price, min_qty: p.min_qty,
    reorder_level: p.reorder_level, status: p.status, on_website: p.on_website, ...extra,
  })

  test('two lines of one stocked item that together pass what is on hand are refused', () => {
    const mug = productByKey.mug
    const have = onHand('mug')
    const half = Math.floor(have / 2) + 1
    const res = issue([
      { product_id: mug.id, quantity: half, unit_price: mug.sale_price },
      { product_id: mug.id, quantity: half, unit_price: mug.sale_price },
    ])
    expect(res.status).toBe(422)
    expect(res.body.errors['items.1.quantity'][0]).toContain(`${have}`)
    expect(onHand('mug')).toBe(have)
  })

  test('an empty stocked item changed to a material is stored in material warehouses', () => {
    const made = callApi('POST', '/products', {
      body: { name: 'ورق كرافت', sku: 'MT-499', type: 'stocked', line: 'print', category_id: db.categories.find((c) => c.line === 'print').id, unit: 'فرخ', cost_price: 2, sale_price: 3, min_qty: 1, reorder_level: 10 },
    })
    expect(made.status).toBe(201)
    const p = db.products.find((x) => x.id === made.body.data.id)
    expect(callApi('PUT', `/products/${p.id}`, { body: asBody(p, { type: 'material', sale_price: null }) }).status).toBe(200)
    const res = callApi('POST', '/stock-movements', { as: 'store@mercado.test', body: { type: 'in', product_id: p.id, quantity: 10, to_warehouse_id: 1 } })
    expect(res.status).toBe(201)
    expect(db.stock[p.id]).toEqual({ 1: 10, 2: 0 })
  })

  test('a new cost on an item with stock revalues the stock account', () => {
    const pen = productByKey.pen
    const res = callApi('PUT', `/products/${pen.id}`, { body: asBody(pen, { cost_price: pen.cost_price + 0.5 }) })
    expect(res.status).toBe(200)
    expect(net('1107')).toBe(value('stocked'))
    expect(net('1106')).toBe(value('material'))
  })
})
