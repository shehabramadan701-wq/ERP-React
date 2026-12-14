import { route } from '../router'
import { db, nextId } from '../seed/db'
import { ok, created, notFound, validate, required, invalid, min } from '../http'
import { paginate, sortBy, matchesSearch } from '../paginate'
import { find, productResource } from '../resources'
import { authorize, currentUser } from './auth'
import { createOrder, confirmOrder, deliverWebOrder, payVendor, advanceWorkOrder } from '../flows'
import { recordPayment } from '../operations'
import { round2 } from '../../../domain/money'
import { isoDate, today } from '../seed/random'
import { CASH_ACCOUNTS } from '../seed/chart'
import { itemsOut, checkItems } from './sales'

const todayIso = () => isoDate(today())

/* Website orders ------------------------------------------------------------------ */

function webResource(w, { withItems = false } = {}) {
  const c = find(db.customers, w.customer_id)
  const order = w.order_id ? find(db.orders, w.order_id) : null
  const inv = w.invoice_id ? find(db.invoices, w.invoice_id) : null
  const wos = order ? db.workOrders.filter((x) => x.order_id === order.id) : []
  return {
    id: w.id,
    number: w.number,
    customer: c ? { id: c.id, name: c.name, type: c.type, phone: c.phone } : null,
    date: w.date,
    created_at: w.created_at,
    city: w.city,
    subtotal: w.subtotal,
    tax: w.tax,
    total: w.total,
    items_count: w.items.length,
    payment: w.payment,
    paid: Boolean(w.paid),
    coupon: w.coupon,
    status: w.status,
    order: order ? { id: order.id, number: order.number } : null,
    invoice: inv ? { id: inv.id, number: inv.number } : null,
    work_orders: { total: wos.length, ready: wos.filter((x) => ['ready', 'delivered'].includes(x.stage)).length },
    ...(withItems ? { items: itemsOut(w.items) } : {}),
  }
}

route('GET', '/web-orders', ({ query }) => {
  const all = db.webOrders.map((w) => webResource(w))
  const counts = all.reduce((m, w) => ({ ...m, [w.status]: (m[w.status] ?? 0) + 1 }), {})
  const rows = all.filter((w) => matchesSearch(query.search, w.number, w.customer?.name, w.customer?.phone) && (!query.status || w.status === query.status))
  return ok({ ...paginate(sortBy(rows, query.sort || '-created_at'), query, '/api/web-orders'), counts })
})

route('GET', '/web-orders/:id', ({ params }) => ok({ data: webResource(find(db.webOrders, params.id) ?? notFound(), { withItems: true }) }))

// new → confirmed: a sales order, work orders for the printing.
route('POST', '/web-orders/:id/confirm', ({ params }) => {
  authorize('store', 'update')
  const w = find(db.webOrders, params.id) ?? notFound()
  if (w.status !== 'new') invalid({ status: ['الطلب اتأكد قبل كده.'] })
  const user = currentUser()
  const order = createOrder(db, { customer: find(db.customers, w.customer_id), items: w.items, date: todayIso(), channel: 'web', web: w, userId: user.id })
  confirmOrder(db, order, { userId: user.id })
  Object.assign(w, { order_id: order.id, status: 'confirmed' })
  return ok({ data: webResource(w) })
})

// confirmed / in_production → shipped, once every work order is ready.
route('POST', '/web-orders/:id/ship', ({ params }) => {
  authorize('store', 'update')
  const w = find(db.webOrders, params.id) ?? notFound()
  if (!['confirmed', 'in_production'].includes(w.status)) invalid({ status: ['الطلب مش في مرحلة الشحن.'] })
  const wos = db.workOrders.filter((x) => x.order_id === w.order_id)
  const waiting = wos.filter((x) => !['ready', 'delivered'].includes(x.stage))
  if (waiting.length) invalid({ status: [`في ${waiting.length} أمر شغل لسه في الإنتاج (${waiting.map((x) => x.number).join('، ')}).`] })
  for (const wo of wos) if (wo.stage === 'ready') advanceWorkOrder(db, wo, { userId: currentUser().id })
  w.status = 'shipped'
  return ok({ data: webResource(w) })
})

