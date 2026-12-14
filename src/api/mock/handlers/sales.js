import { route } from '../router'
import { db, nextId } from '../seed/db'
import { ok, created, notFound, validate, required, invalid, min } from '../http'
import { paginate, sortBy, matchesSearch } from '../paginate'
import { find, invoiceResource } from '../resources'
import { authorize, currentUser } from './auth'
import { createQuote, createOrder, confirmOrder, invoiceOrder, postReturn, returnable } from '../flows'
import { onHand } from '../operations'
import { isoDate, today } from '../seed/random'
import { round2 } from '../../../domain/money'

const brief = (x) => (x ? { id: x.id, name: x.name } : null)
const todayIso = () => isoDate(today())
const customerBrief = (id) => {
  const c = find(db.customers, id)
  return c ? { id: c.id, name: c.name, type: c.type } : null
}
const itemsOut = (items) =>
  items.map((it) => {
    const p = find(db.products, it.product_id)
    return { ...it, product: p ? { id: p.id, name: p.name, sku: p.sku, unit: p.unit, type: p.type } : null }
  })

// Lines on a sales document: real sellable products, positive quantities and prices.
function checkItems(items, { stock = false } = {}) {
  if (!Array.isArray(items) || !items.length) invalid({ items: ['أضف بندًا واحدًا على الأقل.'] })
  const errors = {}
  const asked = new Map()
  items.forEach((it, i) => {
    const p = find(db.products, it.product_id)
    if (!p) errors[`items.${i}.product_id`] = ['اختر صنفًا.']
    else if (p.type === 'material') errors[`items.${i}.product_id`] = [`«${p.name}» خامة للإنتاج ولا تُباع.`]
    if (!(Number(it.quantity) > 0)) errors[`items.${i}.quantity`] = ['الكمية مطلوبة.']
    else if (stock && p?.type === 'stocked' && asked.set(p.id, (asked.get(p.id) ?? 0) + Number(it.quantity)).get(p.id) > onHand(db, p)) {
      errors[`items.${i}.quantity`] = [`المتاح من «${p.name}» ${onHand(db, p)} ${p.unit} فقط.`]
    }
    if (!(Number(it.unit_price) > 0)) errors[`items.${i}.unit_price`] = ['اكتب سعر الوحدة.']
    const d = Number(it.discount_pct) || 0
    if (d < 0 || d >= 100) errors[`items.${i}.discount_pct`] = ['الخصم بين 0 و99%.']
  })
  if (Object.keys(errors).length) invalid(errors)
}

/* Quotes ----------------------------------------------------------------------- */

const quoteStatus = (q) => (q.status === 'sent' && q.valid_until < todayIso() ? 'expired' : q.status)
function quoteResource(q, { withItems = false } = {}) {
  const order = q.order_id ? find(db.orders, q.order_id) : null
  return {
    id: q.id,
    number: q.number,
    customer: customerBrief(q.customer_id),
    date: q.date,
    valid_until: q.valid_until,
    subtotal: q.subtotal,
    tax: q.tax,
    total: q.total,
    status: quoteStatus(q),
    source: q.source,
    note: q.note || null,
    order: order ? { id: order.id, number: order.number } : null,
    created_by: brief(find(db.users, q.created_by)),
    ...(withItems ? { items: itemsOut(q.items) } : {}),
  }
}

route('GET', '/quotes', ({ query }) => {
  let rows = db.quotes.map((q) => quoteResource(q))
  rows = rows.filter((q) => matchesSearch(query.search, q.number, q.customer?.name) && (!query.status || q.status === query.status) && (!query.source || q.source === query.source))
  return ok(paginate(sortBy(rows, query.sort || '-date'), query, '/api/quotes'))
})

route('GET', '/quotes/:id', ({ params }) => ok({ data: quoteResource(find(db.quotes, params.id) ?? notFound(), { withItems: true }) }))

