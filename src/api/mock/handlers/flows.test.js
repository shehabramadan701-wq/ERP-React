import { describe, expect, test } from 'vitest'
import { balances, trialBalance } from '../../../domain/ledger'
import { round2 } from '../../../domain/money'
import { db } from '../seed/db'
import { productByKey } from '../seed/catalog'
import { callApi } from '../testing'

const net = (code) => balances(db.journal).get(code) ?? 0
const leaves = () => db.accounts.filter((a) => !db.accounts.some((c) => c.parent_code === a.code))
const balanced = () => {
  const tb = trialBalance(db.journal, leaves())
  expect(tb.debit).toBe(tb.credit)
}
const company = () => db.customers.find((c) => c.type === 'company')
const onHand = (p) => Object.values(db.stock[p.id]).reduce((s, q) => s + q, 0)

describe('quote → order → work orders → invoice', () => {
  test('accepting a quote makes an order; confirming makes a work order per printed line; invoicing posts the sale', () => {
    const cards = productByKey.cards
    const q = callApi('POST', '/quotes', { as: 'sales@mercado.test', body: { customer_id: company().id, date: '2026-12-14', items: [{ product_id: cards.id, quantity: 500, unit_price: cards.b2b_price }], send: true } })
    expect(q.status).toBe(201)
    expect(q.body.data.status).toBe('sent')
    const accepted = callApi('POST', `/quotes/${q.body.data.id}/accept`, { as: 'sales@mercado.test' })
    expect(accepted.status).toBe(201)
    const order = accepted.body.data.order
    expect(order.status).toBe('open')
    expect(callApi('GET', `/quotes/${q.body.data.id}`).body.data.status).toBe('accepted')

    const confirmed = callApi('POST', `/orders/${order.id}/confirm`, { as: 'sales@mercado.test' })
    expect(confirmed.body.data.work_orders.total).toBe(1)

    const ar = net('1105')
    const inv = callApi('POST', `/orders/${order.id}/invoice`, { as: 'sales@mercado.test' })
    expect(inv.status).toBe(201)
    expect(round2(net('1105') - ar)).toBe(inv.body.data.total)
    expect(callApi('POST', `/orders/${order.id}/invoice`, { as: 'sales@mercado.test' }).status).toBe(422)
    balanced()
  })

  test('an expired quote cannot be accepted', () => {
    const expired = db.quotes.find((x) => x.status === 'sent' && x.valid_until < '2026-12-14')
    expect(expired).toBeTruthy()
    const res = callApi('POST', `/quotes/${expired.id}/accept`, { as: 'sales@mercado.test' })
    expect(res.status).toBe(422)
    expect(res.body.message).toContain('انتهت صلاحية')
  })
})

describe('work orders', () => {
  test('entering print issues the recipe from material stock at cost', () => {
    const wo = db.workOrders.find((w) => w.stage === 'proof' && !w.materials_issued)
    expect(wo).toBeTruthy()
    const before = { mat: net('1106'), cost: net('5101') }
    const res = callApi('POST', `/work-orders/${wo.id}/advance`, { as: 'production@mercado.test' })
    expect(res.status).toBe(200)
    expect(res.body.data.stage).toBe('print')
    const used = round2(before.mat - net('1106'))
    expect(used).toBeGreaterThan(0)
    expect(round2(net('5101') - before.cost)).toBe(used)
    balanced()
  })

  test('short of materials the order stays in proof with a 422 naming the material', () => {
    const wo = db.workOrders.find((w) => w.stage === 'proof' && !w.materials_issued) ?? db.workOrders.find((w) => w.stage === 'design')
    const keep = structuredClone(db.stock)
    for (const id of Object.keys(db.stock)) {
      const p = db.products.find((x) => x.id === Number(id))
      if (p.type === 'material') for (const w of Object.keys(db.stock[id])) db.stock[id][w] = 0
    }
    wo.stage = 'proof'
    const res = callApi('POST', `/work-orders/${wo.id}/advance`, { as: 'production@mercado.test' })
    db.stock = keep
    expect(res.status).toBe(422)
    expect(res.body.message).toContain('الخامات مش كفاية')
    expect(wo.stage).toBe('proof')
  })

  test('the sales role cannot move work orders', () => {
    const wo = db.workOrders.find((w) => w.stage === 'design')
    expect(callApi('POST', `/work-orders/${wo.id}/advance`, { as: 'sales@mercado.test' }).status).toBe(403)
  })
})

