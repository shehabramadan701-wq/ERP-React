// Treasury, vouchers, expenses, stock counts and payroll.
import { route } from '../router'
import { db } from '../seed/db'
import { ok, created, notFound, validate, required, invalid, min } from '../http'
import { paginate, sortBy, matchesSearch } from '../paginate'
import { find, journalResource } from '../resources'
import { authorize, currentUser } from './auth'
import { transferFunds, recordExpense, recordVoucher, giveAdvance, openCount, approveCount, payslip, approvePayroll, payPayroll } from '../flows'
import { moveStock, postMovement } from '../operations'
import { CASH_ACCOUNTS } from '../seed/chart'
import { balances, signedBalance } from '../../../domain/ledger'
import { round2 } from '../../../domain/money'
import { isoDate, today } from '../seed/random'

const todayIso = () => isoDate(today())
const accountName = (code) => db.accounts.find((a) => a.code === code)?.name ?? code
const cashRule = (label) => [required(label), (v) => (CASH_ACCOUNTS.includes(v) ? null : 'اختر خزينة أو بنك.')]
const leafAccount = (types) => (v) => {
  const a = db.accounts.find((x) => x.code === v)
  if (!a || a.code.length < 4) return 'اختر حسابًا فرعيًا.'
  return types.includes(a.type) ? null : 'الحساب ده مش من النوع المناسب.'
}

/* Treasury ------------------------------------------------------------------------ */

// Every cash and bank account: balance, the month's ins and outs, a 30-day trail.
route('GET', '/treasury', () => {
  const now = balances(db.journal)
  const monthStart = todayIso().slice(0, 8) + '01'
  const days = Array.from({ length: 30 }, (_, i) => isoDate(new Date(today().getTime() - (29 - i) * 86_400_000)))
  const data = CASH_ACCOUNTS.map((code) => {
    let inflow = 0
    let outflow = 0
    const daily = new Map()
    for (const j of db.journal) {
      if (j.status !== 'posted') continue
      for (const l of j.lines) {
        if (l.account !== code) continue
        if (j.date >= monthStart) {
          inflow += l.debit ?? 0
          outflow += l.credit ?? 0
        }
        daily.set(j.date, (daily.get(j.date) ?? 0) + (l.debit ?? 0) - (l.credit ?? 0))
      }
    }
    let running = signedBalance('asset', now.get(code) ?? 0)
    const trail = []
    for (const d of days.toReversed()) {
      trail.unshift(round2(running))
      running -= daily.get(d) ?? 0
    }
    return { code, name: accountName(code), balance: signedBalance('asset', now.get(code) ?? 0), month_in: round2(inflow), month_out: round2(outflow), trail }
  })
  const recent = db.journal
    .filter((j) => j.status === 'posted' && j.lines.some((l) => CASH_ACCOUNTS.includes(l.account)))
    .slice(0, 12)
    .map((j) => journalResource(j))
  return ok({ data: { accounts: data, total: round2(data.reduce((s, a) => s + a.balance, 0)), recent } })
})

route('POST', '/treasury/transfers', ({ body }) => {
  authorize('accounting', 'create')
  validate(body, {
    from: cashRule('من حساب'),
    to: [...cashRule('إلى حساب'), (v, b) => (v === b.from ? 'اختر حسابًا مختلفًا.' : null)],
    amount: [required('المبلغ'), min(0.01, 'المبلغ'), (v, b) => {
      const have = signedBalance('asset', balances(db.journal).get(b.from) ?? 0)
      return Number(v) > have ? `رصيد ${accountName(b.from)} ${have} ج.م فقط.` : null
    }],
  })
  const j = transferFunds(db, { from: body.from, to: body.to, amount: round2(Number(body.amount)), note: body.note?.trim() || `تحويل من ${accountName(body.from)} إلى ${accountName(body.to)}`, userId: currentUser().id })
  return created({ data: journalResource(j) })
})

/* Vouchers: every receipt and payment, whatever made it ------------------------------ */

const VOUCHER_SOURCES = {
  payment: 'تحصيل فاتورة',
  bill_payment: 'سداد مورد',
  expense: 'مصروف',
  payroll_payment: 'رواتب',
  vendor_payout: 'مستحقات بائع',
  transfer: 'تحويل',
  voucher: 'سند يدوي',
  advance: 'سلفة',
  project_cost: 'تكلفة حملة',
}

route('GET', '/vouchers', ({ query }) => {
  const rows = []
  for (const j of db.journal) {
    if (j.status !== 'posted') continue
    const cash = j.lines.filter((l) => CASH_ACCOUNTS.includes(l.account))
    if (!cash.length) continue
    const kind = j.source?.type === 'transfer' ? 'transfer' : cash.some((l) => l.debit) ? 'receipt' : 'payment'
    const amount = round2(cash.reduce((s, l) => s + (kind === 'payment' ? l.credit ?? 0 : l.debit ?? 0), 0))
    rows.push({
      id: j.id,
      number: j.number,
      date: j.date,
      kind,
      source: VOUCHER_SOURCES[j.source?.type] ?? 'قيد',
      description: j.description,
      account: { code: cash[0].account, name: accountName(cash[0].account) },
      amount,
    })
  }
  const filtered = rows.filter((v) => matchesSearch(query.search, v.number, v.description) && (!query.kind || v.kind === query.kind) && (!query.account || v.account.code === query.account))
  return ok(paginate(sortBy(filtered, '-date'), query, '/api/vouchers'))
})

