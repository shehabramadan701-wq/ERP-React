import { route } from '../router'
import { db, nextId } from '../seed/db'
import { ok, created, notFound, validate, required, invalid } from '../http'
import { paginate, sortBy, matchesSearch } from '../paginate'
import { invoiceResource, invoiceStatus, journalResource, productQty, find } from '../resources'
import { isoDate, today } from '../seed/random'
import { currentUser } from './auth'

route('GET', '/customers', () => ok({ data: db.customers }))

route('GET', '/invoices', ({ query }) => {
  let rows = db.invoices.map((i) => invoiceResource(i))
  rows = rows.filter(
    (i) => matchesSearch(query.search, i.number, i.customer?.name) && (!query.status || i.status === query.status),
  )
  return ok(paginate(sortBy(rows, query.sort || '-issue_date'), query, '/api/invoices'))
})

route('GET', '/invoices/summary', () => {
  const open = db.invoices.map((i) => invoiceResource(i)).filter((i) => i.status !== 'paid' && i.status !== 'draft')
  const buckets = [
    { key: 'current', label: 'لم يحن موعدها', amount: 0, count: 0 },
    { key: '1_30', label: 'متأخرة حتى 30 يومًا', amount: 0, count: 0 },
    { key: '31_60', label: 'من 31 إلى 60 يومًا', amount: 0, count: 0 },
    { key: '60_plus', label: 'أكثر من 60 يومًا', amount: 0, count: 0 },
  ]
  for (const i of open) {
    const b = i.days_overdue === 0 ? 0 : i.days_overdue <= 30 ? 1 : i.days_overdue <= 60 ? 2 : 3
    buckets[b].amount += i.balance
    buckets[b].count++
  }
  const monthStart = isoDate(new Date(today().getFullYear(), today().getMonth(), 1))
  const issuedThisMonth = db.invoices.filter((i) => !i.is_draft && i.issue_date >= monthStart)
  return ok({
    data: {
      receivables: open.reduce((s, i) => s + i.balance, 0),
      open_count: open.length,
      overdue: buckets.slice(1).reduce((s, b) => s + b.amount, 0),
      aging: buckets,
      issued_this_month: issuedThisMonth.reduce((s, i) => s + i.total, 0),
      issued_this_month_count: issuedThisMonth.length,
    },
  })
})

route('GET', '/invoices/:id', ({ params }) => {
  const inv = find(db.invoices, params.id) ?? notFound()
  return ok({ data: invoiceResource(inv, { withItems: true }) })
})

// POST /api/invoices { customer_id, issue_date, due_date, items: [{ product_id, quantity, unit_price }], draft? }
route('POST', '/invoices', ({ body }) => {
  validate(body, {
    customer_id: [required('العميل')],
    issue_date: [required('تاريخ الإصدار')],
    due_date: [required('تاريخ الاستحقاق'), (v, b) => (v < b.issue_date ? 'تاريخ الاستحقاق قبل تاريخ الإصدار.' : null)],
    items: [(v) => (!Array.isArray(v) || !v.length ? 'أضف بندًا واحدًا على الأقل.' : null)],
  })
  const itemErrors = {}
  const items = body.items.map((it, idx) => {
    const p = find(db.products, it.product_id)
    if (!p) itemErrors[`items.${idx}.product_id`] = ['اختر صنفًا.']
    else if (Number(it.quantity) > productQty(p.id)) {
      itemErrors[`items.${idx}.quantity`] = [`المتاح من «${p.name}» ${productQty(p.id)} ${p.unit} فقط.`]
    }
    if (!(Number(it.quantity) > 0)) itemErrors[`items.${idx}.quantity`] = ['الكمية مطلوبة.']
    return { product_id: p?.id, description: p?.name, quantity: Number(it.quantity), unit_price: Number(it.unit_price) }
  })
  if (Object.keys(itemErrors).length) invalid(itemErrors)

  const subtotal = items.reduce((s, it) => s + it.quantity * it.unit_price, 0)
  const tax = Math.round(subtotal * 0.14)
  const id = nextId(db.invoices)
  const inv = {
    id,
    number: `INV-${new Date().getFullYear()}-${String(1180 + id).padStart(5, '0')}`,
    customer_id: Number(body.customer_id),
    issue_date: body.issue_date,
    due_date: body.due_date,
    items,
    subtotal,
    tax,
    total: subtotal + tax,
    paid: 0,
    is_draft: Boolean(body.draft),
    created_at: new Date().toISOString(),
  }
  db.invoices.unshift(inv)

  // Issuing (not drafting) takes the goods out of stock, main warehouse first.
  if (!inv.is_draft) {
    for (const it of items) {
      let need = it.quantity
      for (const w of db.warehouses) {
        const take = Math.min(need, db.stock[it.product_id][w.id])
        if (take <= 0) continue
        db.stock[it.product_id][w.id] -= take
        need -= take
        db.movements.unshift({
          id: nextId(db.movements),
          reference: `STK-${new Date().getFullYear()}-${String(400 + nextId(db.movements)).padStart(4, '0')}`,
          type: 'out',
          product_id: it.product_id,
          quantity: take,
          from_warehouse_id: w.id,
          to_warehouse_id: null,
          user_id: currentUser().id,
          note: `صرف للفاتورة ${inv.number}`,
          created_at: new Date().toISOString(),
        })
        if (!need) break
      }
    }
  }
  return created({ data: invoiceResource(inv, { withItems: true }) })
})

