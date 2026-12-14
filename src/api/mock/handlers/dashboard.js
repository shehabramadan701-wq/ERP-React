import { route } from '../router'
import { db } from '../seed/db'
import { ok } from '../http'
import { invoiceResource, productResource, leaveResource } from '../resources'
import { isTracked } from '../operations'
import { lineAmount } from '../../../domain/documents'
import { round2 } from '../../../domain/money'
import { isoDate, today } from '../seed/random'

const sum = (list, f) => list.reduce((s, x) => s + f(x), 0)

const DAY = 86_400_000

// GET /api/dashboard/summary?period=30
// Everything here is read from issued invoices (amounts before VAT).
route('GET', '/dashboard/summary', ({ query }) => {
  const period = [7, 30, 90].includes(Number(query.period)) ? Number(query.period) : 30
  const end = today()
  const days = (n, offset) => Array.from({ length: n }, (_, i) => isoDate(new Date(end.getTime() - (offset + n - 1 - i) * DAY)))
  const currentDays = days(period, 0)
  const previousDays = days(period, period)
  const from = currentDays[0]
  const to = currentDays.at(-1)

  const issued = db.invoices.filter((i) => !i.is_draft)
  const daily = new Map()
  for (const inv of issued) daily.set(inv.issue_date, (daily.get(inv.issue_date) ?? 0) + inv.subtotal)
  const inPeriod = issued.filter((i) => i.issue_date >= from && i.issue_date <= to)

  const revenue = round2(sum(inPeriod, (i) => i.subtotal))
  const prevRevenue = round2(sum(previousDays, (d) => daily.get(d) ?? 0))
  // Paid on the day it was issued (walk-in and online) versus sold on terms.
  const cash = round2(sum(inPeriod.filter((i) => i.due_date === i.issue_date), (i) => i.subtotal))

  const catTotals = new Map()
  const lineTotals = new Map()
  for (const inv of inPeriod) {
    for (const it of inv.items) {
      const amount = lineAmount(it)
      const p = db.products.find((x) => x.id === it.product_id)
      if (p) catTotals.set(p.category_id, (catTotals.get(p.category_id) ?? 0) + amount)
      lineTotals.set(it.line, (lineTotals.get(it.line) ?? 0) + amount)
    }
  }
  const by_category = db.categories
    .map((c) => ({ id: c.id, name: c.name, line: c.line, amount: round2(catTotals.get(c.id) ?? 0) }))
    .filter((c) => c.amount > 0)
    .toSorted((a, b) => b.amount - a.amount)
  const by_line = db.lines.map((l) => ({ id: l.id, name: l.name, amount: round2(lineTotals.get(l.id) ?? 0) }))

  const invoices = db.invoices.map((i) => invoiceResource(i))
  const open = invoices.filter((i) => i.status !== 'paid' && i.status !== 'draft')
  const overdue = open.filter((i) => i.status === 'overdue')

  const products = db.products.filter((p) => p.status === 'active' && isTracked(p)).map((p) => productResource(p))
  const low = products.filter((p) => p.stock_level !== 'ok').toSorted((a, b) => a.stock_qty / a.reorder_level - b.stock_qty / b.reorder_level)

  const att = db.attendance
  const expected = att.filter((a) => a.state !== 'leave').length
  const present = att.filter((a) => a.state === 'present' || a.state === 'late').length

  return ok({
    data: {
      period: { days: period, from, to, previous_from: previousDays[0], previous_to: previousDays.at(-1) },
      revenue: {
        total: revenue,
        previous: prevRevenue,
        cash,
        credit: round2(revenue - cash),
        series: currentDays.map((date) => ({ date, value: round2(daily.get(date) ?? 0) })),
      },
      receivables: { total: round2(sum(open, (i) => i.balance)), overdue: round2(sum(overdue, (i) => i.balance)), overdue_count: overdue.length },
      stock: { low_count: low.filter((p) => p.stock_level === 'low').length, out_count: low.filter((p) => p.stock_level === 'out').length },
      attendance: {
        rate: expected ? present / expected : 0,
        present,
        expected,
        late: att.filter((a) => a.state === 'late').length,
        absent: att.filter((a) => a.state === 'absent').length,
      },
      by_category,
      by_line,
      recent_invoices: invoices.filter((i) => i.status !== 'draft').slice(0, 9),
      channels: ['direct', 'web'].map((id) => ({ id, name: id === 'web' ? 'الموقع والمتجر' : 'مبيعات مباشرة', amount: round2(sum(inPeriod.filter((i) => (i.channel ?? 'direct') === id), (i) => i.subtotal)) })),
      production: {
        open: db.workOrders.filter((w) => !['ready', 'delivered'].includes(w.stage)).length,
        late: db.workOrders.filter((w) => !['ready', 'delivered'].includes(w.stage) && w.due_date < to).length,
        ready: db.workOrders.filter((w) => w.stage === 'ready').length,
        by_stage: ['design', 'proof', 'print', 'finish', 'ready'].map((stage) => ({ stage, count: db.workOrders.filter((w) => w.stage === stage).length })),
      },
      web: { new: db.webOrders.filter((w) => w.status === 'new').length, in_progress: db.webOrders.filter((w) => ['confirmed', 'in_production', 'shipped'].includes(w.status)).length },
      approvals: { purchase_orders: db.purchaseOrders.filter((po) => po.status === 'pending').length, quotes_waiting: db.quotes.filter((q) => q.status === 'sent' && q.valid_until >= to).length },
      attention: {
        leave_requests: db.leaves.filter((l) => l.status === 'pending').map(leaveResource),
        overdue_invoices: overdue.toSorted((a, b) => b.balance - a.balance).slice(0, 4),
        low_stock: low.slice(0, 5),
      },
    },
  })
})
