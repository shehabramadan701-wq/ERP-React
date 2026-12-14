import { route } from '../router'
import { db, nextId } from '../seed/db'
import { ok, created, notFound, validate, required, invalid } from '../http'
import { paginate, sortBy, matchesSearch } from '../paginate'
import { invoiceResource, journalResource, find } from '../resources'
import { isoDate, today } from '../seed/random'
import { post, docNumber } from '../seed/post'
import { CASH_ACCOUNTS } from '../seed/chart'
import { onHand, postInvoice, recordPayment } from '../operations'
import { documentTotals } from '../../../domain/documents'
import { balances, signedBalance } from '../../../domain/ledger'
import { round2, toPiasters } from '../../../domain/money'
import { currentUser, authorize } from './auth'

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
  for (const b of buckets) b.amount = round2(b.amount)
  const monthStart = isoDate(new Date(today().getFullYear(), today().getMonth(), 1))
  const issuedThisMonth = db.invoices.filter((i) => !i.is_draft && i.issue_date >= monthStart)
  return ok({
    data: {
      receivables: round2(open.reduce((s, i) => s + i.balance, 0)),
      open_count: open.length,
      overdue: round2(buckets.slice(1).reduce((s, b) => s + b.amount, 0)),
      aging: buckets,
      issued_this_month: round2(issuedThisMonth.reduce((s, i) => s + i.total, 0)),
      issued_this_month_count: issuedThisMonth.length,
    },
  })
})

route('GET', '/invoices/:id', ({ params }) => {
  const inv = find(db.invoices, params.id) ?? notFound()
  return ok({ data: invoiceResource(inv, { withItems: true }) })
})

// POST /api/invoices { customer_id, issue_date, due_date, items: [{ product_id, quantity, unit_price, discount_pct? }], draft? }
route('POST', '/invoices', ({ body }) => {
  authorize('sales', 'create')
  validate(body, {
    customer_id: [required('العميل'), (v) => (find(db.customers, v) ? null : 'العميل غير موجود.')],
    issue_date: [required('تاريخ الإصدار')],
    due_date: [required('تاريخ الاستحقاق'), (v, b) => (v < b.issue_date ? 'تاريخ الاستحقاق قبل تاريخ الإصدار.' : null)],
    items: [(v) => (!Array.isArray(v) || !v.length ? 'أضف بندًا واحدًا على الأقل.' : null)],
  })
  const itemErrors = {}
  // A stocked item can sit on several lines; together they can't pass what is on hand.
  const asked = new Map()
  const items = body.items.map((it, idx) => {
    const p = find(db.products, it.product_id)
    const quantity = Number(it.quantity)
    const unit_price = Number(it.unit_price)
    const discount_pct = Number(it.discount_pct) || 0
    if (!p) itemErrors[`items.${idx}.product_id`] = ['اختر صنفًا.']
    else if (p.type === 'material') itemErrors[`items.${idx}.product_id`] = [`«${p.name}» خامة للإنتاج ولا تُباع على فاتورة.`]
    if (!(quantity > 0)) itemErrors[`items.${idx}.quantity`] = ['الكمية مطلوبة.']
    else if (p?.type === 'stocked' && asked.set(p.id, (asked.get(p.id) ?? 0) + quantity).get(p.id) > onHand(db, p)) {
      itemErrors[`items.${idx}.quantity`] = [`المتاح من «${p.name}» ${onHand(db, p)} ${p.unit} فقط.`]
    }
    if (!(unit_price > 0)) itemErrors[`items.${idx}.unit_price`] = ['اكتب سعر الوحدة.']
    if (discount_pct < 0 || discount_pct >= 100) itemErrors[`items.${idx}.discount_pct`] = ['الخصم بين 0 و99%.']
    return { product_id: p?.id, description: it.description?.trim() || p?.name, quantity, unit_price, discount_pct, line: p?.line }
  })
  if (Object.keys(itemErrors).length) invalid(itemErrors)

  const customer = find(db.customers, body.customer_id)
  const { subtotal, tax, total } = documentTotals(items)
  const user = currentUser()
  const inv = {
    id: nextId(db.invoices),
    number: docNumber(db, 'INV', body.issue_date),
    customer_id: customer.id,
    issue_date: body.issue_date,
    due_date: body.due_date,
    items,
    subtotal,
    tax,
    total,
    paid: 0,
    is_draft: Boolean(body.draft),
    channel: 'direct',
    created_at: new Date().toISOString(),
  }
  db.invoices.unshift(inv)
  if (!inv.is_draft) postInvoice(db, inv, customer, user.id)
  return created({ data: invoiceResource(inv, { withItems: true }) })
})

