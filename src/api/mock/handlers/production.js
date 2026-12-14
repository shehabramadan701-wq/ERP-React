import { route } from '../router'
import { db } from '../seed/db'
import { ok, created, notFound, validate, required, invalid, min } from '../http'
import { matchesSearch } from '../paginate'
import { find } from '../resources'
import { authorize, currentUser } from './auth'
import { STAGES, advanceWorkOrder, materialsFor, issueInvoice } from '../flows'
import { onHand } from '../operations'
import { post } from '../seed/post'
import { CASH_ACCOUNTS } from '../seed/chart'
import { round2 } from '../../../domain/money'
import { isoDate, today } from '../seed/random'

const todayIso = () => isoDate(today())
const STAGE_LABEL = { design: 'تصميم', proof: 'بروفة', print: 'طباعة', finish: 'تشطيب', ready: 'جاهز', delivered: 'اتسلّم' }
const person = (id) => {
  const e = find(db.employees, id)
  return e ? { id: e.id, name: e.name } : null
}

/* Work orders ---------------------------------------------------------------------- */

function workOrderResource(wo, { withDetail = false } = {}) {
  const p = find(db.products, wo.product_id)
  const c = find(db.customers, wo.customer_id)
  const order = find(db.orders, wo.order_id)
  const m = find(db.machines, wo.machine_id)
  const open = !['ready', 'delivered'].includes(wo.stage)
  const res = {
    id: wo.id,
    number: wo.number,
    product: p ? { id: p.id, name: p.name, unit: p.unit } : null,
    customer: c ? { id: c.id, name: c.name } : null,
    order: order ? { id: order.id, number: order.number, channel: order.channel } : null,
    quantity: wo.quantity,
    stage: wo.stage,
    machine: m ? { id: m.id, name: m.name, type: m.type, kind: m.kind } : null,
    assignee: person(wo.assignee_id),
    due_date: wo.due_date,
    late: open && wo.due_date < todayIso(),
    days_left: Math.round((new Date(`${wo.due_date}T00:00:00`) - new Date(`${todayIso()}T00:00:00`)) / 86_400_000),
    materials_issued: wo.materials_issued,
    stage_since: wo.history.at(-1)?.at ?? null,
  }
  if (withDetail) {
    res.materials = materialsFor(db, wo).map(({ product: x, quantity }) => ({ product: { id: x.id, name: x.name, unit: x.unit }, quantity, available: onHand(db, x) }))
    res.history = wo.history.map((h) => ({ ...h, label: STAGE_LABEL[h.stage], user: find(db.users, h.user_id)?.name ?? null }))
  }
  return res
}

route('GET', '/work-orders', ({ query }) => {
  const rows = db.workOrders
    .map((wo) => workOrderResource(wo))
    .filter(
      (wo) =>
        matchesSearch(query.search, wo.number, wo.customer?.name, wo.product?.name, wo.order?.number) &&
        (!query.stage || wo.stage === query.stage) &&
        (!query.machine_id || String(wo.machine?.id) === String(query.machine_id)) &&
        (query.late !== '1' || wo.late) &&
        // Delivered orders older than two weeks leave the board.
        (query.all === '1' || wo.stage !== 'delivered' || db.workOrders.find((x) => x.id === wo.id).history.at(-1).at.slice(0, 10) >= isoDate(new Date(today().getTime() - 14 * 86_400_000))),
    )
    .sort((a, b) => (a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : b.id - a.id))
  const counts = Object.fromEntries(STAGES.map((s) => [s, rows.filter((x) => x.stage === s).length]))
  return ok({ data: rows, counts, late: rows.filter((x) => x.late).length })
})

route('GET', '/work-orders/:id', ({ params }) => ok({ data: workOrderResource(find(db.workOrders, params.id) ?? notFound(), { withDetail: true }) }))

// Moves the order one stage on. Entering «طباعة» draws the materials, or refuses with what's short.
route('POST', '/work-orders/:id/advance', ({ params }) => {
  authorize('production', 'update')
  const wo = find(db.workOrders, params.id) ?? notFound()
  if (wo.stage === 'delivered') invalid({ stage: ['أمر الشغل اتسلّم خلاص.'] })
  if (wo.stage === 'ready') {
    const web = db.webOrders.find((w) => w.order_id === wo.order_id)
    if (web && web.status !== 'shipped') invalid({ stage: [`ده طلب موقع (${web.number}). التسليم بيتم من المتجر لما يتشحن.`] })
  }
  try {
    advanceWorkOrder(db, wo, { userId: currentUser().id })
  } catch (e) {
    if (e.message !== 'shortage') throw e
    const list = e.shortages.map((s) => `${s.product.name}: محتاج ${s.quantity} والمتاح ${s.available} ${s.product.unit}`)
    invalid({ stage: [`الخامات مش كفاية للطباعة. ${list.join('، ')}. اعمل أمر شراء أو حوّل من مخزن تاني.`] })
  }
  const web = db.webOrders.find((w) => w.order_id === wo.order_id)
  if (web?.status === 'confirmed') web.status = 'in_production'
  return ok({ data: workOrderResource(wo, { withDetail: true }) })
})

route('PATCH', '/work-orders/:id', ({ params, body }) => {
  authorize('production', 'update')
  const wo = find(db.workOrders, params.id) ?? notFound()
  if (body.machine_id != null) {
    if (!find(db.machines, body.machine_id)) invalid({ machine_id: ['الماكينة غير موجودة.'] })
    wo.machine_id = Number(body.machine_id)
  }
  if (body.assignee_id != null) {
    if (!find(db.employees, body.assignee_id)) invalid({ assignee_id: ['الموظف غير موجود.'] })
    wo.assignee_id = Number(body.assignee_id)
  }
  if (body.due_date) wo.due_date = body.due_date
  return ok({ data: workOrderResource(wo, { withDetail: true }) })
})

