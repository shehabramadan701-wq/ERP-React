// What the mock backend does for the documents beyond the invoice: quotes and
// orders, returns, website orders, production, purchasing, treasury and payroll.
// Every function changes the records and posts its journal entry, the way a
// Laravel service would inside one DB transaction. Validation lives in the handlers.
import { post, docNumber } from './seed/post'
import { documentTotals, lineAmount } from '../../domain/documents'
import { round2 } from '../../domain/money'
import { isoDate, today, daysFrom } from './seed/random'
import { moveStock, postInvoice, recordPayment, onHand, holdsWarehouses, stockAccount } from './operations'

const nextId = (rows) => rows.reduce((m, x) => Math.max(m, x.id), 0) + 1
const todayIso = () => isoDate(today())
const product = (db, id) => db.products.find((p) => p.id === Number(id))

export const STAGES = ['design', 'proof', 'print', 'finish', 'ready', 'delivered']

/* Documents ------------------------------------------------------------------ */

// Lines as stored on every sales document: the product's business line rides along
// so revenue can be split without looking the product up again.
export function documentLines(db, items) {
  return items.map((it) => {
    const p = product(db, it.product_id)
    return {
      product_id: p.id,
      description: it.description?.trim() || p.name,
      quantity: Number(it.quantity),
      unit_price: Number(it.unit_price),
      discount_pct: Number(it.discount_pct) || 0,
      line: p.line,
    }
  })
}

export function issueInvoice(db, { customer, items, issue_date = todayIso(), due_date, channel = 'direct', draft = false, userId, order_id = null }) {
  const lines = documentLines(db, items)
  const totals = documentTotals(lines)
  const terms = customer.type === 'company' ? customer.payment_terms : 0
  const inv = {
    id: nextId(db.invoices),
    number: docNumber(db, 'INV', issue_date),
    customer_id: customer.id,
    issue_date,
    due_date: due_date ?? isoDate(daysFrom(terms, new Date(`${issue_date}T00:00:00`))),
    items: lines,
    ...totals,
    paid: 0,
    credited: 0,
    is_draft: Boolean(draft),
    channel,
    order_id,
    created_at: new Date().toISOString(),
  }
  db.invoices.unshift(inv)
  if (!inv.is_draft) postInvoice(db, inv, customer, userId)
  return inv
}

export function createQuote(db, { customer, items, date = todayIso(), valid_days = 14, source = 'manual', status = 'draft', note = '', userId }) {
  const lines = documentLines(db, items)
  const quote = {
    id: nextId(db.quotes),
    number: docNumber(db, 'QT', date, 4),
    customer_id: customer.id,
    date,
    valid_until: isoDate(daysFrom(valid_days, new Date(`${date}T00:00:00`))),
    items: lines,
    ...documentTotals(lines),
    status,
    source,
    note,
    order_id: null,
    created_by: userId,
  }
  db.quotes.unshift(quote)
  return quote
}

export function createOrder(db, { customer, items, date = todayIso(), delivery_days = 7, quote = null, web = null, channel = 'direct', userId }) {
  const lines = documentLines(db, items)
  const order = {
    id: nextId(db.orders),
    number: docNumber(db, 'SO', date, 4),
    customer_id: customer.id,
    date,
    delivery_date: isoDate(daysFrom(delivery_days, new Date(`${date}T00:00:00`))),
    items: lines,
    ...documentTotals(lines),
    status: 'open',
    channel,
    quote_id: quote?.id ?? null,
    web_order_id: web?.id ?? null,
    invoice_id: null,
    created_by: userId,
  }
  db.orders.unshift(order)
  if (quote) Object.assign(quote, { status: 'accepted', order_id: order.id })
  return order
}

// Confirming an order starts the work: a work order for every printed line made
// in-house, and a project for every advertising service.
export function confirmOrder(db, order, { userId, machineFor = defaultMachine, assigneeFor = defaultAssignee } = {}) {
  order.status = 'confirmed'
  order.confirmed_at = new Date().toISOString()
  for (const it of order.items) {
    const p = product(db, it.product_id)
    if (p.type === 'printed' && !p.vendor_id) {
      db.workOrders.unshift({
        id: nextId(db.workOrders),
        number: docNumber(db, 'WO', order.date, 4),
        order_id: order.id,
        customer_id: order.customer_id,
        product_id: p.id,
        quantity: it.quantity,
        stage: 'design',
        machine_id: machineFor(db, p),
        assignee_id: assigneeFor(db, 'design'),
        due_date: order.delivery_date,
        materials_issued: false,
        history: [{ stage: 'design', at: new Date().toISOString(), user_id: userId }],
      })
    }
    if (p.type === 'service') {
      db.projects.unshift(newProject(db, { order, product: p, item: it }))
    }
  }
  return order
}

