import { route } from '../router'
import { db, nextId } from '../seed/db'
import { ok, created, noContent, notFound, validate, required, min, HttpError } from '../http'
import { paginate, sortBy, matchesSearch } from '../paginate'
import { productResource, productQty, find } from '../resources'

route('GET', '/categories', () =>
  ok({ data: db.categories.map((c) => ({ ...c, products_count: db.products.filter((p) => p.category_id === c.id).length })) }),
)

route('GET', '/products', ({ query }) => {
  let rows = db.products
    .filter(
      (p) =>
        matchesSearch(query.search, p.name, p.sku, p.barcode) &&
        (!query.category_id || p.category_id === Number(query.category_id)) &&
        (!query.status || p.status === query.status),
    )
    .map((p) => productResource(p))
  if (query.stock) rows = rows.filter((p) => (query.stock === 'low' ? p.stock_level !== 'ok' : p.stock_level === query.stock))
  rows = sortBy(rows, query.sort || 'sku')
  return ok(paginate(rows, query, '/api/products'))
})

route('GET', '/products/:id', ({ params }) => {
  const p = find(db.products, params.id) ?? notFound()
  return ok({ data: productResource(p, { withStock: true }) })
})

const productRules = (id) => ({
  name: [required('اسم المنتج')],
  sku: [
    required('الكود'),
    (v) => (db.products.some((p) => p.sku.toLowerCase() === String(v).trim().toLowerCase() && p.id !== id) ? 'هذا الكود مستخدم لمنتج آخر.' : null),
  ],
  category_id: [required('الفئة')],
  unit: [required('الوحدة')],
  cost_price: [required('سعر التكلفة'), min(0, 'سعر التكلفة')],
  sale_price: [
    required('سعر البيع'),
    min(0, 'سعر البيع'),
    (v, body) => (Number(v) < Number(body.cost_price) ? 'سعر البيع أقل من التكلفة. راجع السعر قبل الحفظ.' : null),
  ],
  reorder_level: [min(0, 'حد إعادة الطلب')],
})

function fill(p, body) {
  Object.assign(p, {
    name: body.name.trim(),
    sku: body.sku.trim().toUpperCase(),
    barcode: body.barcode || p.barcode || '',
    category_id: Number(body.category_id),
    unit: body.unit,
    cost_price: Number(body.cost_price),
    sale_price: Number(body.sale_price),
    reorder_level: Number(body.reorder_level || 0),
    status: body.status || 'active',
    updated_at: new Date().toISOString(),
  })
}

route('POST', '/products', ({ body }) => {
  validate(body, productRules(null))
  const p = { id: nextId(db.products) }
  fill(p, body)
  db.products.push(p)
  db.stock[p.id] = Object.fromEntries(db.warehouses.map((w) => [w.id, 0]))
  return created({ data: productResource(p) })
})

route('PUT', '/products/:id', ({ params, body }) => {
  const p = find(db.products, params.id) ?? notFound()
  validate(body, productRules(p.id))
  fill(p, body)
  return ok({ data: productResource(p) })
})

route('DELETE', '/products/:id', ({ params }) => {
  const p = find(db.products, params.id) ?? notFound()
  if (productQty(p.id) > 0) {
    throw new HttpError(409, { message: `لا يمكن حذف «${p.name}» وفي المخزون ${productQty(p.id)} ${p.unit}. أرشفه بدلًا من ذلك.` })
  }
  db.products.splice(db.products.indexOf(p), 1)
  return noContent()
})
