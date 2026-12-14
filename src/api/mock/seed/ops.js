// The documents around the twelve months of invoices: quotes and orders, work
// orders and projects, the website and its sellers, purchase orders, returns,
// advances and a stock count. Everything goes through the same flows the API uses,
// so the books stay balanced. Runs after the history, so earlier numbers don't move.
import { r, NOW, daysAgo, daysFrom, isoDate } from './context'
import {
  createQuote,
  createOrder,
  confirmOrder,
  advanceWorkOrder,
  deliverWebOrder,
  payVendor,
  createPurchaseOrder,
  receivePurchase,
  billPurchase,
  payBill,
  postReturn,
  giveAdvance,
  openCount,
  issueInvoice,
  newProject,
  STAGES,
  documentLines,
} from '../flows'
import { recordPayment } from '../operations'
import { docNumber } from './post'
import { round2 } from '../../../domain/money'
import { lineAmount, documentTotals } from '../../../domain/documents'
import { phone } from './people'

const SALES = 3
const PRODUCTION = 4
const STORE = 5
const ACCOUNTANT = 2
const MARKETING = 7
const today = isoDate(NOW)
const ago = (n) => isoDate(daysAgo(n))

export function seedOperations(db) {
  Object.assign(db, {
    machines: [
      { id: 1, name: 'هايدلبرج SM 52', type: 'أوفست', kind: 'offset' },
      { id: 2, name: 'كونيكا مينولتا C4080', type: 'ديجيتال', kind: 'digital' },
      { id: 3, name: 'رولاند TrueVIS', type: 'لارج فورمات', kind: 'large' },
      { id: 4, name: 'بولار 78', type: 'قص وتشطيب', kind: 'cutter' },
    ],
    quotes: [],
    orders: [],
    returns: [],
    workOrders: [],
    projects: [],
    webOrders: [],
    vendors: [],
    vendorPayouts: [],
    coupons: [],
    purchaseOrders: [],
    stockCounts: [],
    monthInputs: {},
  })

  const byKey = (key) => db.products.find((p) => p.key === key)
  const companies = db.customers.filter((c) => c.type === 'company')
  const individuals = db.customers.filter((c) => c.type === 'individual')
  const priceFor = (p, c) => (c.type === 'company' ? p.b2b_price : p.sale_price)
  const qtyFor = (p, c) => {
    const presets = p.presets ?? [1]
    return c.type === 'company' ? r.pick(presets.slice(-3)) : r.pick(presets.slice(0, 2))
  }
  // Moves a work order one stage; false when the press is short of materials.
  const advance = (wo, date) => {
    try {
      advanceWorkOrder(db, wo, { userId: PRODUCTION, date })
      return true
    } catch {
      return false
    }
  }
  const itemFor = (p, c, extra = {}) => ({ product_id: p.id, quantity: qtyFor(p, c), unit_price: priceFor(p, c), ...extra })

  /* Website sellers ------------------------------------------------------------ */
  const VENDORS = [
    ['استوديو بصمة', 'بادجات ودبابيس', 12, 'active', 300],
    ['ورشة خشب وفكرة', 'هدايا خشب محفور', 15, 'active', 260],
    ['كرافت هاوس', 'دفاتر ومذكرات يدوية', 12, 'active', 200],
    ['ستيكر مانيا', 'ستيكرز لابتوب وموبايل', 10, 'active', 170],
    ['لمسة جلد', 'محافظ وميداليات جلد بالحفر', 15, 'active', 120],
    ['نقشة للطباعة على القماش', 'مخدات وشنط مطبوعة', 12, 'pending', 4],
    ['أوريجامي ستوديو', 'كروت مناسبات مجسمة', 10, 'pending', 2],
    ['فوتو بلس', 'طباعة صور على كانفاس', 12, 'rejected', 40],
  ]
  VENDORS.forEach(([name, category, commission_pct, status, since], i) => {
    db.vendors.push({
      id: i + 1,
      name,
      category,
      owner: r.pick(individuals).name,
      phone: phone(),
      city: r.pick(['القاهرة', 'الجيزة', 'الإسكندرية', 'المنصورة']),
      status,
      commission_pct,
      joined_on: ago(since),
      earned: 0,
      sales: 0,
      paid: 0,
      note: status === 'rejected' ? 'صور المنتجات غير واضحة وجودة الطباعة أقل من المطلوب.' : '',
    })
  })
  const VENDOR_PRODUCTS = [
    [1, 'badges', 'بادج دبوس مطبوع 58 مم', 'قطعة', 14, 25],
    [2, 'woodbox', 'صندوق خشب محفور بالاسم', 'قطعة', 260, 1],
    [3, 'journal', 'مذكرة جلد طبيعي بالاسم', 'قطعة', 185, 1],
    [4, 'laptopst', 'مجموعة ستيكرز لابتوب (20 قطعة)', 'مجموعة', 95, 1],
    [5, 'wallet', 'محفظة جلد بالحفر', 'قطعة', 340, 1],
    [1, 'magnets', 'مغناطيس ثلاجة مطبوع', 'قطعة', 18, 20],
  ]
  let sku = 301
  for (const [vendor_id, key, name, unit, price, min] of VENDOR_PRODUCTS) {
    db.products.push({
      id: db.products.reduce((m, p) => Math.max(m, p.id), 0) + 1,
      key,
      sku: `VN-${sku++}`,
      name,
      type: 'printed',
      line: 'print',
      category_id: 4,
      unit,
      cost_price: 0,
      sale_price: price,
      b2b_price: round2(price * 0.9),
      min_qty: min,
      presets: [min, min * 2],
      vendor_id,
      barcode: '',
      reorder_level: 0,
      on_website: true,
      status: 'active',
      updated_at: new Date(daysAgo(r.int(20, 200))).toISOString(),
    })
  }
  const vendorItems = db.products.filter((p) => p.vendor_id)

  /* Coupons ---------------------------------------------------------------------- */
  db.coupons = [
    { id: 1, code: 'WELCOME10', kind: 'percent', value: 10, scope: 'all', scope_id: null, starts_on: ago(200), ends_on: isoDate(daysFrom(60)), limit: 1000, used: 418, active: true },
    { id: 2, code: 'CARDS20', kind: 'percent', value: 20, scope: 'product', scope_id: byKey('cards').id, starts_on: ago(20), ends_on: isoDate(daysFrom(10)), limit: 150, used: 63, active: true },
    { id: 3, code: 'PRINT50', kind: 'fixed', value: 50, scope: 'category', scope_id: 1, starts_on: ago(45), ends_on: isoDate(daysFrom(15)), limit: 300, used: 121, active: true },
    { id: 4, code: 'BIZ2026', kind: 'percent', value: 8, scope: 'all', scope_id: null, starts_on: ago(30), ends_on: isoDate(daysFrom(120)), limit: null, used: 37, active: true },
    { id: 5, code: 'SUMMER25', kind: 'percent', value: 25, scope: 'category', scope_id: 4, starts_on: ago(170), ends_on: ago(110), limit: 200, used: 200, active: false },
  ]

  /* Website orders from the year: walk-in buyers who paid with Paymob ordered online --- */
  const paidOnline = new Set(db.payments.filter((p) => p.account === '1104').map((p) => p.invoice_id))
  const webNumber = (date) => docNumber(db, 'WEB', date)
  for (const inv of [...db.invoices].reverse()) {
    const c = db.customers.find((x) => x.id === inv.customer_id)
    if (c.type !== 'individual' || !paidOnline.has(inv.id)) continue
    inv.channel = 'web'
    db.webOrders.push({
      id: db.webOrders.length + 1,
      number: webNumber(inv.issue_date),
      customer_id: c.id,
      date: inv.issue_date,
      items: inv.items,
      subtotal: inv.subtotal,
      tax: inv.tax,
      total: inv.total,
      payment: r.chance(0.65) ? 'card' : 'wallet',
      paid: true,
      coupon: null,
      status: 'delivered',
      city: c.city,
      order_id: null,
      invoice_id: inv.id,
      created_at: `${inv.issue_date}T${String(r.int(9, 23)).padStart(2, '0')}:${String(r.int(0, 59)).padStart(2, '0')}:00.000Z`,
    })
  }

  // Seller items sold over the last three months, delivered and paid.
  for (let d = 90; d >= 3; d -= r.int(1, 3)) {
    const c = r.pick(individuals)
    const sellers = vendorItems.filter((p) => db.vendors.find((v) => v.id === p.vendor_id).status === 'active')
    const items = [itemFor(r.pick(sellers), c)]
    if (r.chance(0.35)) items.push(itemFor(r.pick([byKey('cards'), byKey('stickers'), byKey('mug')]), c))
    const date = ago(d)
    const payment = r.pick(['card', 'card', 'wallet', 'cod'])
    const web = { id: db.webOrders.length + 1, number: webNumber(date), customer_id: c.id, date, items, payment, paid: payment !== 'cod', coupon: null, status: 'shipped', city: c.city, order_id: null, invoice_id: null, created_at: `${date}T12:00:00.000Z` }
    db.webOrders.push(web)
    const inv = deliverWebOrder(db, web, { userId: SALES, date })
    Object.assign(web, { subtotal: inv.subtotal, tax: inv.tax, total: inv.total })
    if (payment === 'cod') recordPayment(db, inv, { amount: inv.total, account: '1101', userId: ACCOUNTANT, date })
  }
  for (const v of db.vendors.filter((x) => x.status === 'active')) {
    const due = round2(v.earned * 0.7)
    if (due > 0) payVendor(db, v, { amount: due, userId: ACCOUNTANT, date: ago(r.int(4, 12)) })
  }

  /* Website orders still moving ---------------------------------------------------- */
  const OPEN_WEB = ['new', 'new', 'new', 'new', 'confirmed', 'confirmed', 'confirmed', 'in_production', 'in_production', 'shipped', 'shipped', 'cancelled']
  OPEN_WEB.forEach((status, i) => {
    const c = r.chance(0.8) ? r.pick(individuals) : r.pick(companies)
    const pool = [byKey('cards'), byKey('flyers'), byKey('stickers'), byKey('rollup'), byKey('mug'), byKey('tshirt'), ...vendorItems.slice(0, 3)]
    const coupon = i % 4 === 1 ? db.coupons[0] : i === 6 ? db.coupons[3] : null
    const items = [itemFor(r.pick(pool), c, { discount_pct: coupon?.kind === 'percent' ? coupon.value : 0 })]
    if (r.chance(0.4)) {
      const extra = r.pick(pool)
      if (extra.id !== items[0].product_id) items.push(itemFor(extra, c, { discount_pct: coupon?.kind === 'percent' ? coupon.value : 0 }))
    }
    const date = ago(Math.floor(i / 3))
    const payment = r.pick(['card', 'wallet', 'cod'])
    const web = { id: db.webOrders.length + 1, number: webNumber(date), customer_id: c.id, date, items, payment, paid: payment !== 'cod', coupon: coupon?.code ?? null, status, city: c.city, order_id: null, invoice_id: null, created_at: new Date(NOW.getTime() - i * 3.1 * 3_600_000).toISOString() }
    // A website order gets its sales order when someone confirms it.
    Object.assign(web, documentTotals(documentLines(db, items)), { items: documentLines(db, items) })
    if (!['new', 'cancelled'].includes(status)) {
      const order = createOrder(db, { customer: c, items, date, channel: 'web', web, userId: SALES })
      web.order_id = order.id
      confirmOrder(db, order, { userId: SALES })
      if (status !== 'confirmed') {
        for (const wo of db.workOrders.filter((w) => w.order_id === order.id)) {
          const target = status === 'shipped' ? 'delivered' : 'print'
          while (wo.stage !== target && advance(wo, date));
        }
      }
    }
    db.webOrders.push(web)
  })
  db.webOrders.reverse()

  /* Company orders behind the last six weeks of invoices ------------------------------ */
  const recent = db.invoices.filter((inv) => !inv.is_draft && inv.channel === 'direct' && inv.issue_date >= ago(42) && db.customers.find((c) => c.id === inv.customer_id).type === 'company')
  for (const inv of [...recent].reverse()) {
    const c = db.customers.find((x) => x.id === inv.customer_id)
    const orderDate = isoDate(daysAgo(r.int(1, 6), new Date(`${inv.issue_date}T00:00:00`)))
    const quote = r.chance(0.65) ? createQuote(db, { customer: c, items: inv.items, date: isoDate(daysAgo(r.int(1, 5), new Date(`${orderDate}T00:00:00`))), status: 'sent', userId: SALES }) : null
    const order = createOrder(db, { customer: c, items: inv.items, date: orderDate, quote, userId: SALES })
    confirmOrder(db, order, { userId: SALES })
    Object.assign(order, { status: 'invoiced', invoice_id: inv.id })
    inv.order_id = order.id
    for (const wo of db.workOrders.filter((w) => w.order_id === order.id)) {
      // Materials for these were drawn day by day in the history.
      Object.assign(wo, { stage: inv.issue_date < ago(5) ? 'delivered' : 'ready', materials_issued: true, due_date: inv.issue_date })
      wo.history = STAGES.slice(0, STAGES.indexOf(wo.stage) + 1).map((stage, k) => ({ stage, at: `${isoDate(daysFrom(k, new Date(`${orderDate}T00:00:00`)))}T10:00:00.000Z`, user_id: PRODUCTION }))
    }
    for (const prj of db.projects.filter((p) => p.order_id === order.id)) {
      const done = inv.issue_date < ago(21)
      Object.assign(prj, {
        status: prj.recurring ? 'active' : done ? 'done' : r.pick(['active', 'review']),
        billed: prj.budget,
        spent: round2(prj.budget * (0.35 + r.next() * 0.4)),
        deliverables_done: done ? prj.deliverables_total : Math.floor(prj.deliverables_total * (0.4 + r.next() * 0.5)),
        billed_months: [inv.issue_date.slice(0, 7)],
      })
    }
  }

  /* Open quotes ------------------------------------------------------------------------ */
  const QUOTE_STATES = ['draft', 'draft', 'draft', 'sent', 'sent', 'sent', 'sent', 'sent', 'sent', 'sent', 'rejected', 'rejected', 'rejected', 'expired', 'expired', 'expired', 'sent', 'draft']
  QUOTE_STATES.forEach((state, i) => {
    const fromCalculator = i % 3 === 2
    const c = fromCalculator ? r.pick(individuals) : r.pick(companies)
    const pool = db.products.filter((p) => p.status === 'active' && !p.vendor_id && p.type !== 'material' && (fromCalculator ? p.type === 'printed' : true))
    const items = []
    for (let k = 0; k < r.int(1, 3); k++) {
      const p = r.pick(pool)
      if (!items.some((x) => x.product_id === p.id)) items.push(itemFor(p, c))
    }
    const date = state === 'expired' ? ago(r.int(20, 35)) : ago(r.int(0, 12))
    const q = createQuote(db, { customer: c, items, date, source: fromCalculator ? 'calculator' : 'manual', status: state === 'expired' ? 'sent' : state, userId: SALES })
    if (state === 'rejected') q.note = r.pick(['السعر أعلى من عرض منافس.', 'العميل أجّل الحملة للربع القادم.', 'اختاروا خامة أرخص من مطبعة أخرى.'])
  })

  /* Confirmed orders on the press floor now --------------------------------------------- */
  const printedPool = db.products.filter((p) => p.type === 'printed' && p.status === 'active' && !p.vendor_id)
  const servicePool = db.products.filter((p) => p.type === 'service' && p.status === 'active')
  for (let i = 0; i < 11; i++) {
    const c = r.pick(companies)
    const items = [itemFor(r.pick(printedPool), c)]
    if (r.chance(0.5)) {
      const p = r.pick(printedPool)
      if (p.id !== items[0].product_id) items.push(itemFor(p, c))
    }
    if (r.chance(0.35)) items.push(itemFor(r.pick(servicePool), c))
    const date = ago(r.int(1, 10))
    const quote = r.chance(0.5) ? createQuote(db, { customer: c, items, date: isoDate(daysAgo(r.int(1, 4), new Date(`${date}T00:00:00`))), status: 'sent', userId: SALES }) : null
    const order = createOrder(db, { customer: c, items, date, delivery_days: r.int(4, 9), quote, userId: SALES })
    confirmOrder(db, order, { userId: SALES })
    for (const wo of db.workOrders.filter((w) => w.order_id === order.id)) {
      const steps = r.int(0, 4)
      for (let k = 0; k < steps && advance(wo); k++);
    }
    for (const prj of db.projects.filter((p) => p.order_id === order.id)) {
      Object.assign(prj, { status: 'active', spent: round2(prj.budget * r.next() * 0.3), deliverables_done: Math.floor(prj.deliverables_total * r.next() * 0.4) })
    }
  }
  for (let i = 0; i < 3; i++) {
    const c = r.pick(companies)
    createOrder(db, { customer: c, items: [itemFor(r.pick(printedPool), c)], date: ago(i), userId: SALES })
  }

  /* Monthly social packages that renew: last billed last month ------------------------------ */
  const lastMonth = isoDate(new Date(NOW.getFullYear(), NOW.getMonth() - 1, 3)).slice(0, 7)
  for (const c of companies.slice(0, 4)) {
    const social = byKey(r.pick(['social', 'social', 'ads']))
    const item = { product_id: social.id, quantity: 1, unit_price: social.b2b_price, line: 'ads' }
    const order = { id: 0, customer_id: c.id, date: ago(r.int(70, 160)) }
    const prj = newProject(db, { order, product: social, item, status: 'active' })
    Object.assign(prj, {
      order_id: null,
      billed: round2(lineAmount(item) * 3),
      spent: round2(lineAmount(item) * 1.4),
      deliverables_done: Math.min(r.int(6, 16), prj.deliverables_total - 1),
      due_date: isoDate(daysFrom(r.int(5, 20))),
      billed_months: [lastMonth],
    })
    db.projects.unshift(prj)
  }
  for (const prj of db.projects) {
    if (prj.status !== 'done' && prj.due_date < today && !prj.recurring) prj.status = 'review'
  }

  /* Purchase orders ------------------------------------------------------------------------- */
  const materials = db.products.filter((p) => p.type === 'material')
  const stocked = db.products.filter((p) => p.type === 'stocked')
  const supplierOf = (p) => db.suppliers.find((s) => s.supplies.includes(p.key)) ?? db.suppliers[0]
  const poItems = (pool, n) => {
    const s = supplierOf(r.pick(pool))
    const own = pool.filter((p) => s.supplies.includes(p.key))
    const chosen = [...new Set(Array.from({ length: n }, () => r.pick(own)))]
    return { supplier: s, items: chosen.map((p) => ({ product_id: p.id, quantity: Math.max(10, Math.round(p.reorder_level * (0.6 + r.next()))), unit_price: p.cost_price })) }
  }
  const PO_FLOW = [
    ['billed_paid', 34],
    ['billed', 21],
    ['billed', 16],
    ['received', 6],
    ['partial', 4],
    ['approved', 3],
    ['approved', 2],
    ['pending', 1],
    ['pending', 0],
    ['draft', 0],
  ]
  for (const [state, daysBack] of PO_FLOW) {
    const { supplier, items } = poItems(r.chance(0.7) ? materials : stocked, r.int(1, 3))
    const date = ago(daysBack)
    const po = createPurchaseOrder(db, { supplier, items, date, status: state === 'draft' ? 'draft' : 'pending', userId: STORE })
    if (['draft', 'pending'].includes(state)) continue
    po.status = 'approved'
    po.approved_by = 1
    if (state === 'approved') continue
    const when = isoDate(daysFrom(Math.min(daysBack, r.int(2, 4)), daysAgo(daysBack)))
    receivePurchase(db, po, { lines: po.items.map((it) => ({ product_id: it.product_id, quantity: state === 'partial' ? Math.ceil(it.quantity / 2) : it.quantity })), userId: STORE, date: when })
    if (state === 'partial' || state === 'received') continue
    const bill = billPurchase(db, po, { userId: ACCOUNTANT, date: when })
    if (state === 'billed_paid') payBill(db, bill, { amount: bill.total, account: '1102', userId: ACCOUNTANT, date: isoDate(daysFrom(10, new Date(`${when}T00:00:00`))) })
  }

  /* Returns ------------------------------------------------------------------------------------ */
  const withStocked = db.invoices.find((inv) => !inv.is_draft && inv.issue_date >= ago(20) && inv.items.some((it) => db.products.find((p) => p.id === it.product_id).type === 'stocked' && it.quantity >= 4))
  if (withStocked) {
    const it = withStocked.items.find((x) => db.products.find((p) => p.id === x.product_id).type === 'stocked' && x.quantity >= 4)
    postReturn(db, withStocked, { items: [{ product_id: it.product_id, quantity: Math.ceil(it.quantity / 4) }], reason: 'عيب في الطباعة على جزء من الكمية.', userId: SALES, date: ago(2) })
  }
  const printedInv = db.invoices.filter((inv) => !inv.is_draft && inv.issue_date >= ago(30) && inv.items.some((it) => db.products.find((p) => p.id === it.product_id).type === 'printed'))
  for (const [k, reason] of [
    [3, 'اللون مختلف عن البروفة المعتمدة.'],
    [9, 'العميل ألغى جزءًا من الطلب قبل التسليم.'],
  ]) {
    const inv = printedInv[k]
    if (!inv) continue
    const it = inv.items.find((x) => db.products.find((p) => p.id === x.product_id).type === 'printed')
    postReturn(db, inv, { items: [{ product_id: it.product_id, quantity: Math.max(1, Math.round(it.quantity * 0.2)) }], reason, userId: SALES, date: ago(k) })
  }

  /* Advances and this month's attendance for payroll ---------------------------------------- */
  const active = db.employees.filter((e) => e.status !== 'terminated')
  for (const e of [active[9], active[17], active[26]].filter(Boolean)) giveAdvance(db, e, { amount: r.pick([1500, 2000, 2500, 3000]), userId: ACCOUNTANT, date: ago(r.int(3, 11)) })
  for (const e of active) db.monthInputs[e.id] = { absent: r.chance(0.2) ? r.int(1, 3) : 0, late: r.chance(0.35) ? r.int(1, 4) : 0 }

  /* Stock counts --------------------------------------------------------------------------------- */
  const mainStore = db.warehouses.find((w) => w.code === 'WH-MAT')
  const done = openCount(db, { warehouse: mainStore, userId: STORE, date: ago(28) })
  done.lines.forEach((l) => (l.counted = l.system))
  Object.assign(done, { status: 'approved', approved_at: `${ago(27)}T14:00:00.000Z`, approved_by: 1 })
  const showroom = db.warehouses.find((w) => w.code === 'WH-NSR')
  const counting = openCount(db, { warehouse: showroom, userId: STORE })
  counting.lines.forEach((l, i) => (l.counted = i === 1 ? Math.max(0, l.system - 3) : i < 4 ? l.system : null))

  /* Settings ----------------------------------------------------------------------------------- */
  db.settings = {
    company: { name: 'ميركادو للدعاية والتسويق والطباعة', legal_name: 'شركة ميركادو للدعاية والإعلان ش.ذ.م.م', tax_id: '512-884-217', commercial_register: '148236 القاهرة', phone: '0225 571 840', email: 'hello@mercado.test', address: 'المنطقة الصناعية الأولى، مدينة العبور، القليوبية' },
    tax: { vat_rate: 14, prices_include_vat: false, currency: 'EGP', currency_label: 'ج.م', fiscal_year_start: '01-01' },
    numbering: { invoice: 'INV-{YYYY}-{#####}', quote: 'QT-{YYYY}-{####}', order: 'SO-{YYYY}-{####}', purchase_order: 'PO-{YYYY}-{####}', work_order: 'WO-{YYYY}-{####}', web_order: 'WEB-{YYYY}-{#####}' },
    integrations: [
      { id: 'website', name: 'الموقع والمتجر', detail: 'مزامنة المنتجات والطلبات مع mercado.test', status: 'connected', last_sync: new Date(NOW.getTime() - 7 * 60_000).toISOString() },
      { id: 'paymob', name: 'Paymob', detail: 'كروت ومحافظ إلكترونية. التسوية للبنك الأهلي كل أحد', status: 'connected', last_sync: new Date(NOW.getTime() - 42 * 60_000).toISOString() },
      { id: 'eta', name: 'منظومة الفاتورة الإلكترونية', detail: 'مصلحة الضرائب المصرية', status: 'pending', last_sync: null },
      { id: 'shipping', name: 'شركة الشحن', detail: 'تتبع الشحنات مع بوسطة', status: 'disconnected', last_sync: null },
    ],
  }
  void MARKETING
}