export function newProject(db, { order, product: p, item, status = 'planning' }) {
  const recurring = ['social', 'ads'].includes(p.key)
  const deliverables = { identity: 6, logo: 3, social: 20, ads: 4, campaign: 10, motion: 2, photo: 1 }[p.key] ?? 3
  const kind = { identity: 'identity', logo: 'identity', social: 'social', ads: 'ads', campaign: 'campaign', motion: 'video', photo: 'photo' }[p.key] ?? 'campaign'
  return {
    id: nextId(db.projects),
    number: docNumber(db, 'PRJ', order.date, 4),
    name: `${p.name} — ${db.customers.find((c) => c.id === order.customer_id)?.name}`,
    customer_id: order.customer_id,
    order_id: order.id,
    product_id: p.id,
    kind,
    budget: lineAmount(item),
    spent: 0,
    billed: 0,
    deliverables_total: deliverables * (recurring ? 1 : item.quantity),
    deliverables_done: 0,
    start_date: order.date,
    due_date: isoDate(daysFrom(recurring ? 30 : 21, new Date(`${order.date}T00:00:00`))),
    status,
    recurring,
    monthly_fee: recurring ? lineAmount({ ...item, quantity: 1 }) : 0,
    billed_months: [],
    spend: [],
  }
}

const defaultMachine = (db, p) => {
  const kind = p.category_id === 3 ? 'large' : p.key === 'bags' || p.key === 'boxes' ? 'offset' : ['cards', 'spotcards', 'stickers'].includes(p.key) ? 'digital' : 'offset'
  return db.machines.find((m) => m.kind === kind)?.id ?? db.machines[0].id
}
const STAGE_DEPARTMENT = { design: 3, proof: 3, print: 4, finish: 5, ready: 8, delivered: 8 }
const defaultAssignee = (db, stage) => {
  const team = db.employees.filter((e) => e.department_id === STAGE_DEPARTMENT[stage] && e.status === 'active')
  return team.length ? team[(db.workOrders.length + stage.length) % team.length].id : null
}

export function invoiceOrder(db, order, { userId, date = todayIso() } = {}) {
  const customer = db.customers.find((c) => c.id === order.customer_id)
  const inv = issueInvoice(db, { customer, items: order.items, issue_date: date, channel: order.channel, userId, order_id: order.id })
  Object.assign(order, { status: 'invoiced', invoice_id: inv.id })
  return inv
}

/* Production ------------------------------------------------------------------ */

// What a work order needs from the material stores, by the product's recipe.
export function materialsFor(db, wo) {
  const p = product(db, wo.product_id)
  const { per = 1, items = [] } = p.bom ?? {}
  return items.map(([key, perUnit]) => {
    const m = db.products.find((x) => x.key === key)
    return { product: m, quantity: Math.max(1, Math.ceil((wo.quantity / per) * perUnit)) }
  })
}

// Materials a work order needs and the stores don't have.
export function shortages(db, wo) {
  return materialsFor(db, wo)
    .map(({ product: m, quantity }) => ({ product: m, quantity, available: onHand(db, m) }))
    .filter((x) => x.available < x.quantity)
}

// Moving into «طباعة» draws the materials: the press floor first, then the main store.
// Short of any material, the order stays where it is.
export function advanceWorkOrder(db, wo, { userId, date = todayIso() } = {}) {
  const next = STAGES[STAGES.indexOf(wo.stage) + 1]
  if (!next) return wo
  if (next === 'print' && !wo.materials_issued) {
    const short = shortages(db, wo)
    if (short.length) throw Object.assign(new Error('shortage'), { shortages: short })
    for (const { product: m, quantity } of materialsFor(db, wo)) {
      let need = quantity
      for (const w of holdsWarehouses(db, m).toSorted((a, b) => (a.code === 'WH-PRS' ? -1 : b.code === 'WH-PRS' ? 1 : 0))) {
        const take = Math.min(need, db.stock[m.id][w.id])
        if (take <= 0) continue
        moveStock(db, { type: 'out', product: m, quantity: take, from: w.id, note: `صرف لأمر الشغل ${wo.number}`, userId, date })
        need -= take
        if (!need) break
      }
      const value = round2(quantity * m.cost_price)
      post(db, {
        date,
        description: `صرف ${m.name} لأمر الشغل ${wo.number}`,
        source: { type: 'work_order', id: wo.id },
        lines: [{ account: '5101', debit: value }, { account: '1106', credit: value }],
        created_by: userId,
      })
    }
    wo.materials_issued = true
  }
  wo.stage = next
  wo.assignee_id = defaultAssignee(db, next) ?? wo.assignee_id
  wo.history.push({ stage: next, at: new Date().toISOString(), user_id: userId })
  return wo
}