// A receipt or payment that is not an invoice or a bill: other income, a deposit, a refund.
route('POST', '/vouchers', ({ body }) => {
  authorize('accounting', 'create')
  validate(body, {
    type: [required('نوع السند'), (v) => (['receipt', 'payment'].includes(v) ? null : 'قبض أو صرف.')],
    account: cashRule('الخزينة أو البنك'),
    counter: [required('الحساب المقابل'), leafAccount(['asset', 'liability', 'equity', 'revenue', 'expense']), (v) => (CASH_ACCOUNTS.includes(v) ? 'للتحويل بين الخزائن استخدم «تحويل».' : null)],
    amount: [required('المبلغ'), min(0.01, 'المبلغ')],
    description: [required('البيان')],
  })
  const j = recordVoucher(db, { type: body.type, account: body.account, counter: body.counter, amount: round2(Number(body.amount)), description: body.description.trim(), userId: currentUser().id, date: body.date || todayIso() })
  return created({ data: journalResource(j) })
})

/* Expenses ------------------------------------------------------------------------- */

const expenseResource = (x) => ({ ...x, account_name: accountName(x.account), paid_from_name: accountName(x.paid_from), user: find(db.users, x.user_id)?.name ?? null, total: round2(x.amount + (x.tax ?? 0)) })

route('GET', '/expenses', ({ query }) => {
  const rows = db.expenses.map(expenseResource).filter((x) => matchesSearch(query.search, x.description, x.account_name) && (!query.account || x.account === query.account))
  const monthStart = todayIso().slice(0, 8) + '01'
  const byAccount = {}
  for (const x of db.expenses.filter((e) => e.date >= monthStart)) byAccount[x.account] = round2((byAccount[x.account] ?? 0) + x.amount)
  return ok({ ...paginate(sortBy(rows, '-date'), query, '/api/expenses'), month: Object.entries(byAccount).map(([code, amount]) => ({ code, name: accountName(code), amount })).sort((a, b) => b.amount - a.amount) })
})

route('POST', '/expenses', ({ body }) => {
  authorize('accounting', 'create')
  validate(body, {
    account: [required('بند المصروف'), leafAccount(['expense'])],
    amount: [required('المبلغ'), min(0.01, 'المبلغ')],
    tax: [min(0, 'الضريبة')],
    paid_from: cashRule('دفع من'),
    description: [required('البيان')],
  })
  const x = recordExpense(db, { account: body.account, amount: Number(body.amount), tax: Number(body.tax) || 0, paid_from: body.paid_from, description: body.description.trim(), userId: currentUser().id, date: body.date || todayIso() })
  return created({ data: expenseResource(x) })
})

/* Stock counts --------------------------------------------------------------------- */

function countResource(c, { withLines = false } = {}) {
  const w = find(db.warehouses, c.warehouse_id)
  const counted = c.lines.filter((l) => l.counted != null)
  const diffs = counted.filter((l) => l.counted !== l.system)
  const value = round2(diffs.reduce((s, l) => s + (l.counted - l.system) * (find(db.products, l.product_id)?.cost_price ?? 0), 0))
  return {
    id: c.id,
    number: c.number,
    warehouse: w ? { id: w.id, name: w.name, code: w.code } : null,
    date: c.date,
    status: c.status,
    lines_total: c.lines.length,
    lines_counted: counted.length,
    differences: diffs.length,
    difference_value: value,
    created_by: find(db.users, c.created_by)?.name ?? null,
    approved_by: c.approved_by ? find(db.users, c.approved_by)?.name ?? null : null,
    ...(withLines
      ? {
          lines: c.lines.map((l) => {
            const p = find(db.products, l.product_id)
            return { ...l, product: { id: p.id, name: p.name, sku: p.sku, unit: p.unit, cost_price: p.cost_price }, difference: l.counted == null ? null : l.counted - l.system }
          }),
        }
      : {}),
  }
}

route('GET', '/stock-counts', () => ok({ data: db.stockCounts.map((c) => countResource(c)) }))
route('GET', '/stock-counts/:id', ({ params }) => ok({ data: countResource(find(db.stockCounts, params.id) ?? notFound(), { withLines: true }) }))

route('POST', '/stock-counts', ({ body }) => {
  authorize('inventory', 'create')
  const w = find(db.warehouses, body.warehouse_id) ?? invalid({ warehouse_id: ['اختر المخزن.'] })
  if (db.stockCounts.some((c) => c.warehouse_id === w.id && c.status === 'counting')) invalid({ warehouse_id: [`في جرد مفتوح لـ ${w.name}. كمّله أو اعتمده الأول.`] })
  const c = openCount(db, { warehouse: w, userId: currentUser().id })
  return created({ data: countResource(c, { withLines: true }) })
})