// shipped → delivered: the invoice, and the money (Paymob already has it, or the courier collected cash).
route('POST', '/web-orders/:id/deliver', ({ params }) => {
  authorize('store', 'update')
  const w = find(db.webOrders, params.id) ?? notFound()
  if (w.status !== 'shipped') invalid({ status: ['اشحن الطلب الأول.'] })
  checkItems(w.items.map((it) => ({ ...it, unit_price: it.unit_price || 1 })), { stock: true })
  const user = currentUser()
  const inv = deliverWebOrder(db, w, { userId: user.id })
  if (w.payment === 'cod') {
    recordPayment(db, inv, { amount: inv.total, account: '1101', userId: user.id })
    w.paid = true
  }
  return ok({ data: webResource(w) })
})

route('POST', '/web-orders/:id/cancel', ({ params, body }) => {
  authorize('store', 'update')
  const w = find(db.webOrders, params.id) ?? notFound()
  if (!['new', 'confirmed'].includes(w.status)) invalid({ status: ['لا يمكن إلغاء طلب في الإنتاج أو اتشحن.'] })
  if (w.order_id) {
    const started = db.workOrders.filter((x) => x.order_id === w.order_id && x.stage !== 'design')
    if (started.length) invalid({ status: ['التصميم خلص وبدأ التنفيذ. كلم الإنتاج قبل الإلغاء.'] })
    db.workOrders = db.workOrders.filter((x) => x.order_id !== w.order_id)
    db.projects = db.projects.filter((x) => x.order_id !== w.order_id)
    find(db.orders, w.order_id).status = 'cancelled'
  }
  Object.assign(w, { status: 'cancelled', cancel_reason: body?.reason?.trim() || null })
  return ok({ data: webResource(w) })
})

/* Vendors (marketplace sellers) ------------------------------------------------------- */

function vendorResource(v) {
  const products = db.products.filter((p) => p.vendor_id === v.id)
  return {
    ...v,
    due: round2(v.earned - v.paid),
    products_count: products.length,
    products: products.map((p) => ({ id: p.id, name: p.name, sku: p.sku, sale_price: p.sale_price, on_website: p.on_website })),
    payouts: db.vendorPayouts.filter((x) => x.vendor_id === v.id).slice(0, 6),
  }
}

route('GET', '/vendors', ({ query }) => {
  const rows = db.vendors.map(vendorResource).filter((v) => matchesSearch(query.search, v.name, v.owner, v.category) && (!query.status || v.status === query.status))
  return ok({ data: rows })
})

route('POST', '/vendors/:id/approve', ({ params }) => {
  authorize('store', 'update')
  const v = find(db.vendors, params.id) ?? notFound()
  if (v.status === 'active') invalid({ status: ['البائع مفعّل بالفعل.'] })
  Object.assign(v, { status: 'active', note: '' })
  return ok({ data: vendorResource(v) })
})

route('POST', '/vendors/:id/reject', ({ params, body }) => {
  authorize('store', 'update')
  const v = find(db.vendors, params.id) ?? notFound()
  validate(body ?? {}, { reason: [required('سبب الرفض')] })
  Object.assign(v, { status: 'rejected', note: body.reason.trim() })
  for (const p of db.products.filter((x) => x.vendor_id === v.id)) p.on_website = false
  return ok({ data: vendorResource(v) })
})

// Paying a seller what the website collected for them, less Mercado's commission.
route('POST', '/vendors/:id/payouts', ({ params, body }) => {
  authorize('accounting', 'create')
  const v = find(db.vendors, params.id) ?? notFound()
  const due = round2(v.earned - v.paid)
  validate(body, {
    amount: [required('المبلغ'), min(0.01, 'المبلغ'), (x) => (Number(x) > due + 0.001 ? `المستحق للبائع ${due} ج.م فقط.` : null)],
    account: [required('الحساب'), (x) => (CASH_ACCOUNTS.includes(x) ? null : 'اختر خزينة أو بنك.')],
  })
  payVendor(db, v, { amount: round2(Number(body.amount)), account: body.account, userId: currentUser().id })
  return created({ data: vendorResource(v) })
})

