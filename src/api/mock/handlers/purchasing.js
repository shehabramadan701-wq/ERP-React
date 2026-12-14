import { route } from '../router'
import { db } from '../seed/db'
import { ok, created, notFound, validate, required, invalid, min } from '../http'
import { paginate, sortBy, matchesSearch } from '../paginate'
import { find } from '../resources'
import { authorize, currentUser } from './auth'
import { createPurchaseOrder, receivePurchase, billPurchase, payBill } from '../flows'
import { isTracked } from '../operations'
import { CASH_ACCOUNTS } from '../seed/chart'
import { round2 } from '../../../domain/money'
import { isoDate, today } from '../seed/random'

const todayIso = () => isoDate(today())
const supplierBrief = (id) => {
  const s = find(db.suppliers, id)
  return s ? { id: s.id, name: s.name } : null
}

/* Suppliers ------------------------------------------------------------------------ */

function supplierResource(s) {
  const bills = db.bills.filter((b) => b.supplier_id === s.id)
  const yearAgo = isoDate(new Date(today().getTime() - 365 * 86_400_000))
  return {
    ...s,
    balance: round2(bills.reduce((t, b) => t + b.total - b.paid, 0)),
    overdue: round2(bills.filter((b) => b.due_date < todayIso()).reduce((t, b) => t + b.total - b.paid, 0)),
    purchases_12m: round2(bills.filter((b) => b.date >= yearAgo).reduce((t, b) => t + b.subtotal, 0)),
    open_orders: db.purchaseOrders.filter((po) => po.supplier_id === s.id && !['billed', 'rejected', 'draft'].includes(po.status)).length,
  }
}

route('GET', '/suppliers', () => ok({ data: db.suppliers.map(supplierResource) }))

/* Purchase orders ------------------------------------------------------------------- */

function poResource(po, { withItems = false } = {}) {
  const bill = po.bill_id ? find(db.bills, po.bill_id) : null
  const received = po.items.reduce((s, it) => s + it.received, 0)
  const ordered = po.items.reduce((s, it) => s + it.quantity, 0)
  return {
    id: po.id,
    number: po.number,
    supplier: supplierBrief(po.supplier_id),
    date: po.date,
    expected_date: po.expected_date,
    late: ['approved', 'partial'].includes(po.status) && po.expected_date < todayIso(),
    subtotal: po.subtotal,
    tax: po.tax,
    total: po.total,
    status: po.status,
    received_pct: ordered ? Math.round((received / ordered) * 100) : 0,
    bill: bill ? { id: bill.id, number: bill.number } : null,
    created_by: find(db.users, po.created_by)?.name ?? null,
    approved_by: po.approved_by ? find(db.users, po.approved_by)?.name ?? null : null,
    reject_reason: po.reject_reason ?? null,
    ...(withItems ? { items: po.items.map((it) => ({ ...it, unit: find(db.products, it.product_id)?.unit, left: it.quantity - it.received })) } : {}),
  }
}

route('GET', '/purchase-orders', ({ query }) => {
  const all = db.purchaseOrders.map((po) => poResource(po))
  const counts = all.reduce((m, po) => ({ ...m, [po.status]: (m[po.status] ?? 0) + 1 }), {})
  const rows = all.filter((po) => matchesSearch(query.search, po.number, po.supplier?.name) && (!query.status || po.status === query.status))
  return ok({ ...paginate(sortBy(rows, query.sort || '-date'), query, '/api/purchase-orders'), counts })
})

route('GET', '/purchase-orders/:id', ({ params }) => ok({ data: poResource(find(db.purchaseOrders, params.id) ?? notFound(), { withItems: true }) }))

// POST /api/purchase-orders { supplier_id, expected_days, items: [{ product_id, quantity, unit_price }], submit }
route('POST', '/purchase-orders', ({ body }) => {
  authorize('purchasing', 'create')
  validate(body, { supplier_id: [required('المورد'), (v) => (find(db.suppliers, v) ? null : 'المورد غير موجود.')] })
  if (!Array.isArray(body.items) || !body.items.length) invalid({ items: ['أضف صنفًا واحدًا على الأقل.'] })
  const errors = {}
  const seen = new Set()
  body.items.forEach((it, i) => {
    const p = find(db.products, it.product_id)
    if (!p) errors[`items.${i}.product_id`] = ['اختر صنفًا.']
    else if (!isTracked(p)) errors[`items.${i}.product_id`] = [`«${p.name}» مش صنف مخزني.`]
    else if (seen.has(p.id)) errors[`items.${i}.product_id`] = ['الصنف مكرر. اجمع الكمية في سطر واحد.']
    else seen.add(p.id)
    if (!(Number(it.quantity) > 0)) errors[`items.${i}.quantity`] = ['الكمية مطلوبة.']
    if (!(Number(it.unit_price) > 0)) errors[`items.${i}.unit_price`] = ['اكتب سعر الشراء.']
  })
  if (Object.keys(errors).length) invalid(errors)
  const po = createPurchaseOrder(db, {
    supplier: find(db.suppliers, body.supplier_id),
    items: body.items,
    expected_days: Number(body.expected_days) || 5,
    status: body.submit ? 'pending' : 'draft',
    userId: currentUser().id,
  })
  return created({ data: poResource(po, { withItems: true }) })
})