/* Returns --------------------------------------------------------------------- */

// A credit note against an invoice: revenue and VAT come back, ready goods return to stock.
export function postReturn(db, inv, { items, reason = '', userId, date = todayIso() }) {
  const lines = items.map((it) => {
    const src = inv.items.find((x) => x.product_id === Number(it.product_id))
    return { ...src, quantity: Number(it.quantity) }
  })
  const totals = documentTotals(lines)
  const customer = db.customers.find((c) => c.id === inv.customer_id)
  const ret = {
    id: nextId(db.returns),
    number: docNumber(db, 'CN', date, 4),
    invoice_id: inv.id,
    customer_id: inv.customer_id,
    date,
    items: lines,
    ...totals,
    reason,
    created_by: userId,
  }
  db.returns.unshift(ret)
  inv.credited = round2((inv.credited ?? 0) + ret.total)
  post(db, {
    date,
    description: `مرتجع ${ret.number} على ${inv.number} — ${customer.name}`,
    source: { type: 'return', id: ret.id },
    lines: [
      { account: '4104', debit: totals.subtotal },
      { account: '2103', debit: totals.tax },
      { account: '1105', credit: totals.total },
    ],
    created_by: userId,
  })
  for (const it of lines) {
    const p = product(db, it.product_id)
    if (p.type !== 'stocked') continue
    const to = holdsWarehouses(db, p)[customer.type === 'individual' ? 1 : 0] ?? holdsWarehouses(db, p)[0]
    moveStock(db, { type: 'in', product: p, quantity: it.quantity, to: to.id, note: `مرتجع ${ret.number}`, userId, date })
    const cost = round2(it.quantity * p.cost_price)
    post(db, {
      date,
      description: `رجوع بضاعة المرتجع ${ret.number}`,
      source: { type: 'return', id: ret.id },
      lines: [{ account: '1107', debit: cost }, { account: '5102', credit: cost }],
      created_by: userId,
    })
  }
  return ret
}

// How much of each line is still returnable.
export function returnable(db, inv) {
  const back = new Map()
  for (const r of db.returns.filter((x) => x.invoice_id === inv.id)) for (const it of r.items) back.set(it.product_id, (back.get(it.product_id) ?? 0) + it.quantity)
  return inv.items.map((it) => ({ ...it, returned: back.get(it.product_id) ?? 0, left: it.quantity - (back.get(it.product_id) ?? 0) }))
}

/* Website ---------------------------------------------------------------------- */

export function deliverWebOrder(db, web, { userId, date = todayIso() } = {}) {
  const customer = db.customers.find((c) => c.id === web.customer_id)
  const order = web.order_id ? db.orders.find((o) => o.id === web.order_id) : null
  const inv = order ? invoiceOrder(db, order, { userId, date }) : issueInvoice(db, { customer, items: web.items, issue_date: date, channel: 'web', userId })
  web.invoice_id = inv.id
  web.status = 'delivered'
  web.delivered_at = new Date().toISOString()
  if (web.payment !== 'cod' && web.paid) recordPayment(db, inv, { amount: inv.total, account: '1104', userId, date })
  return inv
}

export function payVendor(db, vendor, { amount, account = '1102', userId, date = todayIso() }) {
  vendor.paid = round2(vendor.paid + amount)
  const payout = { id: nextId(db.vendorPayouts), vendor_id: vendor.id, date, amount, account }
  db.vendorPayouts.unshift(payout)
  post(db, {
    date,
    description: `صرف مستحقات البائع ${vendor.name}`,
    source: { type: 'vendor_payout', id: payout.id },
    lines: [{ account: '2102', debit: amount }, { account, credit: amount }],
    created_by: userId,
  })
  return payout
}

/* Purchasing --------------------------------------------------------------------- */

