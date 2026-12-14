// What the mock backend does when a document is issued or stock moves. Each
// operation changes the records and posts its journal entry, the way a Laravel
// service class would inside one DB transaction.
import { post, docNumber } from './seed/post'
import { lineAmount } from '../../domain/documents'
import { round2 } from '../../domain/money'
import { isoDate, today } from './seed/random'

export const TRACKED = ['material', 'stocked']
export const isTracked = (p) => TRACKED.includes(p.type)
export const stockAccount = (p) => (p.type === 'material' ? '1106' : '1107')
// Taking stock out for use: materials go to production cost, goods to cost of sales.
export const usageAccount = (p) => (p.type === 'material' ? '5101' : '5102')
export const revenueAccount = (line) => (line === 'ads' ? '4102' : '4101')

export const onHand = (db, p) => Object.values(db.stock[p.id] ?? {}).reduce((s, q) => s + q, 0)
export const holdsWarehouses = (db, p) => db.warehouses.filter((w) => w.holds === p.type)

export function moveStock(db, { type, product, quantity, from = null, to = null, note = '', userId, date = isoDate(today()) }) {
  if (from) db.stock[product.id][from] -= quantity
  if (to) db.stock[product.id][to] += quantity
  const m = {
    id: db.movements.reduce((max, x) => Math.max(max, x.id), 0) + 1,
    reference: docNumber(db, 'STK', date, 4),
    type,
    product_id: product.id,
    quantity,
    from_warehouse_id: from,
    to_warehouse_id: to,
    user_id: userId,
    note,
    created_at: new Date().toISOString(),
  }
  db.movements.unshift(m)
  return m
}

// The journal entry a stock movement carries. Transfers change place, not value.
export function postMovement(db, m, product, userId) {
  const value = round2(Math.abs(m.quantity) * product.cost_price)
  if (!value || m.type === 'transfer') return null
  const stock = stockAccount(product)
  const lines = {
    in: [{ account: stock, debit: value }, { account: '2105', credit: value }],
    out: [{ account: usageAccount(product), debit: value }, { account: stock, credit: value }],
    adjustment:
      m.quantity < 0
        ? [{ account: '5208', debit: value }, { account: stock, credit: value }]
        : [{ account: stock, debit: value }, { account: '5208', credit: value }],
  }[m.type]
  return post(db, {
    date: m.created_at.slice(0, 10),
    description: `${m.note || 'حركة مخزون'} — ${product.name} (${m.reference})`,
    source: { type: 'movement', id: m.id },
    lines,
    created_by: userId,
  })
}

// Issuing an invoice: the sale entry, then stock out and cost of sales for ready goods.
export function postInvoice(db, inv, customer, userId) {
  // Items a website seller supplies: Mercado books its commission, the rest is owed to the seller.
  const vendorOf = (it) => {
    const p = db.products.find((x) => x.id === it.product_id)
    return p?.vendor_id ? db.vendors?.find((v) => v.id === p.vendor_id) : null
  }
  const own = inv.items.filter((it) => !vendorOf(it))
  const byLine = (line) => round2(own.filter((it) => it.line === line).reduce((s, it) => s + lineAmount(it), 0))
  let commission = 0
  let owed = 0
  for (const it of inv.items) {
    const v = vendorOf(it)
    if (!v) continue
    const amount = lineAmount(it)
    const cut = round2((amount * v.commission_pct) / 100)
    commission = round2(commission + cut)
    owed = round2(owed + amount - cut)
    v.earned = round2((v.earned ?? 0) + amount - cut)
    v.sales = round2((v.sales ?? 0) + amount)
  }
  post(db, {
    date: inv.issue_date,
    description: `فاتورة ${inv.number} — ${customer.name}`,
    source: { type: 'invoice', id: inv.id },
    lines: [
      { account: '1105', debit: inv.total },
      { account: '4101', credit: byLine('print') },
      { account: '4102', credit: byLine('ads') },
      { account: '4103', credit: commission },
      { account: '2102', credit: owed },
      { account: '2103', credit: inv.tax },
    ],
    created_by: userId,
  })

  // Company orders ship from the main store; walk-in sales from the showroom first.
  const personal = customer.type === 'individual'
  for (const it of inv.items) {
    const p = db.products.find((x) => x.id === it.product_id)
    if (p.type !== 'stocked') continue
    const order = holdsWarehouses(db, p).map((w) => w.id)
    if (personal) order.reverse()
    let need = it.quantity
    for (const wid of order) {
      const take = Math.min(need, db.stock[p.id][wid])
      if (take <= 0) continue
      moveStock(db, { type: 'out', product: p, quantity: take, from: wid, note: `صرف للفاتورة ${inv.number}`, userId, date: inv.issue_date })
      need -= take
      if (!need) break
    }
    const cost = round2(it.quantity * p.cost_price)
    post(db, {
      date: inv.issue_date,
      description: `تكلفة بضاعة الفاتورة ${inv.number}`,
      source: { type: 'cogs', id: inv.id },
      lines: [{ account: '5102', debit: cost }, { account: '1107', credit: cost }],
      created_by: userId,
    })
  }
}

// A new cost on an item with stock on hand: the stock account follows, against stock differences.
export function revalue(db, product, oldCost, userId) {
  const qty = onHand(db, product)
  const diff = round2(qty * product.cost_price - qty * oldCost)
  if (!isTracked(product) || !diff) return null
  const stock = stockAccount(product)
  return post(db, {
    date: isoDate(today()),
    description: `إعادة تقييم «${product.name}» من ${oldCost} إلى ${product.cost_price} (${qty} ${product.unit})`,
    source: { type: 'revaluation', id: product.id },
    lines:
      diff > 0
        ? [{ account: stock, debit: diff }, { account: '5208', credit: diff }]
        : [{ account: '5208', debit: -diff }, { account: stock, credit: -diff }],
    created_by: userId,
  })
}

export function recordPayment(db, inv, { amount, account, userId, date = isoDate(today()) }) {
  const payment = { id: db.payments.reduce((max, x) => Math.max(max, x.id), 0) + 1, invoice_id: inv.id, date, amount, account }
  db.payments.push(payment)
  inv.paid = round2(inv.paid + amount)
  post(db, {
    date,
    description: `تحصيل ${inv.number}`,
    source: { type: 'payment', id: payment.id },
    lines: [{ account, debit: amount }, { account: '1105', credit: amount }],
    created_by: userId,
  })
  return payment
}
