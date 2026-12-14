// GET /api/reports/:key?from=&to= → { data: { title, columns, rows, totals, chart } }
// One shape for every report, so the screen renders any of them and exports CSV.
import { route } from '../router'
import { db } from '../seed/db'
import { ok, notFound } from '../http'
import { find } from '../resources'
import { authorize } from './auth'
import { balances, signedBalance } from '../../../domain/ledger'
import { lineAmount } from '../../../domain/documents'
import { round2 } from '../../../domain/money'
import { isoDate, today } from '../seed/random'

const DAY = 86_400_000
const todayIso = () => isoDate(today())
const col = (key, label, type = 'text') => ({ key, label, type })
const sum = (rows, key) => round2(rows.reduce((s, r) => s + (Number(r[key]) || 0), 0))
const accountsOf = (type) => db.accounts.filter((a) => a.type === type && a.code.length === 4)
const issued = (from, to) => db.invoices.filter((i) => !i.is_draft && i.issue_date >= from && i.issue_date <= to)
const age = (date) => Math.round((today() - new Date(`${date}T00:00:00`)) / DAY)
const BUCKETS = [
  ['current', 'لم يستحق', (d) => d <= 0],
  ['d30', '1–30 يوم', (d) => d > 0 && d <= 30],
  ['d60', '31–60 يوم', (d) => d > 30 && d <= 60],
  ['d90', '61–90 يوم', (d) => d > 60 && d <= 90],
  ['older', 'أكتر من 90', (d) => d > 90],
]