export function createPurchaseOrder(db, { supplier, items, date = todayIso(), expected_days = 5, status = 'draft', userId }) {
  const lines = items.map((it) => ({ product_id: Number(it.product_id), description: product(db, it.product_id).name, quantity: Number(it.quantity), unit_price: Number(it.unit_price), received: 0 }))
  const po = {
    id: nextId(db.purchaseOrders),
    number: docNumber(db, 'PO', date, 4),
    supplier_id: supplier.id,
    date,
    expected_date: isoDate(daysFrom(expected_days, new Date(`${date}T00:00:00`))),
    items: lines,
    ...documentTotals(lines),
    status,
    bill_id: null,
    created_by: userId,
  }
  db.purchaseOrders.unshift(po)
  return po
}

// Goods in at cost, against purchases to be settled until the supplier's bill arrives.
export function receivePurchase(db, po, { lines, userId, date = todayIso() }) {
  for (const { product_id, quantity } of lines) {
    const qty = Number(quantity)
    if (!qty) continue
    const it = po.items.find((x) => x.product_id === Number(product_id))
    const p = product(db, product_id)
    const to = holdsWarehouses(db, p).find((w) => w.code !== 'WH-PRS' && w.code !== 'WH-NSR') ?? holdsWarehouses(db, p)[0]
    moveStock(db, { type: 'in', product: p, quantity: qty, to: to.id, note: `استلام ${po.number}`, userId, date })
    const value = round2(qty * it.unit_price)
    post(db, {
      date,
      description: `استلام ${po.number} — ${p.name}`,
      source: { type: 'purchase_receipt', id: po.id },
      lines: [{ account: stockAccount(p), debit: value }, { account: '2105', credit: value }],
      created_by: userId,
    })
    it.received += qty
  }
  po.status = po.items.every((it) => it.received >= it.quantity) ? 'received' : 'partial'
  return po
}

export function billPurchase(db, po, { userId, date = todayIso() }) {
  const supplier = db.suppliers.find((s) => s.id === po.supplier_id)
  const lines = po.items.filter((it) => it.received > 0).map((it) => ({ ...it, quantity: it.received }))
  const totals = documentTotals(lines)
  const bill = {
    id: nextId(db.bills),
    number: docNumber(db, 'BILL', date),
    supplier_id: supplier.id,
    po_id: po.id,
    date,
    due_date: isoDate(daysFrom(supplier.payment_terms, new Date(`${date}T00:00:00`))),
    items: lines.map(({ product_id, description, quantity, unit_price }) => ({ product_id, description, quantity, unit_price })),
    ...totals,
    paid: 0,
  }
  db.bills.unshift(bill)
  post(db, {
    date,
    description: `فاتورة مورد ${bill.number} — ${supplier.name} (${po.number})`,
    source: { type: 'bill', id: bill.id },
    lines: [
      { account: '2105', debit: totals.subtotal },
      { account: '1108', debit: totals.tax },
      { account: '2101', credit: totals.total },
    ],
    created_by: userId,
  })
  Object.assign(po, { status: 'billed', bill_id: bill.id })
  return bill
}

export function payBill(db, bill, { amount, account, userId, date = todayIso() }) {
  const supplier = db.suppliers.find((s) => s.id === bill.supplier_id)
  const payment = { id: nextId(db.billPayments), bill_id: bill.id, date, amount, account }
  db.billPayments.push(payment)
  bill.paid = round2(bill.paid + amount)
  post(db, {
    date,
    description: `سداد ${bill.number} للمورد ${supplier.name}`,
    source: { type: 'bill_payment', id: payment.id },
    lines: [{ account: '2101', debit: amount }, { account, credit: amount }],
    created_by: userId,
  })
  return payment
}

/* Treasury ------------------------------------------------------------------------ */

export function transferFunds(db, { from, to, amount, note = '', userId, date = todayIso() }) {
  return post(db, {
    date,
    description: note || 'تحويل بين الحسابات',
    source: { type: 'transfer' },
    lines: [{ account: to, debit: amount }, { account: from, credit: amount }],
    created_by: userId,
  })
}

export function recordExpense(db, { account, amount, tax = 0, paid_from, description, userId, date = todayIso() }) {
  const record = { id: nextId(db.expenses), date, account, amount: round2(amount), tax: round2(tax), paid_from, description, user_id: userId }
  db.expenses.unshift(record)
  post(db, {
    date,
    description,
    source: { type: 'expense', id: record.id },
    lines: [{ account, debit: record.amount }, { account: '1108', debit: record.tax }, { account: paid_from, credit: round2(record.amount + record.tax) }],
    created_by: userId,
  })
  return record
}