const step = (from, to, action, extra) => ({ params, body }) => {
  const user = authorize('purchasing', action)
  const po = find(db.purchaseOrders, params.id) ?? notFound()
  if (!from.includes(po.status)) invalid({ status: [`أمر الشراء حالته «${po.status}».`] })
  Object.assign(po, { status: to }, extra?.(user, body) ?? {})
  return ok({ data: poResource(po, { withItems: true }) })
}

route('POST', '/purchase-orders/:id/submit', step(['draft'], 'pending', 'create'))
route('POST', '/purchase-orders/:id/approve', step(['pending'], 'approved', 'approve', (user) => ({ approved_by: user.id, approved_at: new Date().toISOString() })))
route('POST', '/purchase-orders/:id/reject', ({ params, body }) => {
  validate(body ?? {}, { reason: [required('سبب الرفض')] })
  return step(['pending'], 'rejected', 'approve', (user, b) => ({ reject_reason: b.reason.trim(), approved_by: user.id }))({ params, body })
})

// The storekeeper counts what arrived; part of the order may come later.
route('POST', '/purchase-orders/:id/receive', ({ params, body }) => {
  authorize('purchasing', 'update')
  const po = find(db.purchaseOrders, params.id) ?? notFound()
  if (!['approved', 'partial'].includes(po.status)) invalid({ status: ['أمر الشراء لازم يتعتمد قبل الاستلام.'] })
  const lines = (body.lines ?? []).filter((l) => Number(l.quantity) > 0)
  if (!lines.length) invalid({ lines: ['اكتب الكمية المستلمة لصنف واحد على الأقل.'] })
  const errors = {}
  body.lines.forEach((l, i) => {
    const it = po.items.find((x) => x.product_id === Number(l.product_id))
    if (Number(l.quantity) > 0 && (!it || Number(l.quantity) > it.quantity - it.received)) errors[`lines.${i}.quantity`] = [`المتبقي ${it ? it.quantity - it.received : 0} فقط.`]
  })
  if (Object.keys(errors).length) invalid(errors)
  receivePurchase(db, po, { lines, userId: currentUser().id })
  return ok({ data: poResource(po, { withItems: true }) })
})

// The supplier's invoice for what was received.
route('POST', '/purchase-orders/:id/bill', ({ params }) => {
  authorize('accounting', 'create')
  const po = find(db.purchaseOrders, params.id) ?? notFound()
  if (!['received', 'partial'].includes(po.status)) invalid({ status: ['استلم البضاعة الأول.'] })
  const bill = billPurchase(db, po, { userId: currentUser().id })
  return created({ data: billResource(bill) })
})

/* Supplier bills ------------------------------------------------------------------- */

const billStatus = (b) => (b.paid >= b.total ? 'paid' : b.due_date < todayIso() ? 'overdue' : b.paid > 0 ? 'partial' : 'unpaid')
function billResource(b) {
  const po = b.po_id ? find(db.purchaseOrders, b.po_id) : null
  return {
    id: b.id,
    number: b.number,
    supplier: supplierBrief(b.supplier_id),
    purchase_order: po ? { id: po.id, number: po.number } : null,
    date: b.date,
    due_date: b.due_date,
    subtotal: b.subtotal,
    tax: b.tax,
    total: b.total,
    paid: b.paid,
    balance: round2(b.total - b.paid),
    status: billStatus(b),
    items: b.items,
  }
}

route('GET', '/bills', ({ query }) => {
  const rows = db.bills.map(billResource).filter((b) => matchesSearch(query.search, b.number, b.supplier?.name) && (!query.status || b.status === query.status || (query.status === 'open' && b.status !== 'paid')))
  return ok(paginate(sortBy(rows, query.sort || '-date'), query, '/api/bills'))
})

route('POST', '/bills/:id/payments', ({ params, body }) => {
  authorize('accounting', 'create')
  const b = find(db.bills, params.id) ?? notFound()
  const due = round2(b.total - b.paid)
  validate(body, {
    amount: [required('المبلغ'), min(0.01, 'المبلغ'), (v) => (Number(v) > due + 0.001 ? `المتبقي على الفاتورة ${due} ج.م فقط.` : null)],
    account: [required('الحساب'), (v) => (CASH_ACCOUNTS.includes(v) ? null : 'اختر خزينة أو بنك.')],
  })
  payBill(db, b, { amount: round2(Number(body.amount)), account: body.account, userId: currentUser().id, date: body.date || todayIso() })
  return created({ data: billResource(b) })
})

export { supplierResource, poResource, billResource }