describe('returns', () => {
  test('a return of a stocked line: AR down by the total, VAT back, goods back at cost', () => {
    const pen = productByKey.pen
    const inv = callApi('POST', '/invoices', { as: 'sales@mercado.test', body: { customer_id: company().id, issue_date: '2026-12-14', due_date: '2026-12-28', items: [{ product_id: pen.id, quantity: 40, unit_price: pen.b2b_price }] } }).body.data
    const before = { ar: net('1105'), vat: net('2103'), goods: net('1107'), pens: onHand(pen) }
    const res = callApi('POST', '/returns', { as: 'sales@mercado.test', body: { invoice_id: inv.id, reason: 'عيب', items: [{ product_id: pen.id, quantity: 10 }] } })
    expect(res.status).toBe(201)
    const ret = res.body.data
    expect(round2(before.ar - net('1105'))).toBe(ret.total)
    expect(round2(net('2103') - before.vat)).toBe(ret.tax)
    expect(round2(net('1107') - before.goods)).toBe(10 * pen.cost_price)
    expect(onHand(pen)).toBe(before.pens + 10)
    expect(callApi('GET', `/invoices/${inv.id}`).body.data.balance).toBe(round2(inv.total - ret.total))
    const tooMany = callApi('POST', '/returns', { as: 'sales@mercado.test', body: { invoice_id: inv.id, reason: 'تاني', items: [{ product_id: pen.id, quantity: 31 }] } })
    expect(tooMany.status).toBe(422)
    balanced()
  })
})

describe('website', () => {
  test('a new web order goes confirm → ship → deliver and ends invoiced and paid', () => {
    const w = db.webOrders.find((x) => x.status === 'new')
    expect(callApi('POST', `/web-orders/${w.id}/confirm`, { as: 'sales@mercado.test' }).status).toBe(200)
    for (const wo of db.workOrders.filter((x) => x.order_id === w.order_id)) {
      while (wo.stage !== 'ready') expect(callApi('POST', `/work-orders/${wo.id}/advance`, { as: 'production@mercado.test' }).status).toBe(200)
    }
    expect(callApi('POST', `/web-orders/${w.id}/ship`, { as: 'sales@mercado.test' }).status).toBe(200)
    const done = callApi('POST', `/web-orders/${w.id}/deliver`, { as: 'sales@mercado.test' })
    expect(done.status).toBe(200)
    expect(done.body.data.status).toBe('delivered')
    const inv = db.invoices.find((i) => i.id === done.body.data.invoice.id)
    expect(inv.channel).toBe('web')
    expect(inv.paid).toBe(inv.total)
    balanced()
  })

  test('a vendor payout cannot pass what is due and moves 2102 down', () => {
    const v = db.vendors.find((x) => x.earned - x.paid > 100)
    const due = round2(v.earned - v.paid)
    expect(callApi('POST', `/vendors/${v.id}/payouts`, { as: 'accountant@mercado.test', body: { amount: due + 1, account: '1102' } }).status).toBe(422)
    const before = net('2102')
    expect(callApi('POST', `/vendors/${v.id}/payouts`, { as: 'accountant@mercado.test', body: { amount: 100, account: '1102' } }).status).toBe(201)
    expect(round2(net('2102') - before)).toBe(100)
  })
})

describe('purchasing', () => {
  test('PO: storekeeper cannot approve; admin approves; receive half; bill; pay — each step in the ledger', () => {
    const paper = productByKey.paper150
    const supplier = db.suppliers.find((s) => s.supplies.includes('paper150'))
    const po = callApi('POST', '/purchase-orders', { as: 'production@mercado.test', body: { supplier_id: supplier.id, submit: true, items: [{ product_id: paper.id, quantity: 10, unit_price: paper.cost_price }] } }).body.data
    expect(po.status).toBe('pending')
    expect(callApi('POST', `/purchase-orders/${po.id}/approve`, { as: 'store@mercado.test' }).status).toBe(403)
    expect(callApi('POST', `/purchase-orders/${po.id}/approve`).status).toBe(200)

    const before = { stock: net('1106'), grni: net('2105'), qty: onHand(paper) }
    expect(callApi('POST', `/purchase-orders/${po.id}/receive`, { as: 'store@mercado.test', body: { lines: [{ product_id: paper.id, quantity: 11 }] } }).status).toBe(422)
    const got = callApi('POST', `/purchase-orders/${po.id}/receive`, { as: 'store@mercado.test', body: { lines: [{ product_id: paper.id, quantity: 4 }] } })
    expect(got.body.data.status).toBe('partial')
    expect(onHand(paper)).toBe(before.qty + 4)
    expect(round2(net('1106') - before.stock)).toBe(round2(4 * paper.cost_price))

    const ap = net('2101')
    const bill = callApi('POST', `/purchase-orders/${po.id}/bill`, { as: 'accountant@mercado.test' }).body.data
    expect(bill.subtotal).toBe(round2(4 * paper.cost_price))
    expect(round2(net('2105'))).toBe(round2(before.grni))
    expect(round2(ap - net('2101'))).toBe(bill.total)

    const paid = callApi('POST', `/bills/${bill.id}/payments`, { as: 'accountant@mercado.test', body: { amount: bill.total, account: '1102' } })
    expect(paid.body.data.status).toBe('paid')
    expect(round2(net('2101'))).toBe(round2(ap))
    balanced()
  })
})