// A receipt or payment that is not an invoice or a bill: other income, a refund, a deposit.
export function recordVoucher(db, { type, account, counter, amount, description, userId, date = todayIso() }) {
  const lines =
    type === 'receipt'
      ? [{ account, debit: amount }, { account: counter, credit: amount }]
      : [{ account: counter, debit: amount }, { account, credit: amount }]
  return post(db, { date, description, source: { type: 'voucher' }, lines, created_by: userId })
}

export function giveAdvance(db, employee, { amount, account = '1101', userId, date = todayIso() }) {
  employee.advance = round2((employee.advance ?? 0) + amount)
  return post(db, {
    date,
    description: `سلفة للموظف ${employee.name}`,
    source: { type: 'advance', employee_id: employee.id },
    lines: [{ account: '1109', debit: amount }, { account, credit: amount }],
    created_by: userId,
  })
}

/* Stock count ------------------------------------------------------------------------ */

export function openCount(db, { warehouse, userId, date = todayIso() }) {
  const lines = db.products
    .filter((p) => p.type === warehouse.holds && p.status !== 'archived')
    .map((p) => ({ product_id: p.id, system: db.stock[p.id]?.[warehouse.id] ?? 0, counted: null }))
  const count = { id: nextId(db.stockCounts), number: docNumber(db, 'CNT', date, 4), warehouse_id: warehouse.id, date, status: 'counting', lines, created_by: userId }
  db.stockCounts.unshift(count)
  return count
}

// Approving a count books every difference as a signed adjustment in that warehouse.
export function approveCount(db, count, { userId, postAdjustment }) {
  for (const l of count.lines) {
    if (l.counted == null) continue
    const current = db.stock[l.product_id]?.[count.warehouse_id] ?? 0
    const diff = l.counted - current
    if (diff) postAdjustment({ product: product(db, l.product_id), warehouse_id: count.warehouse_id, quantity: diff, note: `جرد ${count.number}` })
  }
  Object.assign(count, { status: 'approved', approved_at: new Date().toISOString(), approved_by: userId })
  return count
}

/* Payroll ------------------------------------------------------------------------------ */

const ALLOWANCE = { 1: 0.15, 2: 0.12, 3: 0.1, 4: 0.1, 5: 0.08, 6: 0.1, 7: 0.1, 8: 0.08, 9: 0.1 }
export const LATE_FINE = 75

// One employee's slip for a month: basic + allowances − absence and lateness − advances = net.
export function payslip(e, { absent = 0, late = 0 } = {}) {
  const basic = e.salary
  const allowances = Math.round((basic * (ALLOWANCE[e.department_id] ?? 0.1)) / 50) * 50
  const absence = round2((basic / 30) * absent)
  const lateness = late * LATE_FINE
  const advance = e.advance ?? 0
  const gross = round2(basic + allowances - absence - lateness)
  return { employee_id: e.id, basic, allowances, absent_days: absent, absence, late_count: late, lateness, advance, gross, net: round2(gross - advance) }
}

export function approvePayroll(db, run, { userId, date = todayIso() }) {
  const gross = round2(run.slips.reduce((s, x) => s + x.gross, 0))
  const advances = round2(run.slips.reduce((s, x) => s + x.advance, 0))
  Object.assign(run, { status: 'approved', gross, deductions: advances, net: round2(gross - advances), approved_on: date, employees_count: run.slips.length })
  post(db, {
    date,
    description: `استحقاق رواتب ${run.month}`,
    source: { type: 'payroll', month: run.month },
    lines: [{ account: '5201', debit: gross }, { account: '1109', credit: advances }, { account: '2104', credit: run.net }],
    created_by: userId,
  })
  for (const s of run.slips) {
    const e = db.employees.find((x) => x.id === s.employee_id)
    if (e) e.advance = round2((e.advance ?? 0) - s.advance)
  }
  return run
}

export function payPayroll(db, run, { account = '1102', userId, date = todayIso() }) {
  Object.assign(run, { status: 'paid', paid_on: date, paid_from: account })
  return post(db, {
    date,
    description: `صرف رواتب ${run.month}`,
    source: { type: 'payroll_payment', month: run.month },
    lines: [{ account: '2104', debit: run.net }, { account, credit: run.net }],
    created_by: userId,
  })
}

export { onHand }
