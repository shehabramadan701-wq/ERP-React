import { route } from '../router'
import { authorize, currentUser } from './auth'
import { db, nextId } from '../seed/db'
import { ok, created, noContent, notFound, validate, required, min, HttpError } from '../http'
import { paginate, sortBy, matchesSearch } from '../paginate'
import { productResource, productQty, find, TYPE_LABEL } from '../resources'
import { isTracked, revalue } from '../operations'
import { round2 } from '../../../domain/money'

route('GET', '/categories', () =>
  ok({ data: db.categories.map((c) => ({ ...c, products_count: db.products.filter((p) => p.category_id === c.id).length })) }),
)

route('GET', '/products', ({ query }) => {
  let rows = db.products
    .filter(
      (p) =>
        matchesSearch(query.search, p.name, p.sku, p.barcode) &&
        (!query.category_id || p.category_id === Number(query.category_id)) &&
        (!query.type || p.type === query.type) &&
        (!query.line || p.line === query.line) &&
        (!query.status || p.status === query.status),
    )
    .map((p) => productResource(p))
  if (query.stock) {
    rows = rows.filter((p) => p.stock_level && (query.stock === 'low' ? p.stock_level !== 'ok' : p.stock_level === query.stock))
  }
  // What Mercado sells first, production materials last.
  const order = { printed: 0, service: 1, stocked: 2, material: 3 }
  rows = query.sort ? sortBy(rows, query.sort) : rows.toSorted((a, b) => order[a.type] - order[b.type] || a.sku.localeCompare(b.sku))
  return ok(paginate(rows, query, '/api/products'))
})

route('GET', '/products/:id', ({ params }) => {
  const p = find(db.products, params.id) ?? notFound()
  return ok({ data: productResource(p, { withStock: true }) })
})

const isMaterial = (body) => body.type === 'material'

const productRules = (product) => ({
  name: [required('اسم المنتج')],
  sku: [
    required('الكود'),
    (v) => (db.products.some((p) => p.sku.toLowerCase() === String(v).trim().toLowerCase() && p.id !== product?.id) ? 'هذا الكود مستخدم لمنتج آخر.' : null),
  ],
  type: [
    required('النوع'),
    (v) => (TYPE_LABEL[v] ? null : 'اختر نوع الصنف.'),
    (v) => (product && v !== product.type && isTracked(product) && productQty(product.id) > 0 ? 'في المخزون كمية من هذا الصنف، فلا يمكن تغيير نوعه.' : null),
  ],
  line: [required('خط النشاط'), (v) => (db.lines.some((l) => l.id === v) ? null : 'اختر خط النشاط.')],
  category_id: [required('الفئة')],
  unit: [required('الوحدة')],
  cost_price: [required('سعر التكلفة'), min(0, 'سعر التكلفة')],
  sale_price: [
    (v, body) => (isMaterial(body) ? null : required('سعر البيع')(v)),
    min(0, 'سعر البيع'),
    (v, body) => (!isMaterial(body) && Number(v) < Number(body.cost_price) ? 'سعر البيع أقل من التكلفة. راجع السعر قبل الحفظ.' : null),
  ],
  b2b_price: [
    min(0, 'سعر الشركات'),
    (v, body) => (!isMaterial(body) && v !== '' && v != null && Number(v) > Number(body.sale_price) ? 'سعر الشركات أعلى من سعر الأفراد.' : null),
  ],
  min_qty: [min(1, 'أقل كمية للطلب')],
  reorder_level: [min(0, 'حد إعادة الطلب')],
})

function fill(p, body) {
  const kindChanged = p.type !== undefined && p.type !== body.type
  const sale = isMaterial(body) ? null : Number(body.sale_price)
  const b2b = body.b2b_price === '' || body.b2b_price == null ? (sale == null ? null : Math.round(sale * 0.9 * 100) / 100) : Number(body.b2b_price)
  Object.assign(p, {
    name: body.name.trim(),
    sku: body.sku.trim().toUpperCase(),
    barcode: body.barcode || p.barcode || '',
    type: body.type,
    line: body.line,
    category_id: Number(body.category_id),
    unit: body.unit,
    cost_price: round2(Number(body.cost_price)),
    sale_price: sale,
    b2b_price: b2b,
    min_qty: Number(body.min_qty || 1),
    on_website: isMaterial(body) ? false : body.on_website !== false,
    vendor_id: p.vendor_id ?? null,
    reorder_level: isTracked(body) ? Number(body.reorder_level || 0) : 0,
    status: body.status || 'active',
    updated_at: new Date().toISOString(),
  })
  // A changed kind can only happen with nothing on hand, so its warehouses start over.
  if (isTracked(p) && (!db.stock[p.id] || kindChanged)) {
    db.stock[p.id] = Object.fromEntries(db.warehouses.filter((w) => w.holds === p.type).map((w) => [w.id, 0]))
  }
  if (!isTracked(p)) delete db.stock[p.id]
}

route('POST', '/products', ({ body }) => {
  authorize('products', 'create')
  validate(body, productRules(null))
  const p = { id: nextId(db.products) }
  fill(p, body)
  db.products.push(p)
  return created({ data: productResource(p) })
})

route('PUT', '/products/:id', ({ params, body }) => {
  authorize('products', 'update')
  const p = find(db.products, params.id) ?? notFound()
  validate(body, productRules(p))
  const oldCost = p.cost_price
  fill(p, body)
  if (p.cost_price !== oldCost) revalue(db, p, oldCost, currentUser().id)
  return ok({ data: productResource(p) })
})

route('DELETE', '/products/:id', ({ params }) => {
  authorize('products', 'delete')
  const p = find(db.products, params.id) ?? notFound()
  if (isTracked(p) && productQty(p.id) > 0) {
    throw new HttpError(409, { message: `لا يمكن حذف «${p.name}» وفي المخزون ${productQty(p.id)} ${p.unit}. أرشفه بدلًا من ذلك.` })
  }
  db.products.splice(db.products.indexOf(p), 1)
  return noContent()
})