// POST /api/quotes { customer_id, date, valid_days, items, send? }
route('POST', '/quotes', ({ body }) => {
  authorize('sales', 'create')
  validate(body, { customer_id: [required('العميل'), (v) => (find(db.customers, v) ? null : 'العميل غير موجود.')], date: [required('التاريخ')] })
  checkItems(body.items)
  const q = createQuote(db, {
    customer: find(db.customers, body.customer_id),
    items: body.items,
    date: body.date,
    valid_days: Number(body.valid_days) || 14,
    status: body.send ? 'sent' : 'draft',
    userId: currentUser().id,
  })
  return created({ data: quoteResource(q, { withItems: true }) })
})

route('POST', '/quotes/:id/send', ({ params }) => {
  authorize('sales', 'update')
  const q = find(db.quotes, params.id) ?? notFound()
  if (q.status !== 'draft') invalid({ status: ['العرض اتبعت قبل كده.'] })
  q.status = 'sent'
  return ok({ data: quoteResource(q) })
})

route('POST', '/quotes/:id/accept', ({ params }) => {
  authorize('sales', 'update')
  const q = find(db.quotes, params.id) ?? notFound()
  const status = quoteStatus(q)
  if (status === 'expired') invalid({ status: [`انتهت صلاحية العرض في ${q.valid_until}. انسخه في عرض جديد بأسعار اليوم.`] })
  if (status !== 'sent' && status !== 'draft') invalid({ status: ['لا يمكن قبول عرض مقبول أو مرفوض.'] })
  const order = createOrder(db, { customer: find(db.customers, q.customer_id), items: q.items, quote: q, userId: currentUser().id })
  return created({ data: { quote: quoteResource(q), order: orderResource(order) } })
})

route('POST', '/quotes/:id/reject', ({ params, body }) => {
  authorize('sales', 'update')
  const q = find(db.quotes, params.id) ?? notFound()
  if (!['draft', 'sent'].includes(q.status)) invalid({ status: ['لا يمكن رفض هذا العرض.'] })
  Object.assign(q, { status: 'rejected', note: body?.reason?.trim() || q.note })
  return ok({ data: quoteResource(q) })
})

/* Orders ----------------------------------------------------------------------- */

function orderResource(o, { withItems = false } = {}) {
  const inv = o.invoice_id ? find(db.invoices, o.invoice_id) : null
  const quote = o.quote_id ? find(db.quotes, o.quote_id) : null
  const web = o.web_order_id ? find(db.webOrders, o.web_order_id) : null
  const wos = db.workOrders.filter((w) => w.order_id === o.id)
  const projects = db.projects.filter((p) => p.order_id === o.id)
  return {
    id: o.id,
    number: o.number,
    customer: customerBrief(o.customer_id),
    date: o.date,
    delivery_date: o.delivery_date,
    subtotal: o.subtotal,
    tax: o.tax,
    total: o.total,
    status: o.status,
    channel: o.channel,
    quote: quote ? { id: quote.id, number: quote.number } : null,
    web_order: web ? { id: web.id, number: web.number } : null,
    invoice: inv ? { id: inv.id, number: inv.number } : null,
    work_orders: { total: wos.length, done: wos.filter((w) => ['ready', 'delivered'].includes(w.stage)).length },
    projects: projects.length,
    ...(withItems ? { items: itemsOut(o.items) } : {}),
  }
}

route('GET', '/orders', ({ query }) => {
  let rows = db.orders.map((o) => orderResource(o))
  rows = rows.filter((o) => matchesSearch(query.search, o.number, o.customer?.name) && (!query.status || o.status === query.status) && (!query.channel || o.channel === query.channel))
  return ok(paginate(sortBy(rows, query.sort || '-date'), query, '/api/orders'))
})

route('GET', '/orders/:id', ({ params }) => ok({ data: orderResource(find(db.orders, params.id) ?? notFound(), { withItems: true }) }))

route('POST', '/orders/:id/confirm', ({ params }) => {
  authorize('sales', 'update')
  const o = find(db.orders, params.id) ?? notFound()
  if (o.status !== 'open') invalid({ status: ['الأمر مؤكد بالفعل.'] })
  confirmOrder(db, o, { userId: currentUser().id })
  return ok({ data: orderResource(o) })
})

