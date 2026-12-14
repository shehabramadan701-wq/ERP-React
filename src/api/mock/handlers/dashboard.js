import { route } from '../router'
import { db } from '../seed/db'
import { ok } from '../http'
import { invoiceResource, productResource, leaveResource } from '../resources'

const sum = (list, f) => list.reduce((s, x) => s + f(x), 0)

// GET /api/dashboard/summary?period=30
route('GET', '/dashboard/summary', ({ query }) => {
  const period = [7, 30, 90].includes(Number(query.period)) ? Number(query.period) : 30
  const series = db.dailySales
  const current = series.slice(-period)
  const previous = series.slice(-period * 2, -period)

  const revenue = sum(current, (d) => d.value)
  const prevRevenue = sum(previous, (d) => d.value)
  const cash = Math.round(sum(current, (d) => d.value * d.cash_share))

  // Category split, taken from invoice lines and applied to the period total.
  const catTotals = new Map()
  for (const inv of db.invoices) {
    for (const it of inv.items) {
      const p = db.products.find((x) => x.id === it.product_id)
      if (!p) continue
      catTotals.set(p.category_id, (catTotals.get(p.category_id) ?? 0) + it.quantity * it.unit_price)
    }
  }
  const catSum = [...catTotals.values()].reduce((a, b) => a + b, 0) || 1
  const by_category = db.categories
    .map((c) => ({ id: c.id, name: c.name, amount: Math.round(((catTotals.get(c.id) ?? 0) / catSum) * revenue) }))
    .toSorted((a, b) => b.amount - a.amount)

  const invoices = db.invoices.map((i) => invoiceResource(i))
  const open = invoices.filter((i) => i.status !== 'paid' && i.status !== 'draft')
  const overdue = open.filter((i) => i.status === 'overdue')

  const products = db.products.filter((p) => p.status === 'active').map((p) => productResource(p))
  const low = products.filter((p) => p.stock_level !== 'ok').toSorted((a, b) => a.stock_qty / a.reorder_level - b.stock_qty / b.reorder_level)

  const att = db.attendance
  const expected = att.filter((a) => a.state !== 'leave').length
  const present = att.filter((a) => a.state === 'present' || a.state === 'late').length

  return ok({
    data: {
      period: { days: period, from: current[0].date, to: current.at(-1).date, previous_from: previous[0]?.date, previous_to: previous.at(-1)?.date },
      revenue: {
        total: revenue,
        previous: prevRevenue,
        cash,
        credit: revenue - cash,
        series: current.map(({ date, value }) => ({ date, value })),
      },
      receivables: { total: sum(open, (i) => i.balance), overdue: sum(overdue, (i) => i.balance), overdue_count: overdue.length },
      stock: { low_count: low.filter((p) => p.stock_level === 'low').length, out_count: low.filter((p) => p.stock_level === 'out').length },
      attendance: {
        rate: expected ? present / expected : 0,
        present,
        expected,
        late: att.filter((a) => a.state === 'late').length,
        absent: att.filter((a) => a.state === 'absent').length,
      },
      by_category,
      recent_invoices: invoices.filter((i) => i.status !== 'draft').slice(0, 9),
      attention: {
        leave_requests: db.leaves.filter((l) => l.status === 'pending').map(leaveResource),
        overdue_invoices: overdue.toSorted((a, b) => b.balance - a.balance).slice(0, 4),
        low_stock: low.slice(0, 5),
      },
    },
  })
})