const REPORTS = {
  income: {
    title: 'قائمة الدخل',
    group: 'المالية',
    build: ({ from, to }) => {
      const net = balances(db.journal, { from, to })
      const line = (a, sign) => ({ code: a.code, name: a.name, amount: round2(signedBalance(a.type, net.get(a.code) ?? 0) * sign) })
      const revenue = accountsOf('revenue').map((a) => line(a, 1)).filter((r) => r.amount)
      const cost = accountsOf('expense').filter((a) => a.code.startsWith('51')).map((a) => line(a, 1)).filter((r) => r.amount)
      const opex = accountsOf('expense').filter((a) => a.code.startsWith('52')).map((a) => line(a, 1)).filter((r) => r.amount)
      const totalRevenue = sum(revenue, 'amount')
      const gross = round2(totalRevenue - sum(cost, 'amount'))
      const profit = round2(gross - sum(opex, 'amount'))
      const rows = [
        { name: 'الإيرادات', section: true },
        ...revenue,
        { name: 'صافي الإيرادات', amount: totalRevenue, subtotal: true },
        { name: 'تكلفة المبيعات', section: true },
        ...cost,
        { name: 'مجمل الربح', amount: gross, subtotal: true },
        { name: 'المصروفات التشغيلية', section: true },
        ...opex,
        { name: 'صافي الربح', amount: profit, subtotal: true, grand: true },
      ]
      return {
        columns: [col('code', 'الحساب'), col('name', 'البيان'), col('amount', 'المبلغ', 'money')],
        rows,
        totals: null,
        highlights: [
          { label: 'صافي الإيرادات', value: totalRevenue, type: 'money' },
          { label: 'مجمل الربح', value: gross, type: 'money', note: totalRevenue ? `${Math.round((gross / totalRevenue) * 100)}% من الإيرادات` : null },
          { label: 'صافي الربح', value: profit, type: 'money', note: totalRevenue ? `${Math.round((profit / totalRevenue) * 100)}% من الإيرادات` : null },
        ],
        chart: { type: 'bars', rows: opex.toSorted((a, b) => b.amount - a.amount).map((r) => ({ label: r.name, value: r.amount })), label: 'المصروفات التشغيلية' },
      }
    },
  },
  balance: {
    title: 'الميزانية',
    group: 'المالية',
    asOf: true,
    build: ({ to }) => {
      const net = balances(db.journal, { to })
      const rowsOf = (type) => accountsOf(type).map((a) => ({ code: a.code, name: a.name, amount: signedBalance(a.type, net.get(a.code) ?? 0) })).filter((r) => r.amount)
      const assets = rowsOf('asset')
      const liabilities = rowsOf('liability')
      const equity = rowsOf('equity')
      // This year's profit not yet closed into retained earnings.
      const profit = round2([...accountsOf('revenue'), ...accountsOf('expense')].reduce((s, a) => s - (net.get(a.code) ?? 0), 0))
      equity.push({ code: '', name: 'أرباح الفترة', amount: profit })
      const ta = sum(assets, 'amount')
      const tl = sum(liabilities, 'amount')
      const te = sum(equity, 'amount')
      return {
        columns: [col('code', 'الحساب'), col('name', 'البيان'), col('amount', 'الرصيد', 'money')],
        rows: [
          { name: 'الأصول', section: true },
          ...assets,
          { name: 'إجمالي الأصول', amount: ta, subtotal: true, grand: true },
          { name: 'الخصوم', section: true },
          ...liabilities,
          { name: 'إجمالي الخصوم', amount: tl, subtotal: true },
          { name: 'حقوق الملكية', section: true },
          ...equity,
          { name: 'إجمالي حقوق الملكية', amount: te, subtotal: true },
          { name: 'الخصوم وحقوق الملكية', amount: round2(tl + te), subtotal: true, grand: true },
        ],
        highlights: [
          { label: 'الأصول', value: ta, type: 'money' },
          { label: 'الخصوم', value: tl, type: 'money' },
          { label: 'الفرق', value: round2(ta - tl - te), type: 'money', note: Math.abs(ta - tl - te) < 0.01 ? 'الميزانية متوازنة' : 'غير متوازنة' },
        ],
        chart: null,
      }
    },
  },
  trial: {
    title: 'ميزان المراجعة',
    group: 'المالية',
    build: ({ from, to }) => {
      const net = balances(db.journal, { from, to })
      const rows = db.accounts
        .filter((a) => a.code.length === 4 && net.get(a.code))
        .map((a) => {
          const n = net.get(a.code)
          return { code: a.code, name: a.name, debit: n > 0 ? round2(n) : 0, credit: n < 0 ? round2(-n) : 0 }
        })
      return { columns: [col('code', 'الحساب'), col('name', 'اسم الحساب'), col('debit', 'مدين', 'money'), col('credit', 'دائن', 'money')], rows, totals: { name: 'الإجمالي', debit: sum(rows, 'debit'), credit: sum(rows, 'credit') }, chart: null }
    },
  },
  sales_channel: {
    title: 'المبيعات حسب القناة والنشاط',
    group: 'المبيعات',
    build: ({ from, to }) => {
      const invs = issued(from, to)
      const CH = { direct: 'مبيعات مباشرة', web: 'الموقع والمتجر' }
      const LN = Object.fromEntries(db.lines.map((l) => [l.id, l.name]))
      const map = new Map()
      for (const inv of invs) {
        for (const it of inv.items) {
          const p = find(db.products, it.product_id)
          const k = `${inv.channel ?? 'direct'}|${p?.vendor_id ? 'vendor' : it.line}`
          const r = map.get(k) ?? { channel: CH[inv.channel ?? 'direct'], line: p?.vendor_id ? 'منتجات البائعين' : LN[it.line] ?? it.line, invoices: new Set(), amount: 0 }
          r.invoices.add(inv.id)
          r.amount += lineAmount(it)
          map.set(k, r)
        }
      }
      const rows = [...map.values()].map((r) => ({ ...r, invoices: r.invoices.size, amount: round2(r.amount) })).toSorted((a, b) => b.amount - a.amount)
      const total = sum(rows, 'amount')
      rows.forEach((r) => (r.share = total ? r.amount / total : 0))
      return {
        columns: [col('channel', 'القناة'), col('line', 'النشاط'), col('invoices', 'فواتير', 'number'), col('amount', 'المبيعات قبل الضريبة', 'money'), col('share', 'النسبة', 'percent')],
        rows,
        totals: { channel: 'الإجمالي', amount: total, share: 1 },
        chart: { type: 'bars', rows: rows.map((r) => ({ label: `${r.channel} — ${r.line}`, value: r.amount })) },
      }
    },
  },
  sales_customer: {
    title: 'أكبر العملاء',
    group: 'المبيعات',
    build: ({ from, to }) => {
      const map = new Map()
      for (const inv of issued(from, to)) {
        const r = map.get(inv.customer_id) ?? { invoices: 0, amount: 0, paid: 0 }
        r.invoices += 1
        r.amount += inv.subtotal
        r.balance = (r.balance ?? 0) + inv.total - inv.paid - (inv.credited ?? 0)
        map.set(inv.customer_id, r)
      }
      const rows = [...map.entries()]
        .map(([id, r]) => {
          const c = find(db.customers, id)
          return { name: c.name, type: c.type === 'company' ? 'شركة' : 'فرد', invoices: r.invoices, amount: round2(r.amount), average: round2(r.amount / r.invoices), balance: round2(r.balance) }
        })
        .toSorted((a, b) => b.amount - a.amount)
      return {
        columns: [col('name', 'العميل'), col('type', 'النوع'), col('invoices', 'فواتير', 'number'), col('amount', 'المبيعات', 'money'), col('average', 'متوسط الفاتورة', 'money'), col('balance', 'الرصيد المفتوح', 'money')],
        rows,
        totals: { name: `${rows.length} عميل`, invoices: sum(rows, 'invoices'), amount: sum(rows, 'amount'), balance: sum(rows, 'balance') },
        chart: { type: 'bars', rows: rows.slice(0, 10).map((r) => ({ label: r.name, value: r.amount })) },
      }
    },
  },
  sales_product: {
    title: 'المبيعات حسب المنتج',
    group: 'المبيعات',
    build: ({ from, to }) => {
      const map = new Map()
      for (const inv of issued(from, to)) for (const it of inv.items) {
        const r = map.get(it.product_id) ?? { quantity: 0, amount: 0 }
        r.quantity += it.quantity
        r.amount += lineAmount(it)
        map.set(it.product_id, r)
      }
      const rows = [...map.entries()]
        .map(([id, r]) => {
          const p = find(db.products, id)
          const cost = p.type === 'stocked' ? r.quantity * p.cost_price : null
          return { sku: p.sku, name: p.name, category: find(db.categories, p.category_id)?.name ?? '', quantity: r.quantity, unit: p.unit, amount: round2(r.amount), margin: cost == null ? null : r.amount ? (r.amount - cost) / r.amount : null }
        })
        .toSorted((a, b) => b.amount - a.amount)
      return {
        columns: [col('sku', 'الكود'), col('name', 'المنتج'), col('category', 'الفئة'), col('quantity', 'الكمية', 'number'), col('unit', 'الوحدة'), col('amount', 'المبيعات', 'money'), col('margin', 'هامش الربح', 'percent')],
        rows,
        totals: { name: `${rows.length} صنف`, amount: sum(rows, 'amount') },
        chart: { type: 'bars', rows: rows.slice(0, 10).map((r) => ({ label: r.name, value: r.amount })) },
      }
    },
  },
  ar_aging: {
    title: 'أعمار ديون العملاء',
    group: 'المالية',
    asOf: true,
    build: () => {
      const map = new Map()
      for (const inv of db.invoices.filter((i) => !i.is_draft)) {
        const left = round2(inv.total - inv.paid - (inv.credited ?? 0))
        if (left <= 0) continue
        const r = map.get(inv.customer_id) ?? { current: 0, d30: 0, d60: 0, d90: 0, older: 0 }
        const [key] = BUCKETS.find(([, , test]) => test(age(inv.due_date)))
        r[key] += left
        map.set(inv.customer_id, r)
      }
      const rows = [...map.entries()]
        .map(([id, r]) => ({ name: find(db.customers, id).name, ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, round2(v)])), total: round2(Object.values(r).reduce((s, v) => s + v, 0)) }))
        .toSorted((a, b) => b.total - a.total)
      const totals = { name: 'الإجمالي', ...Object.fromEntries([...BUCKETS.map(([k]) => k), 'total'].map((k) => [k, sum(rows, k)])) }
      return {
        columns: [col('name', 'العميل'), ...BUCKETS.map(([k, label]) => col(k, label, 'money')), col('total', 'الإجمالي', 'money')],
        rows,
        totals,
        chart: { type: 'segments', rows: BUCKETS.map(([k, label]) => ({ label, value: totals[k] })) },
      }
    },
  },
  ap_aging: {
    title: 'أعمار مستحقات الموردين',
    group: 'المالية',
    asOf: true,
    build: () => {
      const map = new Map()
      for (const b of db.bills) {
        const left = round2(b.total - b.paid)
        if (left <= 0) continue
        const r = map.get(b.supplier_id) ?? { current: 0, d30: 0, d60: 0, d90: 0, older: 0 }
        const [key] = BUCKETS.find(([, , test]) => test(age(b.due_date)))
        r[key] += left
        map.set(b.supplier_id, r)
      }
      const rows = [...map.entries()].map(([id, r]) => ({ name: find(db.suppliers, id).name, ...r, total: round2(Object.values(r).reduce((s, v) => s + v, 0)) })).toSorted((a, b) => b.total - a.total)
      const totals = { name: 'الإجمالي', ...Object.fromEntries([...BUCKETS.map(([k]) => k), 'total'].map((k) => [k, sum(rows, k)])) }
      return { columns: [col('name', 'المورد'), ...BUCKETS.map(([k, label]) => col(k, label, 'money')), col('total', 'الإجمالي', 'money')], rows, totals, chart: { type: 'segments', rows: BUCKETS.map(([k, label]) => ({ label, value: totals[k] })) } }
    },
  },
  inventory_value: {
    title: 'قيمة المخزون',
    group: 'التشغيل',
    asOf: true,
    build: () => {
      const rows = db.products
        .filter((p) => ['material', 'stocked'].includes(p.type))
        .map((p) => {
          const qty = Object.values(db.stock[p.id] ?? {}).reduce((s, q) => s + q, 0)
          return { sku: p.sku, name: p.name, kind: p.type === 'material' ? 'خامة' : 'منتج جاهز', quantity: qty, unit: p.unit, cost: p.cost_price, value: round2(qty * p.cost_price) }
        })
        .filter((r) => r.quantity)
        .toSorted((a, b) => b.value - a.value)
      const byWarehouse = db.warehouses.map((w) => ({ label: w.name, value: round2(db.products.reduce((s, p) => s + (db.stock[p.id]?.[w.id] ?? 0) * p.cost_price, 0)) }))
      return {
        columns: [col('sku', 'الكود'), col('name', 'الصنف'), col('kind', 'النوع'), col('quantity', 'الكمية', 'number'), col('unit', 'الوحدة'), col('cost', 'التكلفة', 'money'), col('value', 'القيمة', 'money')],
        rows,
        totals: { name: `${rows.length} صنف`, value: sum(rows, 'value') },
        chart: { type: 'bars', rows: byWarehouse, label: 'حسب المخزن' },
      }
    },
  },
  production: {
    title: 'الإنتاج',
    group: 'التشغيل',
    build: ({ from, to }) => {
      const done = db.workOrders.filter((wo) => {
        const at = wo.history.find((h) => h.stage === 'ready')?.at?.slice(0, 10)
        return at && at >= from && at <= to
      })
      const rows = db.machines.map((m) => {
        const mine = done.filter((wo) => wo.machine_id === m.id)
        const cycle = mine.map((wo) => (new Date(wo.history.find((h) => h.stage === 'ready').at) - new Date(wo.history[0].at)) / DAY).filter((d) => d >= 0)
        return {
          name: m.name,
          finished: mine.length,
          on_time: mine.length ? mine.filter((wo) => wo.history.find((h) => h.stage === 'ready').at.slice(0, 10) <= wo.due_date).length / mine.length : null,
          cycle: cycle.length ? round2(cycle.reduce((s, d) => s + d, 0) / cycle.length) : null,
          open: db.workOrders.filter((wo) => wo.machine_id === m.id && !['ready', 'delivered'].includes(wo.stage)).length,
        }
      })
      return {
        columns: [col('name', 'الماكينة'), col('finished', 'أوامر خلصت', 'number'), col('on_time', 'في الميعاد', 'percent'), col('cycle', 'متوسط الأيام', 'number'), col('open', 'شغالة دلوقتي', 'number')],
        rows,
        totals: { name: 'الإجمالي', finished: sum(rows, 'finished'), open: sum(rows, 'open') },
        chart: { type: 'bars', rows: rows.map((r) => ({ label: r.name, value: r.finished })), format: 'number' },
      }
    },
  },
  payroll: {
    title: 'الرواتب',
    group: 'الموارد البشرية',
    build: ({ from, to }) => {
      const rows = db.payrollRuns
        .filter((r) => `${r.month}-01` >= from.slice(0, 8) + '01' && `${r.month}-01` <= to)
        .toSorted((a, b) => (a.month < b.month ? 1 : -1))
        .map((r) => ({ month: r.month, employees: r.employees_count, gross: r.gross, deductions: r.deductions ?? 0, net: r.net, status: { approved: 'معتمدة', paid: 'اتصرفت', draft: 'مسودة' }[r.status] }))
      return {
        columns: [col('month', 'الشهر'), col('employees', 'الموظفين', 'number'), col('gross', 'الإجمالي', 'money'), col('deductions', 'خصم السلف', 'money'), col('net', 'الصافي', 'money'), col('status', 'الحالة')],
        rows,
        totals: { month: 'الإجمالي', gross: sum(rows, 'gross'), deductions: sum(rows, 'deductions'), net: sum(rows, 'net') },
        chart: { type: 'bars', rows: rows.toReversed().map((r) => ({ label: r.month, value: r.net })) },
      }
    },
  },
  vendors: {
    title: 'عمولات بائعي المتجر',
    group: 'المبيعات',
    asOf: true,
    build: () => {
      const rows = db.vendors
        .filter((v) => v.sales > 0)
        .map((v) => ({ name: v.name, commission_pct: v.commission_pct / 100, sales: v.sales, commission: round2(v.sales - v.earned), earned: v.earned, paid: v.paid, due: round2(v.earned - v.paid) }))
        .toSorted((a, b) => b.sales - a.sales)
      return {
        columns: [col('name', 'البائع'), col('commission_pct', 'العمولة', 'percent'), col('sales', 'المبيعات', 'money'), col('commission', 'عمولة ميركادو', 'money'), col('earned', 'حق البائع', 'money'), col('paid', 'اتصرف', 'money'), col('due', 'المستحق', 'money')],
        rows,
        totals: { name: 'الإجمالي', sales: sum(rows, 'sales'), commission: sum(rows, 'commission'), earned: sum(rows, 'earned'), paid: sum(rows, 'paid'), due: sum(rows, 'due') },
        chart: { type: 'bars', rows: rows.map((r) => ({ label: r.name, value: r.commission })), label: 'عمولة ميركادو' },
      }
    },
  },
}

route('GET', '/reports', () => {
  authorize('reports', 'view')
  return ok({ data: Object.entries(REPORTS).map(([key, r]) => ({ key, title: r.title, group: r.group, as_of: Boolean(r.asOf) })) })
})

route('GET', '/reports/:key', ({ params, query }) => {
  authorize('reports', 'view')
  const report = REPORTS[params.key] ?? notFound()
  const to = query.to || todayIso()
  const from = query.from || `${to.slice(0, 4)}-01-01`
  return ok({ data: { key: params.key, title: report.title, from: report.asOf ? null : from, to, as_of: Boolean(report.asOf), highlights: null, totals: null, ...report.build({ from, to }) } })
})
