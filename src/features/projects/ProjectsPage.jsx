import { useEffect, useMemo, useState } from 'react'
import { Receipt } from 'lucide-react'
import { useGetProjectsQuery, useGetProjectQuery, useUpdateProjectMutation, useAddProjectSpendMutation, useBillProjectMonthMutation } from '../../api/operationsApi'
import { useListParams, useForm } from '../../lib/hooks'
import { useRun } from '../../lib/useRun'
import { amount, money, number, compact, dayMonth, todayIso, monthName } from '../../lib/format'
import { PROJECT_STATUS, PROJECT_KIND } from '../../lib/labels'
import { PageHeader } from '../../components/ui/PageHeader'
import { SearchInput } from '../../components/ui/SearchInput'
import { Status } from '../../components/ui/Status'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { QueryError } from '../../components/ui/QueryError'
import { StatStrip, Stat } from '../../components/ui/Stat'
import { CASH_ACCOUNTS } from '../../domain/accounts'
import { useGetAccountsQuery } from '../accounting/accountingApi'
import { useCan } from '../auth/useCan'

const ORDER = ['review', 'active', 'planning', 'on_hold', 'done']

export default function ProjectsPage() {
  const [params, setParam] = useListParams()
  const { data, isLoading, error, refetch } = useGetProjectsQuery()
  const [open, setOpen] = useState(null)

  const rows = useMemo(() => {
    const q = (params.search ?? '').trim()
    return (data ?? [])
      .filter((p) => (!params.status || p.status === params.status) && (!params.kind || p.kind === params.kind) && (!q || p.name.includes(q) || p.number.includes(q)))
      .toSorted((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || (a.due_date < b.due_date ? -1 : 1))
  }, [data, params.search, params.status, params.kind])

  const live = data?.filter((p) => p.status !== 'done') ?? []
  const retainers = live.filter((p) => p.recurring)
  const unbilled = retainers.filter((p) => !p.this_month_billed && p.status !== 'on_hold')

  return (
    <>
      <PageHeader title="الحملات والمشاريع" description="شغل التسويق والتصميم: الميزانية المتفق عليها، المصروف الفعلي على الحملة، والتسليمات. الاشتراكات الشهرية بتتفوتر كل شهر من هنا." />
      <StatStrip>
        <Stat label="مشاريع شغالة" value={number(live.length)} note={`${live.filter((p) => p.late).length} متأخر عن ميعاده`} tone={live.some((p) => p.late) ? 'warn' : undefined} />
        <Stat label="اشتراكات شهرية" value={number(retainers.length)} note={`${compact(retainers.reduce((s, p) => s + p.monthly_fee, 0))} ج.م في الشهر`} />
        <Stat label="لسه ما اتفوترتش الشهر ده" value={number(unbilled.length)} tone={unbilled.length ? 'warn' : undefined} note={monthName(todayIso())} />
        <Stat label="ميزانيات شغالة" value={compact(live.reduce((s, p) => s + p.budget, 0))} unit="ج.م" note={`اتصرف منها ${compact(live.reduce((s, p) => s + p.spent, 0))}`} />
      </StatStrip>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث باسم المشروع أو رقمه" />
        <select className="control w-auto" value={params.status ?? ''} onChange={(e) => setParam('status', e.target.value)} aria-label="الحالة">
          <option value="">كل الحالات</option>
          {Object.entries(PROJECT_STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <select className="control w-auto" value={params.kind ?? ''} onChange={(e) => setParam('kind', e.target.value)} aria-label="النوع">
          <option value="">كل الأنواع</option>
          {Object.entries(PROJECT_KIND).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      {error && !data ? (
        <QueryError error={error} onRetry={refetch} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {isLoading
            ? Array.from({ length: 6 }, (_, i) => <li key={i} className="skeleton h-44" />)
            : rows.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => setOpen(p.id)} className="panel flex h-full w-full flex-col gap-3 p-4 text-start transition-colors hover:border-fg-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-2xs text-fg-3">
                          {PROJECT_KIND[p.kind]} <span className="num">{p.number}</span>
                        </div>
                        <div className="mt-0.5 line-clamp-2 text-sm leading-snug">{p.name}</div>
                      </div>
                      <Status map={PROJECT_STATUS} value={p.status} />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-2xs text-fg-3">
                        <span>
                          التسليمات <span className="num">{p.deliverables_done}/{p.deliverables_total}</span>
                        </span>
                        <span className="num">{p.progress}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-surface-3">
                        <div className="h-full rounded-full bg-data" style={{ width: `${Math.min(100, Math.max(2, p.progress))}%` }} />
                      </div>
                    </div>
                    <div className="mt-auto flex items-baseline justify-between gap-3 text-xs">
                      <span className="text-fg-2">
                        {p.recurring ? (
                          <>
                            <span className="num">{amount(p.monthly_fee)}</span> شهريًا
                          </>
                        ) : (
                          <>
                            اتصرف <span className="num">{compact(p.spent)}</span> من <span className="num">{compact(p.budget)}</span>
                          </>
                        )}
                      </span>
                      {p.recurring ? (
                        <span className={p.this_month_billed ? 'text-fg-3' : 'text-warn'}>{p.this_month_billed ? 'الشهر اتفوتر' : 'الشهر لسه'}</span>
                      ) : (
                        <span className={p.late ? 'text-bad' : 'text-fg-3'}>{p.late ? 'متأخر' : 'التسليم'} {dayMonth(p.due_date)}</span>
                      )}
                    </div>
                  </button>
                </li>
              ))}
        </ul>
      )}
      <ProjectDetail id={open} onClose={() => setOpen(null)} />
    </>
  )
}

function ProjectDetail({ id, onClose }) {
  const { data: p } = useGetProjectQuery(id, { skip: !id })
  const [update] = useUpdateProjectMutation()
  const [spend, spendState] = useAddProjectSpendMutation()
  const [bill, billState] = useBillProjectMonthMutation()
  const { data: accounts } = useGetAccountsQuery(undefined, { skip: !id })
  const canUpdate = useCan('projects', 'update')
  const canBill = useCan('sales', 'create')
  const run = useRun()
  const blank = { description: '', amount: '', paid_from: '1102' }
  const { values, bind, setValues, submitted, errorFor } = useForm(blank)
  const [done, setDone] = useState('')

  useEffect(() => {
    if (p) setDone(String(p.deliverables_done))
  }, [p])
  useEffect(() => {
    if (id) {
      spendState.reset()
      setValues(blank)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  return (
    <Modal open={Boolean(id)} onClose={onClose} size="lg" title={p?.name ?? 'مشروع'} description={p ? `${p.number}، أمر البيع ${p.order?.number ?? '—'}` : ''}>
      {p ? (
        <div className="flex flex-col gap-6">
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-fg-3">{p.recurring ? 'الاشتراك الشهري' : 'الميزانية'}</dt>
              <dd className="num mt-1">{money(p.recurring ? p.monthly_fee : p.budget)}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-3">المصروف على الحملة</dt>
              <dd className="num mt-1">{money(p.spent)}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-3">{p.recurring ? 'اتفوتر لحد دلوقتي' : 'الهامش'}</dt>
              <dd className={`num mt-1 ${!p.recurring && p.margin < 0 ? 'text-bad' : ''}`}>{money(p.recurring ? p.billed : p.margin)}</dd>
            </div>
            <Field label="الحالة" className="text-xs">
              <select className="control" value={p.status} disabled={!canUpdate} onChange={(e) => run(update({ id: p.id, status: e.target.value }), 'اتغيرت الحالة')}>
                {Object.entries(PROJECT_STATUS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </Field>
          </dl>

          <section className="flex flex-wrap items-end gap-3">
            <Field label={`التسليمات اللي خلصت من ${p.deliverables_total}`}>
              <input className="control num w-32" type="number" min="0" max={p.deliverables_total} value={done} disabled={!canUpdate} onChange={(e) => setDone(e.target.value)} />
            </Field>
            {canUpdate ? (
              <button type="button" className="btn btn-secondary" disabled={Number(done) === p.deliverables_done} onClick={() => run(update({ id: p.id, deliverables_done: done }), 'اتسجل التقدم')}>
                حفظ التقدم
              </button>
            ) : null}
            {p.recurring && canBill ? (
              <button type="button" className="btn btn-primary ms-auto" disabled={p.this_month_billed || billState.isLoading} onClick={() => run(bill(p.id), (r) => `صدرت الفاتورة ${r.data.invoice.number}`)}>
                <Receipt />
                {p.this_month_billed ? `${monthName(todayIso())} اتفوتر` : `فاتورة ${monthName(todayIso())}`}
              </button>
            ) : null}
          </section>

          <section>
            <h3 className="mb-2 text-sm font-medium">المصروف على المشروع</h3>
            {canUpdate ? (
              <form
                noValidate
                className="mb-3 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-start"
                onSubmit={async (e) => {
                  e.preventDefault()
                  submitted()
                  if (await run(spend({ id: p.id, ...values }), 'اتسجل المصروف')) setValues(blank)
                }}
              >
                <Field label="البيان" error={errorFor(spendState.error, 'description')}>
                  <input className="control" placeholder="إعلانات ممولة على فيسبوك" {...bind('description')} />
                </Field>
                <Field label="المبلغ" error={errorFor(spendState.error, 'amount')}>
                  <input className="control num" type="number" min="1" {...bind('amount')} />
                </Field>
                <Field label="دفع من">
                  <select className="control" {...bind('paid_from')}>
                    {accounts
                      ?.filter((a) => CASH_ACCOUNTS.includes(a.code))
                      .map((a) => (
                        <option key={a.code} value={a.code}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                </Field>
                <button type="submit" className="btn btn-secondary sm:mt-[1.6rem]" disabled={spendState.isLoading}>
                  تسجيل
                </button>
              </form>
            ) : null}
            {p.spend.length ? (
              <ul className="divide-y divide-line-soft rounded-[var(--radius-md)] border border-line text-sm">
                {p.spend.map((s, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <span className="min-w-0 truncate">
                      {s.description} <span className="ms-2 text-xs text-fg-3">{dayMonth(s.date)}</span>
                    </span>
                    <span className="num">{amount(s.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-fg-3">مفيش مصروف متسجل بالتفصيل على المشروع ده.</p>
            )}
          </section>
        </div>
      ) : (
        <div className="skeleton h-64" />
      )}
    </Modal>
  )
}
