import { route } from '../router'
import { db, nextId } from '../seed/db'
import { ok, created, validate, required, invalid } from '../http'
import { paginate, sortBy, matchesSearch } from '../paginate'
import { warehouseResource, movementResource, productResource, stockLevel, find } from '../resources'
import { currentUser } from './auth'

route('GET', '/warehouses', () => ok({ data: db.warehouses.map(warehouseResource) }))

// One row per product with its quantity in every warehouse.
route('GET', '/stock', ({ query }) => {
  const wid = query.warehouse_id ? Number(query.warehouse_id) : null
  let rows = db.products
    .filter((p) => p.status !== 'archived' && matchesSearch(query.search, p.name, p.sku))
    .map((p) => {
      const base = productResource(p)
      const by_warehouse = Object.fromEntries(db.warehouses.map((w) => [w.id, db.stock[p.id]?.[w.id] ?? 0]))
      const qty = wid ? by_warehouse[wid] : base.stock_qty
      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        unit: p.unit,
        category: base.category,
        reorder_level: p.reorder_level,
        quantity: qty,
        by_warehouse,
        level: wid ? stockLevel({ reorder_level: Math.ceil(p.reorder_level / 2) }, qty) : base.stock_level,
        value: qty * p.cost_price,
      }
    })
  if (query.level) rows = rows.filter((r) => (query.level === 'low' ? r.level !== 'ok' : r.level === query.level))
  rows = sortBy(rows, query.sort || 'sku')
  return ok(paginate(rows, query, '/api/stock'))
})

route('GET', '/stock-movements', ({ query }) => {
  const wid = query.warehouse_id ? Number(query.warehouse_id) : null
  const rows = db.movements
    .filter(
      (m) =>
        (!query.type || m.type === query.type) &&
        (!wid || m.from_warehouse_id === wid || m.to_warehouse_id === wid),
    )
    .map(movementResource)
    .filter((m) => matchesSearch(query.search, m.reference, m.product?.name, m.product?.sku))
  return ok(paginate(sortBy(rows, '-created_at'), query, '/api/stock-movements'))
})

// POST /api/stock-movements { type, product_id, quantity, from_warehouse_id?, to_warehouse_id?, note? }
route('POST', '/stock-movements', ({ body }) => {
  validate(body, {
    type: [required('نوع الحركة')],
    product_id: [required('الصنف')],
    quantity: [
      required('الكمية'),
      (v, b) => (b.type !== 'adjustment' && !(Number(v) > 0) ? 'اكتب كمية أكبر من صفر.' : null),
      (v) => (Number(v) === 0 ? 'الكمية لا يمكن أن تكون صفرًا.' : null),
    ],
    from_warehouse_id: [(v, b) => (['out', 'transfer', 'adjustment'].includes(b.type) && !v ? 'اختر المخزن المصدر.' : null)],
    to_warehouse_id: [
      (v, b) => (['in', 'transfer'].includes(b.type) && !v ? 'اختر المخزن المستلم.' : null),
      (v, b) => (b.type === 'transfer' && Number(v) === Number(b.from_warehouse_id) ? 'المخزن المستلم هو نفسه المصدر.' : null),
    ],
  })

  const product = find(db.products, body.product_id)
  if (!product) invalid({ product_id: ['الصنف غير موجود.'] })
  const qty = Number(body.quantity)
  const from = Number(body.from_warehouse_id) || null
  const to = Number(body.to_warehouse_id) || null
  const level = db.stock[product.id]

  if ((body.type === 'out' || body.type === 'transfer') && level[from] < qty) {
    const w = find(db.warehouses, from)
    invalid({ quantity: [`المتاح في ${w.name} ${level[from]} ${product.unit} فقط.`] })
  }
  if (body.type === 'adjustment' && level[from] + qty < 0) {
    invalid({ quantity: ['التسوية ستجعل الرصيد بالسالب.'] })
  }

  if (body.type === 'in') level[to] += qty
  if (body.type === 'out') level[from] -= qty
  if (body.type === 'transfer') {
    level[from] -= qty
    level[to] += qty
  }
  if (body.type === 'adjustment') level[from] += qty

  const now = new Date()
  const m = {
    id: nextId(db.movements),
    reference: `STK-${now.getFullYear()}-${String(400 + nextId(db.movements)).padStart(4, '0')}`,
    type: body.type,
    product_id: product.id,
    quantity: qty,
    from_warehouse_id: body.type === 'in' ? null : from,
    to_warehouse_id: ['in', 'transfer'].includes(body.type) ? to : null,
    user_id: currentUser().id,
    note: body.note || '',
    created_at: now.toISOString(),
  }
  db.movements.unshift(m)
  return created({ data: movementResource(m) })
})