describe('treasury, expenses, payroll, count', () => {
  test('a transfer cannot pass the balance; an expense with VAT splits 1108', () => {
    const cash = round2(net('1101'))
    expect(callApi('POST', '/treasury/transfers', { as: 'accountant@mercado.test', body: { from: '1101', to: '1102', amount: cash + 1 } }).status).toBe(422)
    expect(callApi('POST', '/treasury/transfers', { as: 'accountant@mercado.test', body: { from: '1101', to: '1102', amount: 1000 } }).status).toBe(201)
    expect(round2(net('1101'))).toBe(round2(cash - 1000))

    const vat = net('1108')
    const res = callApi('POST', '/expenses', { as: 'accountant@mercado.test', body: { account: '5204', amount: 2000, tax: 280, paid_from: '1102', description: 'صيانة' } })
    expect(res.status).toBe(201)
    expect(round2(net('1108') - vat)).toBe(280)
    expect(callApi('POST', '/expenses', { as: 'accountant@mercado.test', body: { account: '4101', amount: 10, paid_from: '1102', description: 'غلط' } }).status).toBe(422)
    balanced()
  })

  test('payroll: approve books gross, clears advances, owes net; paying clears 2104', () => {
    const draft = callApi('GET', '/payroll', { as: 'hr@mercado.test' }).body.data.current
    expect(draft.status).toBe('draft')
    const before = { adv: net('1109'), owed: net('2104'), cost: net('5201') }
    expect(callApi('POST', '/payroll/approve', { as: 'accountant@mercado.test' }).status).toBe(403)
    const run = callApi('POST', '/payroll/approve', { as: 'hr@mercado.test' }).body.data
    expect(round2(net('5201') - before.cost)).toBe(run.gross)
    expect(round2(before.adv - net('1109'))).toBe(run.deductions)
    expect(round2(before.owed - net('2104'))).toBe(run.net)
    expect(callApi('POST', '/payroll/pay', { as: 'accountant@mercado.test', body: { account: '1102' } }).status).toBe(200)
    expect(round2(net('2104'))).toBe(round2(before.owed))
    balanced()
  })

  test('approving a count books the difference to 5208 and sets stock to what was counted', () => {
    const c = db.stockCounts.find((x) => x.status === 'counting')
    const lines = c.lines.map((l, i) => ({ product_id: l.product_id, counted: i === 0 ? Math.max(0, l.system - 2) : l.system }))
    expect(callApi('POST', `/stock-counts/${c.id}/approve`, { as: 'store@mercado.test' }).status).toBe(422)
    callApi('PUT', `/stock-counts/${c.id}`, { as: 'store@mercado.test', body: { lines } })
    const first = c.lines[0]
    const p = db.products.find((x) => x.id === first.product_id)
    const before = net('5208')
    const live = db.stock[p.id][c.warehouse_id]
    expect(callApi('POST', `/stock-counts/${c.id}/approve`, { as: 'store@mercado.test' }).status).toBe(200)
    expect(db.stock[p.id][c.warehouse_id]).toBe(lines[0].counted)
    expect(round2(net('5208') - before)).toBe(round2((live - lines[0].counted) * p.cost_price))
    balanced()
  })
})

describe('reports', () => {
  test('the balance sheet balances and the trial balance totals agree', () => {
    const bs = callApi('GET', '/reports/balance', { as: 'accountant@mercado.test' }).body.data
    expect(bs.highlights[2].value).toBe(0)
    const tb = callApi('GET', '/reports/trial', { as: 'accountant@mercado.test', query: { from: '2025-01-01' } }).body.data
    expect(tb.totals.debit).toBe(tb.totals.credit)
  })

  test('every report answers with columns and rows', () => {
    const list = callApi('GET', '/reports', { as: 'accountant@mercado.test' }).body.data
    expect(list.length).toBeGreaterThan(8)
    for (const r of list) {
      const res = callApi('GET', `/reports/${r.key}`, { as: 'accountant@mercado.test' })
      expect(res.status, r.key).toBe(200)
      expect(res.body.data.columns.length, r.key).toBeGreaterThan(1)
      expect(Array.isArray(res.body.data.rows), r.key).toBe(true)
    }
  })

  test('notifications follow the role', () => {
    const admin = callApi('GET', '/notifications').body.data.map((n) => n.id)
    const hr = callApi('GET', '/notifications', { as: 'hr@mercado.test' }).body.data.map((n) => n.id)
    expect(admin).toContain('po-pending')
    expect(hr).not.toContain('po-pending')
    expect(hr.every((id) => !id.startsWith('web'))).toBe(true)
  })
})
