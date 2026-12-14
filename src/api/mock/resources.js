// Serializers — the mock equivalent of Laravel API Resources.
// When you build the real backend, return the same fields from your
// JsonResource classes and the UI keeps working unchanged.

import { db } from './seed/db'
import { today, isoDate } from './seed/random'
import { round2 } from '../../domain/money'
import { isTracked } from './operations'

const byId = (list) => new Map(list.map((x) => [x.id, x]))
const find = (list, id) => list.find((x) => x.id === Number(id))
const brief = (x) => (x ? { id: x.id, name: x.name } : null)

export const productQty = (productId) =>
  Object.values(db.stock[productId] ?? {}).reduce((s, q) => s + q, 0)

export function stockLevel(product, qty = productQty(product.id)) {
  if (qty <= 0) return 'out'
  if (qty <= product.reorder_level) return 'low'
  return 'ok'
}

export function userResource(u) {
  const role = db.roles.find((r) => r.name === u.role)
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    role_label: role?.label ?? u.role,
    status: u.status,
    last_login_at: u.last_login_at,
    created_at: u.created_at,
  }
}

export function meResource(u) {
  const role = db.roles.find((r) => r.name === u.role)
  return { ...userResource(u), permissions: role?.permissions ?? {} }
}

export function roleResource(r) {
  return { ...r, users_count: db.users.filter((u) => u.role === r.name).length }
}

export const TYPE_LABEL = {
  printed: 'مطبوع حسب الطلب',
  service: 'خدمة',
  stocked: 'منتج جاهز',
  material: 'خامة',
}

export function productResource(p, { withStock = false } = {}) {
  const tracked = isTracked(p)
  const qty = tracked ? productQty(p.id) : null
  const line = db.lines.find((l) => l.id === p.line)
  const vendor = p.vendor_id ? find(db.vendors, p.vendor_id) : null
  const res = {
    id: p.id,
    sku: p.sku,
    barcode: p.barcode,
    name: p.name,
    type: p.type,
    type_label: TYPE_LABEL[p.type],
    line: p.line,
    line_label: line?.name ?? null,
    category: brief(find(db.categories, p.category_id)),
    category_id: p.category_id,
    unit: p.unit,
    cost_price: p.cost_price,
    sale_price: p.sale_price,
    b2b_price: p.b2b_price,
    min_qty: p.min_qty,
    on_website: p.on_website,
    vendor: brief(vendor),
    reorder_level: p.reorder_level,
    stock_qty: qty,
    stock_level: tracked ? stockLevel(p, qty) : null,
    status: p.status,
    updated_at: p.updated_at,
  }
  if (withStock && tracked) {
    res.stock = db.warehouses
      .filter((w) => w.holds === p.type)
      .map((w) => ({ warehouse: { id: w.id, name: w.name }, quantity: db.stock[p.id]?.[w.id] ?? 0 }))
  }
  return res
}

export function warehouseResource(w) {
  let units = 0
  let value = 0
  let skus = 0
  for (const p of db.products) {
    const q = db.stock[p.id]?.[w.id] ?? 0
    if (q > 0) skus++
    units += q
    value += q * p.cost_price
  }
  const manager = find(db.employees, w.manager_id)
  return {
    id: w.id,
    code: w.code,
    name: w.name,
    city: w.city,
    holds: w.holds,
    manager: brief(manager),
    capacity: w.capacity,
    units,
    sku_count: skus,
    stock_value: value,
    utilization: Math.min(1, units / w.capacity),
  }
}

export function movementResource(m) {
  const p = find(db.products, m.product_id)
  const u = find(db.users, m.user_id)
  const wh = byId(db.warehouses)
  return {
    id: m.id,
    reference: m.reference,
    type: m.type,
    product: p ? { id: p.id, name: p.name, sku: p.sku, unit: p.unit } : null,
    quantity: m.quantity,
    from_warehouse: brief(wh.get(m.from_warehouse_id)),
    to_warehouse: brief(wh.get(m.to_warehouse_id)),
    user: brief(u),
    note: m.note,
    created_at: m.created_at,
  }
}

export function invoiceStatus(inv) {
  if (inv.is_draft) return 'draft'
  if (inv.paid + (inv.credited ?? 0) >= inv.total) return 'paid'
  if (inv.due_date < isoDate(today())) return 'overdue'
  if (inv.paid > 0) return 'partial'
  return 'unpaid'
}

export function invoiceResource(inv, { withItems = false } = {}) {
  const c = find(db.customers, inv.customer_id)
  const res = {
    id: inv.id,
    number: inv.number,
    customer: brief(c),
    issue_date: inv.issue_date,
    due_date: inv.due_date,
    subtotal: inv.subtotal,
    tax: inv.tax,
    total: inv.total,
    paid: inv.paid,
    credited: inv.credited ?? 0,
    balance: round2(inv.total - inv.paid - (inv.credited ?? 0)),
    status: invoiceStatus(inv),
    channel: inv.channel ?? 'direct',
    days_overdue: Math.max(0, Math.round((today() - new Date(inv.due_date + 'T00:00:00')) / 86_400_000)),
  }
  if (withItems) res.items = inv.items
  return res
}

const accountByCode = () => new Map(db.accounts.map((a) => [a.code, a]))

export function journalResource(j, acc = accountByCode()) {
  const u = find(db.users, j.created_by)
  const lines = j.lines.map((l) => {
    const a = acc.get(l.account)
    return { account: a ? { id: a.id, code: a.code, name: a.name } : null, debit: l.debit, credit: l.credit }
  })
  return {
    id: j.id,
    number: j.number,
    date: j.date,
    description: j.description,
    status: j.status,
    source: j.source ?? null,
    total: round2(lines.reduce((s, l) => s + l.debit, 0)),
    created_by: brief(u),
    lines,
  }
}

export function employeeResource(e) {
  const d = find(db.departments, e.department_id)
  return {
    id: e.id,
    code: e.code,
    name: e.name,
    email: e.email,
    phone: e.phone,
    job_title: e.job_title,
    department: brief(d),
    department_id: e.department_id,
    hire_date: e.hire_date,
    salary: e.salary,
    status: e.status,
  }
}

export function leaveResource(l) {
  const e = find(db.employees, l.employee_id)
  const d = e ? find(db.departments, e.department_id) : null
  return {
    id: l.id,
    employee: e ? { id: e.id, name: e.name, job_title: e.job_title, department: d?.name ?? null } : null,
    type: l.type,
    start_date: l.start_date,
    end_date: l.end_date,
    days: l.days,
    reason: l.reason,
    status: l.status,
    created_at: l.created_at,
  }
}

export { find }