/* Coupons ------------------------------------------------------------------------- */

const couponState = (c) => (!c.active ? 'paused' : c.ends_on < todayIso() ? 'expired' : c.limit && c.used >= c.limit ? 'used_up' : c.starts_on > todayIso() ? 'scheduled' : 'running')
const couponResource = (c) => {
  const scope = c.scope === 'product' ? find(db.products, c.scope_id)?.name : c.scope === 'category' ? find(db.categories, c.scope_id)?.name : null
  return { ...c, state: couponState(c), scope_label: scope ?? 'كل المتجر' }
}

route('GET', '/coupons', () => ok({ data: db.coupons.map(couponResource) }))

route('POST', '/coupons', ({ body }) => {
  authorize('store', 'create')
  validate(body, {
    code: [required('الكود'), (v) => (/^[A-Z0-9]{4,16}$/.test(String(v).trim().toUpperCase()) ? null : 'من 4 لـ 16 حرف إنجليزي أو رقم.'), (v) => (db.coupons.some((c) => c.code === String(v).trim().toUpperCase()) ? 'الكود مستخدم.' : null)],
    kind: [required('نوع الخصم')],
    value: [required('قيمة الخصم'), min(1, 'قيمة الخصم'), (v, b) => (b.kind === 'percent' && Number(v) > 90 ? 'أقصى خصم 90%.' : null)],
    starts_on: [required('تاريخ البداية')],
    ends_on: [required('تاريخ النهاية'), (v, b) => (v < b.starts_on ? 'النهاية قبل البداية.' : null)],
  })
  const c = {
    id: nextId(db.coupons),
    code: body.code.trim().toUpperCase(),
    kind: body.kind,
    value: Number(body.value),
    scope: body.scope || 'all',
    scope_id: body.scope === 'all' || !body.scope ? null : Number(body.scope_id),
    starts_on: body.starts_on,
    ends_on: body.ends_on,
    limit: body.limit ? Number(body.limit) : null,
    used: 0,
    active: true,
  }
  db.coupons.unshift(c)
  return created({ data: couponResource(c) })
})

route('PATCH', '/coupons/:id', ({ params, body }) => {
  authorize('store', 'update')
  const c = find(db.coupons, params.id) ?? notFound()
  c.active = Boolean(body.active)
  return ok({ data: couponResource(c) })
})

/* What the website shows ------------------------------------------------------------- */

route('GET', '/store/products', ({ query }) => {
  const rows = db.products
    .filter((p) => p.type !== 'material' && p.status !== 'archived')
    .map((p) => {
      const res = productResource(p)
      const v = p.vendor_id ? find(db.vendors, p.vendor_id) : null
      const sold = db.webOrders.filter((w) => w.status !== 'cancelled').reduce((s, w) => s + w.items.filter((it) => it.product_id === p.id).reduce((a, it) => a + it.quantity, 0), 0)
      return { ...res, vendor: v ? { id: v.id, name: v.name, status: v.status } : null, web_sold: sold }
    })
    .filter((p) => matchesSearch(query.search, p.name, p.sku) && (query.website == null || query.website === '' || String(p.on_website) === query.website))
  return ok({ data: rows })
})

route('PATCH', '/products/:id/website', ({ params, body }) => {
  authorize('store', 'update')
  const p = find(db.products, params.id) ?? notFound()
  if (p.type === 'material') invalid({ on_website: ['الخامات لا تُعرض على الموقع.'] })
  const v = p.vendor_id ? find(db.vendors, p.vendor_id) : null
  if (body.on_website && v && v.status !== 'active') invalid({ on_website: [`البائع «${v.name}» غير مفعّل.`] })
  p.on_website = Boolean(body.on_website)
  return ok({ data: productResource(p) })
})

export { webResource }