// Each machine with what's queued on it now.
route('GET', '/machines', () => {
  const data = db.machines.map((m) => {
    const queue = db.workOrders.filter((wo) => wo.machine_id === m.id && ['proof', 'print', 'finish'].includes(wo.stage))
    return { ...m, queue: queue.length, printing: queue.filter((wo) => wo.stage === 'print').length, late: queue.filter((wo) => wo.due_date < todayIso()).length }
  })
  return ok({ data })
})

/* Projects and campaigns ---------------------------------------------------------- */

function projectResource(p, { withDetail = false } = {}) {
  const c = find(db.customers, p.customer_id)
  const order = find(db.orders, p.order_id)
  const res = {
    id: p.id,
    number: p.number,
    name: p.name,
    customer: c ? { id: c.id, name: c.name } : null,
    order: order ? { id: order.id, number: order.number } : null,
    kind: p.kind,
    budget: p.budget,
    spent: p.spent,
    billed: p.billed,
    margin: round2(p.budget - p.spent),
    progress: p.deliverables_total ? Math.round((p.deliverables_done / p.deliverables_total) * 100) : 0,
    deliverables_total: p.deliverables_total,
    deliverables_done: p.deliverables_done,
    start_date: p.start_date,
    due_date: p.due_date,
    late: !['done'].includes(p.status) && !p.recurring && p.due_date < todayIso(),
    status: p.status,
    recurring: p.recurring,
    monthly_fee: p.monthly_fee,
    billed_months: p.billed_months,
    this_month_billed: p.billed_months.includes(todayIso().slice(0, 7)),
  }
  if (withDetail) res.spend = p.spend
  return res
}

route('GET', '/projects', ({ query }) => {
  const rows = db.projects
    .map((p) => projectResource(p))
    .filter((p) => matchesSearch(query.search, p.number, p.name, p.customer?.name) && (!query.status || p.status === query.status) && (!query.kind || p.kind === query.kind))
  return ok({ data: rows })
})

route('GET', '/projects/:id', ({ params }) => ok({ data: projectResource(find(db.projects, params.id) ?? notFound(), { withDetail: true }) }))

const PROJECT_STATUSES = ['planning', 'active', 'review', 'on_hold', 'done']

route('PATCH', '/projects/:id', ({ params, body }) => {
  authorize('projects', 'update')
  const p = find(db.projects, params.id) ?? notFound()
  if (body.status != null) {
    if (!PROJECT_STATUSES.includes(body.status)) invalid({ status: ['حالة غير معروفة.'] })
    if (body.status === 'done' && p.deliverables_done < p.deliverables_total) invalid({ status: [`فاضل ${p.deliverables_total - p.deliverables_done} من التسليمات. سجلها الأول.`] })
    p.status = body.status
  }
  if (body.deliverables_done != null) {
    const n = Number(body.deliverables_done)
    if (!(n >= 0 && n <= p.deliverables_total)) invalid({ deliverables_done: [`بين 0 و${p.deliverables_total}.`] })
    p.deliverables_done = n
    if (p.status === 'planning' && n > 0) p.status = 'active'
  }
  return ok({ data: projectResource(p, { withDetail: true }) })
})

// Money spent on the client's campaign: ad budget, a photographer, printing outside.
route('POST', '/projects/:id/spend', ({ params, body }) => {
  authorize('projects', 'update')
  const p = find(db.projects, params.id) ?? notFound()
  validate(body, {
    description: [required('البيان')],
    amount: [required('المبلغ'), min(1, 'المبلغ')],
    paid_from: [required('دفع من'), (v) => (CASH_ACCOUNTS.includes(v) ? null : 'اختر خزينة أو بنك.')],
  })
  const amount = round2(Number(body.amount))
  const user = currentUser()
  const entry = { date: body.date || todayIso(), description: body.description.trim(), amount, paid_from: body.paid_from, user_id: user.id }
  p.spend.unshift(entry)
  p.spent = round2(p.spent + amount)
  post(db, {
    date: entry.date,
    description: `${entry.description}، ${p.number}`,
    source: { type: 'project_cost', id: p.id },
    lines: [{ account: '5103', debit: amount }, { account: body.paid_from, credit: amount }],
    created_by: user.id,
  })
  return created({ data: projectResource(p, { withDetail: true }) })
})

// A monthly retainer (social media, ads management): one invoice per month.
route('POST', '/projects/:id/bill-month', ({ params }) => {
  authorize('sales', 'create')
  const p = find(db.projects, params.id) ?? notFound()
  if (!p.recurring) invalid({ project: ['المشروع ده مش اشتراك شهري. الفاتورة بتطلع من أمر البيع.'] })
  const month = todayIso().slice(0, 7)
  if (p.billed_months.includes(month)) invalid({ project: [`شهر ${month} اتفوتر قبل كده.`] })
  if (['on_hold', 'done'].includes(p.status)) invalid({ project: ['المشروع موقوف أو منتهي.'] })
  const inv = issueInvoice(db, {
    customer: find(db.customers, p.customer_id),
    items: [{ product_id: p.product_id, quantity: 1, unit_price: p.monthly_fee, description: `${find(db.products, p.product_id).name} عن شهر ${month}` }],
    userId: currentUser().id,
  })
  p.billed_months.push(month)
  p.billed = round2(p.billed + inv.subtotal)
  return created({ data: { project: projectResource(p), invoice: { id: inv.id, number: inv.number, total: inv.total } } })
})

export { workOrderResource, projectResource, STAGE_LABEL }