// POST /api/invoices/:id/payments { amount, account? }  account: 1101 خزينة | 1102 الأهلي | 1103 مصر | 1104 Paymob
route('POST', '/invoices/:id/payments', ({ params, body }) => {
  authorize('accounting', 'create')
  const inv = find(db.invoices, params.id) ?? notFound()
  if (inv.is_draft) invalid({ amount: ['اعتمد الفاتورة أولًا قبل تسجيل دفعة.'] })
  const balance = round2(inv.total - inv.paid)
  const account = String(body.account || '1102')
  validate({ ...body, account }, {
    amount: [
      required('المبلغ'),
      (v) => (!(Number(v) > 0) ? 'اكتب مبلغًا أكبر من صفر.' : null),
      (v) => (toPiasters(v) > toPiasters(balance) ? `المتبقي على الفاتورة ${balance.toLocaleString('en-US')} ج.م فقط.` : null),
    ],
    account: [(v) => (CASH_ACCOUNTS.includes(v) ? null : 'اختر الخزينة أو البنك الذي استلم المبلغ.')],
  })
  recordPayment(db, inv, { amount: round2(Number(body.amount)), account, userId: currentUser().id })
  return ok({ data: invoiceResource(inv) })
})

route('GET', '/journal-entries', ({ query }) => {
  const acc = new Map(db.accounts.map((a) => [a.code, a]))
  const rows = db.journal
    .toReversed()
    .map((j) => journalResource(j, acc))
    .filter((j) => matchesSearch(query.search, j.number, j.description) && (!query.status || j.status === query.status))
  return ok(paginate(sortBy(rows, '-date'), query, '/api/journal-entries'))
})

// POST /api/journal-entries { date, description, lines: [{ account_id, debit, credit }], post? }
route('POST', '/journal-entries', ({ body }) => {
  authorize('accounting', 'create')
  if (body.post) authorize('accounting', 'approve')
  validate(body, {
    date: [required('التاريخ')],
    description: [required('البيان')],
    lines: [(v) => (!Array.isArray(v) || v.length < 2 ? 'القيد يحتاج سطرين على الأقل.' : null)],
  })
  const groups = new Set(db.accounts.map((a) => a.parent_code))
  const lines = body.lines
    .filter((l) => l.account_id)
    .map((l) => ({ account: find(db.accounts, l.account_id)?.code, debit: round2(Number(l.debit) || 0), credit: round2(Number(l.credit) || 0) }))
  if (lines.length < 2) invalid({ lines: ['اختر حسابًا لكل سطر.'] })
  if (lines.some((l) => !l.account || groups.has(l.account))) invalid({ lines: ['اختر حسابات فرعية، لا مجموعات.'] })
  if (lines.some((l) => l.debit && l.credit)) invalid({ lines: ['السطر الواحد إما مدين أو دائن.'] })
  const debit = lines.reduce((s, l) => s + toPiasters(l.debit), 0)
  const credit = lines.reduce((s, l) => s + toPiasters(l.credit), 0)
  if (debit === 0) invalid({ lines: ['اكتب مبالغ القيد.'] })
  if (debit !== credit) invalid({ lines: [`القيد غير متوازن: الفرق ${(Math.abs(debit - credit) / 100).toLocaleString('en-US')} ج.م.`] })
  if (lines.some((l) => !l.debit && !l.credit)) invalid({ lines: ['احذف السطور الفارغة.'] })
  const j = post(db, {
    date: body.date,
    description: body.description.trim(),
    source: { type: 'manual' },
    status: body.post ? 'posted' : 'draft',
    created_by: currentUser().id,
    lines,
  })
  return created({ data: journalResource(j) })
})

// Flat list; the UI builds the tree from parent_id. Leaf balances come from the
// posted journal lines, shown on the account's normal side; groups add up their children.
route('GET', '/accounts', () => {
  const net = balances(db.journal)
  const idByCode = new Map(db.accounts.map((a) => [a.code, a.id]))
  const rows = db.accounts.map((a) => ({
    id: a.id,
    code: a.code,
    name: a.name,
    type: a.type,
    parent_code: a.parent_code,
    parent_id: a.parent_code ? idByCode.get(a.parent_code) : null,
    balance: signedBalance(a.type, net.get(a.code) ?? 0),
    is_group: db.accounts.some((c) => c.parent_code === a.code),
  }))
  const byCode = new Map(rows.map((a) => [a.code, a]))
  const total = (a) => {
    if (!a.is_group) return a.balance
    a.balance = round2(rows.filter((c) => c.parent_code === a.code).reduce((s, c) => s + total(c), 0))
    return a.balance
  }
  rows.filter((a) => !a.parent_code).forEach(total)
  return ok({ data: rows.map((a) => byCode.get(a.code)) })
})