route('POST', '/orders/:id/invoice', ({ params }) => {
  authorize('sales', 'create')
  const o = find(db.orders, params.id) ?? notFound()
  if (o.status !== 'confirmed') invalid({ status: [o.status === 'invoiced' ? 'الأمر اتفوتر قبل كده.' : 'أكّد الأمر الأول.'] })
  checkItems(o.items, { stock: true })
  const inv = invoiceOrder(db, o, { userId: currentUser().id })
  return created({ data: invoiceResource(inv, { withItems: true }) })
})

route('POST', '/orders/:id/cancel', ({ params }) => {
  authorize('sales', 'update')
  const o = find(db.orders, params.id) ?? notFound()
  if (o.status !== 'open') invalid({ status: ['لا يمكن إلغاء أمر بدأ تنفيذه. أوقف أوامر الشغل أولًا.'] })
  o.status = 'cancelled'
  return ok({ data: orderResource(o) })
})

/* Returns ----------------------------------------------------------------------- */

function returnResource(x) {
  const inv = find(db.invoices, x.invoice_id)
  return {
    id: x.id,
    number: x.number,
    invoice: inv ? { id: inv.id, number: inv.number } : null,
    customer: customerBrief(x.customer_id),
    date: x.date,
    items: itemsOut(x.items),
    subtotal: x.subtotal,
    tax: x.tax,
    total: x.total,
    reason: x.reason,
    created_by: brief(find(db.users, x.created_by)),
  }
}

route('GET', '/returns', ({ query }) => {
  const rows = db.returns.map(returnResource).filter((x) => matchesSearch(query.search, x.number, x.invoice?.number, x.customer?.name))
  return ok(paginate(sortBy(rows, '-date'), query, '/api/returns'))
})

route('GET', '/invoices/:id/returnable', ({ params }) => {
  const inv = find(db.invoices, params.id) ?? notFound()
  return ok({ data: { invoice: invoiceResource(inv), items: itemsOut(returnable(db, inv)) } })
})

// POST /api/returns { invoice_id, items: [{ product_id, quantity }], reason }
route('POST', '/returns', ({ body }) => {
  authorize('sales', 'create')
  validate(body, { invoice_id: [required('الفاتورة')], reason: [required('سبب المرتجع')] })
  const inv = find(db.invoices, body.invoice_id) ?? invalid({ invoice_id: ['الفاتورة غير موجودة.'] })
  if (inv.is_draft) invalid({ invoice_id: ['الفاتورة مسودة، احذف البند منها بدل المرتجع.'] })
  const left = new Map(returnable(db, inv).map((it) => [it.product_id, it]))
  const items = (body.items ?? []).filter((it) => Number(it.quantity) > 0)
  if (!items.length) invalid({ items: ['اكتب كمية مرتجعة لبند واحد على الأقل.'] })
  const errors = {}
  body.items.forEach((it, i) => {
    const line = left.get(Number(it.product_id))
    if (Number(it.quantity) > 0 && (!line || Number(it.quantity) > line.left)) errors[`items.${i}.quantity`] = [`المتاح للإرجاع ${line?.left ?? 0} فقط.`]
  })
  if (Object.keys(errors).length) invalid(errors)
  const ret = postReturn(db, inv, { items, reason: body.reason.trim(), userId: currentUser().id, date: body.date || todayIso() })
  return created({ data: returnResource(ret) })
})

/* Customers ----------------------------------------------------------------------- */