// The counted quantities, sent as the storekeeper fills them in.
route('PUT', '/stock-counts/:id', ({ params, body }) => {
  authorize('inventory', 'update')
  const c = find(db.stockCounts, params.id) ?? notFound()
  if (c.status !== 'counting') invalid({ status: ['الجرد اتعتمد.'] })
  const errors = {}
  ;(body.lines ?? []).forEach((l, i) => {
    const line = c.lines.find((x) => x.product_id === Number(l.product_id))
    if (!line) return
    if (l.counted === '' || l.counted == null) line.counted = null
    else if (!(Number(l.counted) >= 0) || !Number.isInteger(Number(l.counted))) errors[`lines.${i}.counted`] = ['عدد صحيح من صفر وطالع.']
    else line.counted = Number(l.counted)
  })
  if (Object.keys(errors).length) invalid(errors)
  return ok({ data: countResource(c, { withLines: true }) })
})

// Approving books every difference as an adjustment (فروق جرد).
route('POST', '/stock-counts/:id/approve', ({ params }) => {
  const user = authorize('inventory', 'update')
  const c = find(db.stockCounts, params.id) ?? notFound()
  if (c.status !== 'counting') invalid({ status: ['الجرد اتعتمد قبل كده.'] })
  const left = c.lines.filter((l) => l.counted == null).length
  if (left) invalid({ lines: [`فاضل ${left} صنف ما اتعدّش.`] })
  approveCount(db, c, {
    userId: user.id,
    postAdjustment: ({ product, warehouse_id, quantity, note }) => {
      const m = moveStock(db, { type: 'adjustment', product, quantity, note, userId: user.id })
      db.stock[product.id][warehouse_id] += quantity
      m.from_warehouse_id = warehouse_id
      postMovement(db, m, product, user.id)
    },
  })
  return ok({ data: countResource(c, { withLines: true }) })
})

/* Payroll -------------------------------------------------------------------------- */

const MONTH = () => todayIso().slice(0, 7)
const staffFor = () => db.employees.filter((e) => e.status !== 'terminated')

function draftRun() {
  const slips = staffFor().map((e) => ({ ...payslip(e, db.monthInputs[e.id]), name: e.name, department: find(db.departments, e.department_id)?.name ?? '' }))
  return {
    month: MONTH(),
    status: 'draft',
    employees_count: slips.length,
    gross: round2(slips.reduce((s, x) => s + x.gross, 0)),
    deductions: round2(slips.reduce((s, x) => s + x.advance, 0)),
    net: round2(slips.reduce((s, x) => s + x.net, 0)),
    slips,
  }
}

route('GET', '/payroll', () => {
  const current = db.payrollRuns.find((r) => r.month === MONTH()) ?? draftRun()
  const history = db.payrollRuns.filter((r) => r.month !== MONTH()).toSorted((a, b) => (a.month < b.month ? 1 : -1)).map(({ slips, ...r }) => r)
  return ok({ data: { current, history } })
})

// HR fixes a slip's absence or lateness before approval.
route('PUT', '/payroll/inputs/:id', ({ params, body }) => {
  authorize('hr', 'update')
  const e = find(db.employees, params.id) ?? notFound()
  if (db.payrollRuns.some((r) => r.month === MONTH())) invalid({ month: ['رواتب الشهر اتعتمدت.'] })
  validate(body, { absent: [min(0, 'أيام الغياب'), (v) => (Number(v) > 30 ? 'أقصى 30 يوم.' : null)], late: [min(0, 'مرات التأخير')] })
  db.monthInputs[e.id] = { absent: Number(body.absent) || 0, late: Number(body.late) || 0 }
  return ok({ data: draftRun() })
})

route('POST', '/payroll/approve', () => {
  const user = authorize('hr', 'approve')
  if (db.payrollRuns.some((r) => r.month === MONTH())) invalid({ month: ['رواتب الشهر اتعتمدت قبل كده.'] })
  const run = draftRun()
  db.payrollRuns.push(run)
  approvePayroll(db, run, { userId: user.id })
  return ok({ data: run })
})

route('POST', '/payroll/pay', ({ body }) => {
  const user = authorize('accounting', 'create')
  const run = db.payrollRuns.find((r) => r.month === MONTH())
  if (!run || run.status !== 'approved') invalid({ month: ['اعتمد رواتب الشهر الأول.'] })
  validate(body, { account: cashRule('الحساب') })
  payPayroll(db, run, { account: body.account, userId: user.id })
  return ok({ data: run })
})

route('POST', '/employees/:id/advances', ({ params, body }) => {
  const user = authorize('hr', 'create')
  const e = find(db.employees, params.id) ?? notFound()
  validate(body, { amount: [required('المبلغ'), min(100, 'المبلغ'), (v) => (Number(v) + (e.advance ?? 0) > e.salary ? `السلف ماتزيدش عن مرتب شهر (${e.salary} ج.م).` : null)], account: cashRule('صرف من') })
  giveAdvance(db, e, { amount: round2(Number(body.amount)), account: body.account, userId: user.id })
  return created({ data: { id: e.id, advance: e.advance } })
})