// POST /api/invoices/:id/payments { amount }
route('POST', '/invoices/:id/payments', ({ params, body }) => {
  const inv = find(db.invoices, params.id) ?? notFound()
  const balance = inv.total - inv.paid
  validate(body, {
    amount: [
      required('المبلغ'),
      (v) => (!(Number(v) > 0) ? 'اكتب مبلغًا أكبر من صفر.' : null),
      (v) => (Number(v) > balance ? `المتبقي على الفاتورة ${balance.toLocaleString('en-US')} ج.م فقط.` : null),
    ],
  })
  if (inv.is_draft) invalid({ amount: ['اعتمد الفاتورة أولًا قبل تسجيل دفعة.'] })
  inv.paid += Number(body.amount)
  return ok({ data: { ...invoiceResource(inv), status: invoiceStatus(inv) } })
})

route('GET', '/journal-entries', ({ query }) => {
  const rows = db.journal
    .map(journalResource)
    .filter((j) => matchesSearch(query.search, j.number, j.description) && (!query.status || j.status === query.status))
  return ok(paginate(sortBy(rows, '-date'), query, '/api/journal-entries'))
})

// POST /api/journal-entries { date, description, lines: [{ account_id, debit, credit }], post? }
route('POST', '/journal-entries', ({ body }) => {
  validate(body, {
    date: [required('التاريخ')],
    description: [required('البيان')],
    lines: [(v) => (!Array.isArray(v) || v.length < 2 ? 'القيد يحتاج سطرين على الأقل.' : null)],
  })
  const lines = body.lines
    .filter((l) => l.account_id)
    .map((l) => ({ account_id: Number(l.account_id), debit: Number(l.debit) || 0, credit: Number(l.credit) || 0 }))
  const debit = lines.reduce((s, l) => s + l.debit, 0)
  const credit = lines.reduce((s, l) => s + l.credit, 0)
  if (lines.length < 2) invalid({ lines: ['اختر حسابًا لكل سطر.'] })
  if (debit !== credit) invalid({ lines: [`القيد غير متوازن: الفرق ${Math.abs(debit - credit).toLocaleString('en-US')} ج.م.`] })
  if (debit === 0) invalid({ lines: ['اكتب مبالغ القيد.'] })
  const id = nextId(db.journal)
  const j = {
    id,
    number: `JV-${new Date().getFullYear()}-${String(300 + id).padStart(4, '0')}`,
    date: body.date,
    description: body.description.trim(),
    status: body.post ? 'posted' : 'draft',
    created_by: currentUser().id,
    lines,
  }
  db.journal.unshift(j)
  return created({ data: journalResource(j) })
})

// Flat list; the UI builds the tree from parent_id. Parent balances roll up from children.
route('GET', '/accounts', () => {
  const receivables = db.invoices
    .filter((i) => !i.is_draft)
    .reduce((s, i) => s + (i.total - i.paid), 0)
  const inventory = db.products.reduce((s, p) => s + productQty(p.id) * p.cost_price, 0)
  const yearSales = db.dailySales.reduce((s, d) => s + d.value, 0)
  const payroll = db.employees.filter((e) => e.status !== 'terminated').reduce((s, e) => s + e.salary, 0)
  const computed = { 5: receivables, 6: inventory, 13: payroll, 18: yearSales, 22: Math.round(yearSales * 0.79), 23: payroll * 6, 16: 1_240_000 }

  const leaf = db.accounts.map((a) => ({ ...a, balance: computed[a.id] ?? a.balance ?? 0 }))
  const byParent = new Map()
  for (const a of leaf) {
    if (!byParent.has(a.parent_id)) byParent.set(a.parent_id, [])
    byParent.get(a.parent_id).push(a)
  }
  const total = (a) => {
    const kids = byParent.get(a.id)
    if (!kids) return a.balance
    a.balance = kids.reduce((s, k) => s + total(k), 0)
    return a.balance
  }
  leaf.filter((a) => a.parent_id === null).forEach(total)
  return ok({ data: leaf.map((a) => ({ ...a, is_group: byParent.has(a.id) })) })
})