function customerResource(c) {
  const invoices = db.invoices.filter((i) => i.customer_id === c.id && !i.is_draft)
  const balance = round2(invoices.reduce((s, i) => s + i.total - i.paid - (i.credited ?? 0), 0))
  const yearAgo = isoDate(new Date(today().getTime() - 365 * 86_400_000))
  const last = invoices.reduce((m, i) => (i.issue_date > m ? i.issue_date : m), '')
  const overdue = round2(invoices.filter((i) => i.due_date < todayIso()).reduce((s, i) => s + Math.max(0, i.total - i.paid - (i.credited ?? 0)), 0))
  return {
    id: c.id,
    code: c.code,
    name: c.name,
    type: c.type,
    phone: c.phone,
    email: c.email ?? null,
    city: c.city,
    payment_terms: c.payment_terms,
    credit_limit: c.credit_limit,
    balance,
    overdue,
    sales_12m: round2(invoices.filter((i) => i.issue_date >= yearAgo).reduce((s, i) => s + i.subtotal, 0)),
    invoices_count: invoices.length,
    last_invoice_date: last || null,
    open_orders: db.orders.filter((o) => o.customer_id === c.id && ['open', 'confirmed'].includes(o.status)).length,
    created_at: c.created_at,
  }
}

// Not paginated: the forms list every customer. ~100 rows.
route('GET', '/customers', () => ok({ data: db.customers.map(customerResource) }))

// A statement: invoices, payments and returns with a running balance.
route('GET', '/customers/:id', ({ params }) => {
  const c = find(db.customers, params.id) ?? notFound()
  const rows = []
  for (const inv of db.invoices.filter((i) => i.customer_id === c.id && !i.is_draft)) {
    rows.push({ date: inv.issue_date, kind: 'invoice', reference: inv.number, description: inv.items.map((it) => it.description).join('، '), debit: inv.total, credit: 0 })
    for (const p of db.payments.filter((x) => x.invoice_id === inv.id)) rows.push({ date: p.date, kind: 'payment', reference: inv.number, description: `تحصيل في ${db.accounts.find((a) => a.code === p.account)?.name ?? p.account}`, debit: 0, credit: p.amount })
  }
  for (const x of db.returns.filter((r) => r.customer_id === c.id)) rows.push({ date: x.date, kind: 'return', reference: x.number, description: x.reason, debit: 0, credit: x.total })
  rows.sort((a, b) => (a.date === b.date ? (a.kind === 'invoice' ? -1 : 1) : a.date < b.date ? -1 : 1))
  let running = 0
  const statement = rows.map((r) => {
    running = round2(running + r.debit - r.credit)
    return { ...r, balance: running }
  })
  return ok({ data: { ...customerResource(c), statement: statement.reverse() } })
})

const customerRules = (current) => ({
  name: [required('اسم العميل'), (v) => (db.customers.some((c) => c.name.trim() === String(v).trim() && c.id !== current?.id) ? 'عميل بنفس الاسم موجود.' : null)],
  type: [required('نوع العميل'), (v) => (['company', 'individual'].includes(v) ? null : 'اختر شركة أو فرد.')],
  phone: [required('رقم الموبايل'), (v) => (/^01[0125]\d{8}$/.test(String(v).replace(/\s/g, '')) ? null : 'رقم موبايل مصري من 11 رقم يبدأ بـ 01.')],
  payment_terms: [min(0, 'مدة السداد')],
  credit_limit: [min(0, 'حد الائتمان')],
})
const customerFields = (body) => ({
  name: body.name.trim(),
  type: body.type,
  phone: String(body.phone).replace(/\s/g, ''),
  email: body.email?.trim() || null,
  city: body.city?.trim() || 'القاهرة',
  payment_terms: body.type === 'company' ? Number(body.payment_terms || 30) : 0,
  credit_limit: body.type === 'company' ? Number(body.credit_limit || 0) : 0,
})

route('POST', '/customers', ({ body }) => {
  authorize('customers', 'create')
  validate(body, customerRules(null))
  const c = { id: nextId(db.customers), code: `CUS-${1001 + db.customers.length}`, ...customerFields(body), created_at: todayIso() }
  db.customers.push(c)
  return created({ data: customerResource(c) })
})

route('PUT', '/customers/:id', ({ params, body }) => {
  authorize('customers', 'update')
  const c = find(db.customers, params.id) ?? notFound()
  validate(body, customerRules(c))
  Object.assign(c, customerFields(body))
  return ok({ data: customerResource(c) })
})

export { quoteResource, orderResource, customerResource, itemsOut, checkItems }
