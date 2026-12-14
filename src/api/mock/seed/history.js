// A year of Mercado's business, played day by day. Every event moves stock
// and posts a balanced journal entry, so the ledger, the stock on hand and the
// invoices always agree. (Ruling: this file replaces the plan's seed/sales.js —
// it also covers purchases, expenses and payroll.)
import { r, NOW, HISTORY_DAYS, daysAgo, daysFrom, isoDate, isoDateTime } from './context'
import { productByKey } from './catalog'
import { supplierFor } from './parties'
import { post, docNumber } from './post'
import { documentTotals, lineAmount, VAT_RATE } from '../../../domain/documents'
import { round2 } from '../../../domain/money'

const STOREKEEPER = 5
const PRODUCTION = 4
const ACCOUNTANT = 2

export function simulate(db) {
  const { products, warehouses, customers, employees } = db
  const bal = new Map()
  const book = (entry) => {
    const e = post(db, entry)
    for (const l of e.lines) bal.set(l.account, round2((bal.get(l.account) ?? 0) + l.debit - l.credit))
    return e
  }
  const funds = (code) => bal.get(code) ?? 0
  const payFrom = (preferred, amount) => (funds(preferred) >= amount ? preferred : '1102')

  const materialWh = warehouses.filter((w) => w.holds === 'material').map((w) => w.id)
  const stockedWh = warehouses.filter((w) => w.holds === 'stocked').map((w) => w.id)
  const stockOf = (p, wid) => db.stock[p.id][wid]
  const onHand = (p) => Object.values(db.stock[p.id]).reduce((s, q) => s + q, 0)
  const inventoryAccount = (p) => (p.type === 'material' ? '1106' : '1107')

  const at = (date, hour = r.int(9, 18)) => isoDateTime(new Date(date.getTime() + hour * 3_600_000 + r.int(0, 59) * 60_000))
  function move(date, { type, product, quantity, from = null, to = null, note, user = STOREKEEPER }) {
    if (from) db.stock[product.id][from] -= quantity
    if (to) db.stock[product.id][to] += quantity
    db.movements.push({
      id: db.movements.length + 1,
      reference: docNumber(db, 'STK', isoDate(date), 4),
      type,
      product_id: product.id,
      quantity,
      from_warehouse_id: from,
      to_warehouse_id: to,
      user_id: user,
      note,
      created_at: at(date),
    })
  }

  /* Opening balances ------------------------------------------------------ */
  const start = daysAgo(HISTORY_DAYS)
  let openingStock = { '1106': 0, '1107': 0 }
  for (const p of products) {
    if (p.type !== 'material' && p.type !== 'stocked') continue
    const [a, b] = p.type === 'material' ? materialWh : stockedWh
    db.stock[p.id] = Object.fromEntries(warehouses.filter((w) => w.holds === p.type).map((w) => [w.id, 0]))
    const main = Math.round(p.reorder_level * (2.2 + r.next() * 0.8))
    const side = Math.round(p.reorder_level * (p.type === 'material' ? 0.4 : 0.5))
    move(start, { type: 'in', product: p, quantity: main, to: a, note: 'رصيد أول المدة' })
    move(start, { type: 'in', product: p, quantity: side, to: b, note: 'رصيد أول المدة' })
    openingStock[inventoryAccount(p)] += (main + side) * p.cost_price
  }
  const opening = { '1101': 250_000, '1102': 3_200_000, '1103': 1_100_000, '1201': 4_800_000, '1202': 1_250_000, '1203': 640_000, ...openingStock }
  book({
    date: isoDate(start),
    description: 'قيد الأرصدة الافتتاحية',
    source: { type: 'opening' },
    lines: [
      ...Object.entries(opening).map(([account, debit]) => ({ account, debit })),
      { account: '3101', credit: Object.values(opening).reduce((s, v) => s + v, 0) },
    ],
  })

  /* Buying ------------------------------------------------------------------ */
  const supplierPayments = new Map() // iso date → [{ amount, supplier }]
  function purchase(date, p, quantity) {
    const supplier = supplierFor(p.key)
    const wid = p.type === 'material' ? materialWh[0] : stockedWh[0]
    move(date, { type: 'in', product: p, quantity, to: wid, note: `استلام من ${supplier.name}` })
    const net = round2(quantity * p.cost_price)
    const tax = round2(net * VAT_RATE)
    const bill = {
      id: db.bills.length + 1,
      number: docNumber(db, 'BILL', isoDate(date)),
      supplier_id: supplier.id,
      date: isoDate(date),
      due_date: isoDate(daysFrom(supplier.payment_terms, date)),
      items: [{ product_id: p.id, description: p.name, quantity, unit_price: p.cost_price }],
      subtotal: net,
      tax,
      total: round2(net + tax),
      paid: 0,
    }
    db.bills.push(bill)
    book({
      date: isoDate(date),
      description: `فاتورة مورد ${bill.number}، ${supplier.name} (${p.name})`,
      source: { type: 'bill', id: bill.id },
      lines: [
        { account: inventoryAccount(p), debit: net },
        { account: '1108', debit: tax },
        { account: '2101', credit: net + tax },
      ],
    })
    const due = isoDate(daysFrom(supplier.payment_terms, date))
    if (!supplierPayments.has(due)) supplierPayments.set(due, [])
    supplierPayments.get(due).push({ amount: round2(net + tax), supplier, bill })
  }
  const restockLevel = (p) => Math.round(p.reorder_level * 2)

  /* Selling ----------------------------------------------------------------- */
  const sellable = products.filter((p) => p.status === 'active' && p.type !== 'material')
  const byType = (t) => sellable.filter((p) => p.type === t)
  const printed = byType('printed')
  const services = byType('service')
  const stocked = byType('stocked')
  const personalPrint = printed.filter((p) => ['cards', 'flyers', 'stickers', 'rollup', 'banner', 'notebook', 'poster'].includes(p.key))
  const personalServices = services.filter((p) => ['logo', 'photo'].includes(p.key))
  const companies = customers.filter((c) => c.type === 'company')
  const individuals = customers.filter((c) => c.type === 'individual')
  const pickCompany = () => companies[Math.floor(r.next() ** 1.7 * companies.length)]

  function pickProduct(customer) {
    const roll = r.next()
    if (customer.type === 'individual') return roll < 0.66 ? r.pick(personalPrint) : roll < 0.92 ? r.pick(stocked) : r.pick(personalServices)
    return roll < 0.55 ? r.pick(printed) : roll < 0.73 ? r.pick(stocked) : r.pick(services)
  }
  function quantityFor(p, customer) {
    const personal = customer.type === 'individual'
    if (p.type === 'stocked') return p.min_qty * (personal ? r.int(1, 2) : r.int(2, 16))
    if (p.type === 'printed' && personal) return p.presets[r.int(0, 1)]
    return r.pick(p.presets)
  }

  const pendingMaterial = new Map() // product id → fraction not yet drawn from the press floor
  const customerPayments = new Map() // iso date → [{ invoice, amount, account }]
  const schedulePayment = (iso, payment) => {
    if (!customerPayments.has(iso)) customerPayments.set(iso, [])
    customerPayments.get(iso).push(payment)
  }

  function takeStocked(date, p, quantity, personal, note) {
    if (onHand(p) < quantity) purchase(date, p, Math.max(restockLevel(p), quantity))
    const order = personal ? [...stockedWh].reverse() : stockedWh
    let need = quantity
    for (const wid of order) {
      const take = Math.min(need, stockOf(p, wid))
      if (take <= 0) continue
      move(date, { type: 'out', product: p, quantity: take, from: wid, note })
      need -= take
      if (!need) break
    }
  }

  function receive(date, invoice, amount, account) {
    db.payments.push({ id: db.payments.length + 1, invoice_id: invoice.id, date: isoDate(date), amount, account })
    invoice.paid = round2(invoice.paid + amount)
    book({
      date: isoDate(date),
      description: `تحصيل ${invoice.number}`,
      source: { type: 'payment', id: db.payments.length },
      lines: [{ account, debit: amount }, { account: '1105', credit: amount }],
    })
  }

  function makeInvoice(date, dayIndex) {
    const company = r.chance(0.7)
    const customer = company ? pickCompany() : r.pick(individuals)
    const count = company ? r.int(1, 3) : r.int(1, 2)
    const chosen = new Set()
    const items = []
    for (let n = 0; n < count; n++) {
      const p = pickProduct(customer)
      if (chosen.has(p.id)) continue
      chosen.add(p.id)
      items.push({
        product_id: p.id,
        description: p.name,
        quantity: quantityFor(p, customer),
        unit_price: customer.type === 'company' ? p.b2b_price : p.sale_price,
        line: p.line,
      })
    }
    const { subtotal, tax, total } = documentTotals(items)
    const terms = customer.type === 'company' ? customer.payment_terms : 0
    const draft = dayIndex >= HISTORY_DAYS - 2 && r.chance(0.3)
    const issue = isoDate(date)
    const invoice = {
      id: db.invoices.length + 1,
      number: docNumber(db, 'INV', issue),
      customer_id: customer.id,
      issue_date: issue,
      due_date: isoDate(daysFrom(terms, date)),
      items,
      subtotal,
      tax,
      total,
      paid: 0,
      is_draft: draft,
      channel: 'direct',
      created_at: at(date),
    }
    db.invoices.push(invoice)
    if (draft) return

    const byLine = (line) => round2(items.filter((it) => it.line === line).reduce((s, it) => s + lineAmount(it), 0))
    book({
      date: issue,
      description: `فاتورة ${invoice.number}، ${customer.name}`,
      source: { type: 'invoice', id: invoice.id },
      lines: [
        { account: '1105', debit: total },
        { account: '4101', credit: byLine('print') },
        { account: '4102', credit: byLine('ads') },
        { account: '2103', credit: tax },
      ],
    })

    for (const it of items) {
      const p = products.find((x) => x.id === it.product_id)
      if (p.type === 'stocked') {
        takeStocked(date, p, it.quantity, customer.type === 'individual', `صرف للفاتورة ${invoice.number}`)
        book({
          date: issue,
          description: `تكلفة بضاعة الفاتورة ${invoice.number}`,
          source: { type: 'cogs', id: invoice.id },
          lines: [{ account: '5102', debit: it.quantity * p.cost_price }, { account: '1107', credit: it.quantity * p.cost_price }],
        })
      } else if (p.type === 'printed') {
        for (const [key, qty] of p.bom.items) {
          const m = productByKey[key]
          pendingMaterial.set(m.id, (pendingMaterial.get(m.id) ?? 0) + (it.quantity / p.bom.per) * qty)
        }
      } else if (p.media_share) {
        const spend = round2(lineAmount(it) * p.media_share)
        book({
          date: issue,
          description: `ميزانية إعلانات ممولة، ${invoice.number}`,
          source: { type: 'media', id: invoice.id },
          lines: [{ account: '5103', debit: spend }, { account: payFrom('1103', spend), credit: spend }],
        })
      }
    }

    if (customer.type === 'individual') {
      receive(date, invoice, total, r.chance(0.55) ? '1101' : '1104')
      return
    }
    const due = daysFrom(terms, date)
    const account = r.pick(['1102', '1102', '1103', '1101'])
    const roll = r.next()
    if (roll < 0.03) return // never paid: stays overdue
    if (roll < 0.15) {
      const first = round2(total / 2)
      schedulePayment(isoDate(daysFrom(r.int(-3, 20), due)), { invoice, amount: first, account })
      schedulePayment(isoDate(daysFrom(r.int(25, 60), due)), { invoice, amount: round2(total - first), account })
    } else {
      schedulePayment(isoDate(daysFrom(r.int(-8, 25), due)), { invoice, amount: total, account })
    }
  }

  /* Day by day ---------------------------------------------------------------- */
  const materials = products.filter((p) => p.type === 'material')
  for (let i = 1; i <= HISTORY_DAYS; i++) {
    const date = daysAgo(HISTORY_DAYS - i)
    const iso = isoDate(date)
    const dow = date.getDay() // 5 = Friday, 6 = Saturday

    if (dow !== 5) {
      const base = dow === 6 ? 2.5 : 4.6
      const growth = 0.85 + (0.3 * i) / HISTORY_DAYS
      const n = Math.max(0, Math.round(base * growth + r.int(-2, 2)))
      for (let k = 0; k < n; k++) makeInvoice(date, i)
    }

    for (const pay of customerPayments.get(iso) ?? []) {
      const amount = Math.min(pay.amount, round2(pay.invoice.total - pay.invoice.paid))
      if (amount > 0) receive(date, pay.invoice, amount, pay.account)
    }
    for (const pay of supplierPayments.get(iso) ?? []) {
      const payment = { id: db.billPayments.length + 1, bill_id: pay.bill.id, date: iso, amount: pay.amount, account: '1102' }
      db.billPayments.push(payment)
      pay.bill.paid = round2(pay.bill.paid + pay.amount)
      book({
        date: iso,
        description: `سداد ${pay.bill.number} للمورد ${pay.supplier.name}`,
        source: { type: 'bill_payment', id: payment.id },
        lines: [{ account: '2101', debit: pay.amount }, { account: '1102', credit: pay.amount }],
      })
    }

    // The press floor draws whole units of each material it used today.
    for (const m of materials) {
      const pending = pendingMaterial.get(m.id) ?? 0
      const units = Math.floor(pending)
      if (!units) continue
      const [store, press] = materialWh
      if (stockOf(m, press) < units) {
        const want = Math.max(units, Math.round(m.reorder_level * 0.5)) - stockOf(m, press)
        if (stockOf(m, store) < want) purchase(date, m, Math.max(restockLevel(m), want))
        move(date, { type: 'transfer', product: m, quantity: want, from: store, to: press, note: 'تحويل للمطبعة' })
      }
      move(date, { type: 'out', product: m, quantity: units, from: press, note: 'استهلاك خامات أوامر الشغل', user: PRODUCTION })
      book({
        date: iso,
        description: `صرف ${m.name} للإنتاج`,
        source: { type: 'consumption', product_id: m.id },
        lines: [{ account: '5101', debit: units * m.cost_price }, { account: '1106', credit: units * m.cost_price }],
      })
      pendingMaterial.set(m.id, pending - units)
      if (onHand(m) <= m.reorder_level) purchase(date, m, restockLevel(m))
    }
    for (const p of stocked) {
      if (onHand(p) <= p.reorder_level) purchase(date, p, restockLevel(p))
      const [store, showroom] = stockedWh
      if (stockOf(p, showroom) < p.reorder_level * 0.15 && stockOf(p, store) > p.reorder_level * 0.3) {
        move(date, { type: 'transfer', product: p, quantity: Math.round(p.reorder_level * 0.3), from: store, to: showroom, note: 'تحويل للمعرض' })
      }
    }

    // Sundays: settle Paymob to the bank and bank the spare cash.
    if (dow === 0) {
      const online = funds('1104')
      if (online > 0) {
        const fee = round2(online * 0.025)
        book({
          date: iso,
          description: 'تسوية تحصيلات Paymob',
          source: { type: 'settlement' },
          lines: [{ account: '1102', debit: online - fee }, { account: '5207', debit: fee }, { account: '1104', credit: online }],
        })
      }
      if (funds('1101') > 150_000) {
        const amount = round2(funds('1101') - 60_000)
        book({ date: iso, description: 'إيداع نقدية بالبنك الأهلي', source: { type: 'deposit' }, lines: [{ account: '1102', debit: amount }, { account: '1101', credit: amount }] })
      }
    }

    const dom = date.getDate()
    if (dom === 5) {
      const month = new Intl.DateTimeFormat('ar-EG', { month: 'long' }).format(date)
      const expense = (account, amount, description, from) => {
        const record = { id: db.expenses.length + 1, date: iso, account, amount, description, paid_from: payFrom(from, amount), user_id: ACCOUNTANT }
        db.expenses.push(record)
        book({ date: iso, description, source: { type: 'expense', id: record.id }, created_by: ACCOUNTANT, lines: [{ account, debit: amount }, { account: record.paid_from, credit: amount }] })
      }
      expense('5202', 93_000, `إيجار المطبعة والمعرض عن ${month}`, '1102')
      expense('5203', r.int(18, 27) * 1000, `كهرباء ومياه المطبعة عن ${month}`, '1102')
      expense('5204', r.int(5, 22) * 1000, r.pick(['صيانة ماكينة الأوفست', 'قطع غيار ماكينة الديجيتال', 'صيانة ماكينة القص']), '1101')
      expense('5205', r.int(8, 14) * 1000, `بنزين وصيانة سيارات التوصيل عن ${month}`, '1101')
      expense('5206', r.int(10, 24) * 1000, `إعلانات ميركادو على السوشيال عن ${month}`, '1103')
      expense('5209', r.int(3, 9) * 1000, 'مصروفات نثرية', '1101')
    }
    if (dom === 25 || dom === 26) {
      const staff = employees.filter((e) => e.status !== 'terminated' && e.hire_date <= iso)
      const payroll = staff.reduce((s, e) => s + e.salary, 0)
      const month = new Intl.DateTimeFormat('ar-EG', { month: 'long' }).format(date)
      const key = iso.slice(0, 7)
      if (dom === 25) {
        db.payrollRuns.push({ month: key, employees_count: staff.length, gross: payroll, deductions: 0, net: payroll, status: 'approved', approved_on: iso, paid_on: null })
        book({ date: iso, description: `استحقاق رواتب ${month}`, source: { type: 'payroll', month: key }, created_by: ACCOUNTANT, lines: [{ account: '5201', debit: payroll }, { account: '2104', credit: payroll }] })
      } else {
        const owed = -funds('2104')
        const run = db.payrollRuns.find((x) => x.month === key)
        if (run && owed > 0) Object.assign(run, { status: 'paid', paid_on: iso, paid_from: '1102' })
        if (owed > 0) book({ date: iso, description: `صرف رواتب ${month}`, source: { type: 'payroll_payment', month: key }, created_by: ACCOUNTANT, lines: [{ account: '2104', debit: owed }, { account: '1102', credit: owed }] })
      }
    }
  }

  /* A few items run low at the end, so alerts have something to say ------------ */
  const today = NOW
  const drain = (key, target, note, expenseAccount) => {
    const p = productByKey[key]
    for (const wid of Object.keys(db.stock[p.id]).map(Number).reverse()) {
      const extra = onHand(p) - target
      if (extra <= 0) break
      const take = Math.min(extra, stockOf(p, wid))
      if (take <= 0) continue
      move(today, { type: 'out', product: p, quantity: take, from: wid, note, user: p.type === 'material' ? PRODUCTION : STOREKEEPER })
      book({
        date: isoDate(today),
        description: `${note}، ${p.name}`,
        source: { type: 'consumption', product_id: p.id },
        lines: [{ account: expenseAccount, debit: take * p.cost_price }, { account: inventoryAccount(p), credit: take * p.cost_price }],
      })
    }
  }
  drain('paper300', Math.floor(productByKey.paper300.reorder_level * 0.45), 'صرف لطلبية كتالوجات كبيرة', '5101')
  drain('vinyl', Math.floor(productByKey.vinyl.reorder_level * 0.6), 'صرف لطلبية لافتات فروع', '5101')
  drain('lamination', 0, 'صرف لطلبية علب منتجات', '5101')
  drain('mug', Math.floor(productByKey.mug.reorder_level * 0.4), 'صرف عينات لمعرض تجاري', '5206')

  // Two entries the accountant is still working on.
  for (const [description, account, amount] of [
    ['تسوية تأمين سيارات التوصيل المدفوع مقدمًا', '5209', 12_600],
    ['إثبات عمولة مندوبي المبيعات عن الشهر الحالي', '5201', 18_400],
  ]) {
    post(db, { date: isoDate(today), description, source: null, status: 'draft', created_by: ACCOUNTANT, lines: [{ account, debit: amount }, { account: '1102', credit: amount }] })
  }

  db.invoices.reverse()
  db.movements.reverse()
}
