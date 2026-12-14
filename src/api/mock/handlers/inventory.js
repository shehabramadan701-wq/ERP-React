import { route } from '../router'
import { db, nextId } from '../seed/db'
import { ok, created, validate, required, invalid } from '../http'
import { paginate, sortBy, matchesSearch } from '../paginate'
import { warehouseResource, movementResource, productResource, stockLevel, find, TYPE_LABEL } from '../resources'
import { isTracked, moveStock, postMovement } from '../operations'
import { round2 } from '../../../domain/money'
import { currentUser, authorize } from './auth'

route('GET', '/warehouses', () => ok({ data: db.warehouses.map(warehouseResource) }))

// One row per product with its quantity in every warehouse.
route('GET', '/stock', ({ query }) => {
  const wid = query.warehouse_id ? Number(query.warehouse_id) : null
  let rows = db.products
    .filter((p) => isTracked(p) && p.status !== 'archived' && matchesSearch(query.search, p.name, p.sku))
    .filter((p) => !wid || find(db.warehouses, wid)?.holds === p.type)
    .map((p) => {
      const base = productResource(p)
      const by_warehouse = Object.fromEntries(db.warehouses.map((w) => [w.id, w.holds === p.type ? (db.stock[p.id]?.[w.id] ?? 0) : null]))
      const qty = wid ? by_warehouse[wid] : base.stock_qty
      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        unit: p.unit,
        category: base.category,
        type: p.type,
        type_label: base.type_label,
        reorder_level: p.reorder_level,
        quantity: qty,
        by_warehouse,
        level: wid ? stockLevel({ reorder_level: Math.ceil(p.reorder_level / 2) }, qty) : base.stock_level,
        value: round2(qty * p.cost_price),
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
  authorize('inventory', 'create')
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
  if (!isTracked(product)) invalid({ product_id: [`«${product.name}» ${TYPE_LABEL[product.type]} ولا يُخزَّن.`] })
  const qty = Number(body.quantity)
  const from = Number(body.from_warehouse_id) || null
  const to = Number(body.to_warehouse_id) || null
  const level = db.stock[product.id]
  const kind = product.type === 'material' ? 'الخامات' : 'المنتجات الجاهزة'
  for (const [field, wid] of [['from_warehouse_id', from], ['to_warehouse_id', to]]) {
    const w = wid && find(db.warehouses, wid)
    if (wid && !w) invalid({ [field]: ['المخزن غير موجود.'] })
    if (w && w.holds !== product.type) invalid({ [field]: [`«${w.name}» لا يحفظ ${kind}.`] })
  }

  if ((body.type === 'out' || body.type === 'transfer') && level[from] < qty) {
    const w = find(db.warehouses, from)
    invalid({ quantity: [`المتاح في ${w.name} ${level[from]} ${product.unit} فقط.`] })
  }
  if (body.type === 'adjustment' && level[from] + qty < 0) {
    invalid({ quantity: ['التسوية ستجعل الرصيد بالسالب.'] })
  }

  const user = currentUser()
  const where = {
    in: { to },
    out: { from },
    transfer: { from, to },
    adjustment: {},
  }[body.type]
  if (!where) invalid({ type: ['نوع الحركة غير معروف.'] })
  const m = moveStock(db, { type: body.type, product, quantity: qty, ...where, note: body.note?.trim() || '', userId: user.id })
  if (body.type === 'adjustment') {
    // An adjustment is signed and stays in its warehouse.
    level[from] += qty
    m.from_warehouse_id = from
  }
  postMovement(db, m, product, user.id)
  return created({ data: movementResource(m) })
})
