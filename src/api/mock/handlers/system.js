// Company settings and the notification bell.
import { route } from '../router'
import { db } from '../seed/db'
import { ok, validate, required, min, invalid } from '../http'
import { authorize, currentUser } from './auth'
import { can } from '../../../domain/permissions'
import { isTracked, onHand } from '../operations'
import { isoDate, today } from '../seed/random'
import { round2 } from '../../../domain/money'

const todayIso = () => isoDate(today())

route('GET', '/settings', () => ok({ data: db.settings }))

route('PUT', '/settings', ({ body }) => {
  authorize('settings', 'update')
  const { company = {}, tax = {} } = body
  validate(company, { name: [required('اسم الشركة')], tax_id: [required('رقم التسجيل الضريبي'), (v) => (/^\d{3}-\d{3}-\d{3}$/.test(String(v).trim()) ? null : 'الرقم الضريبي 9 أرقام بالشكل 000-000-000.')], phone: [required('التليفون')] })
  validate(tax, { vat_rate: [required('نسبة الضريبة'), min(0, 'نسبة الضريبة'), (v) => (Number(v) > 30 ? 'النسبة كبيرة على ضريبة القيمة المضافة.' : null)] })
  if (Number(tax.vat_rate) !== db.settings.tax.vat_rate) invalid({ vat_rate: ['تغيير نسبة الضريبة بيتعمل من الخادم مع بداية فترة ضريبية جديدة، مش من هنا.'] })
  Object.assign(db.settings.company, Object.fromEntries(Object.entries(company).map(([k, v]) => [k, String(v ?? '').trim()])))
  db.settings.tax.prices_include_vat = Boolean(tax.prices_include_vat)
  return ok({ data: db.settings })
})

route('POST', '/settings/integrations/:id/sync', ({ params }) => {
  authorize('settings', 'update')
  const it = db.settings.integrations.find((x) => x.id === params.id)
  if (!it) invalid({ id: ['تكامل غير معروف.'] })
  if (it.status !== 'connected') invalid({ id: [`«${it.name}» مش متوصل. اربطه من الخادم الأول.`] })
  it.last_sync = new Date().toISOString()
  return ok({ data: it })
})

// What needs someone's attention, filtered by what their role can open.
route('GET', '/notifications', () => {
  const user = currentUser()
  const perms = db.roles.find((r) => r.name === user.role)?.permissions
  const items = []
  const add = (module, action, n) => n && can(perms, module, action) && items.push(n)

  const fresh = db.webOrders.filter((w) => w.status === 'new')
  add('store', 'view', fresh.length && { id: 'web-new', kind: 'store', tone: 'info', title: `${fresh.length} طلب جديد على الموقع`, body: `أحدثها ${fresh[0].number}. أكّدها عشان تدخل الإنتاج.`, to: '/store?tab=orders&status=new', at: fresh[0].created_at })

  const late = db.workOrders.filter((wo) => !['ready', 'delivered'].includes(wo.stage) && wo.due_date < todayIso())
  add('production', 'view', late.length && { id: 'wo-late', kind: 'production', tone: 'danger', title: `${late.length} أمر شغل متأخر`, body: late.slice(0, 3).map((wo) => wo.number).join('، '), to: '/production?late=1', at: `${todayIso()}T08:00:00.000Z` })

  const pendingPo = db.purchaseOrders.filter((po) => po.status === 'pending')
  add('purchasing', 'approve', pendingPo.length && { id: 'po-pending', kind: 'purchasing', tone: 'warning', title: `${pendingPo.length} أمر شراء مستني اعتمادك`, body: `بإجمالي ${round2(pendingPo.reduce((s, p) => s + p.total, 0)).toLocaleString('en-US')} ج.م`, to: '/purchasing?status=pending', at: `${pendingPo[0].date}T10:00:00.000Z` })

  const received = db.purchaseOrders.filter((po) => ['received', 'partial'].includes(po.status))
  add('accounting', 'create', received.length && { id: 'po-bill', kind: 'purchasing', tone: 'info', title: `${received.length} استلام من غير فاتورة مورد`, body: 'سجّل فاتورة المورد عشان المستحقات تبان.', to: '/purchasing?status=received', at: `${received[0].date}T10:00:00.000Z` })

  const low = db.products.filter((p) => p.status === 'active' && isTracked(p) && onHand(db, p) <= p.reorder_level)
  add('inventory', 'view', low.length && { id: 'stock-low', kind: 'inventory', tone: 'warning', title: `${low.length} صنف وصل لحد الطلب`, body: low.slice(0, 3).map((p) => p.name).join('، '), to: '/inventory', at: `${todayIso()}T07:00:00.000Z` })

  const overdue = db.invoices.filter((i) => !i.is_draft && i.due_date < todayIso() && i.total - i.paid - (i.credited ?? 0) > 0.009)
  add('accounting', 'view', overdue.length && { id: 'inv-overdue', kind: 'accounting', tone: 'danger', title: `${overdue.length} فاتورة متأخرة السداد`, body: 'راجع أعمار الديون واتصل بالعملاء.', to: '/accounting?status=overdue', at: `${todayIso()}T07:30:00.000Z` })

  const leaves = db.leaves.filter((l) => l.status === 'pending')
  add('hr', 'approve', leaves.length && { id: 'leave-pending', kind: 'hr', tone: 'info', title: `${leaves.length} طلب إجازة مستني رد`, body: 'من الموارد البشرية', to: '/hr?tab=leaves', at: `${todayIso()}T09:00:00.000Z` })

  const vendors = db.vendors.filter((v) => v.status === 'pending')
  add('store', 'update', vendors.length && { id: 'vendor-pending', kind: 'store', tone: 'info', title: `${vendors.length} بائع جديد عايز ينضم للمتجر`, body: vendors.map((v) => v.name).join('، '), to: '/store?tab=vendors', at: `${todayIso()}T11:00:00.000Z` })

  const counting = db.stockCounts.filter((c) => c.status === 'counting')
  add('inventory', 'update', counting.length && { id: 'count-open', kind: 'inventory', tone: 'info', title: 'جرد مفتوح', body: `${counting[0].number} — كمّل العد واعتمده.`, to: '/inventory?tab=counts', at: `${counting[0].date}T09:00:00.000Z` })

  return ok({ data: items.toSorted((a, b) => (a.tone === 'danger' ? -1 : b.tone === 'danger' ? 1 : 0)) })
})
