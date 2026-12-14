import { useState } from 'react'
import { ChevronLeft, AlertTriangle } from 'lucide-react'
import { useGetWorkOrdersQuery, useGetWorkOrderQuery, useAdvanceWorkOrderMutation, useUpdateWorkOrderMutation, useGetMachinesQuery } from '../../api/operationsApi'
import { useListParams } from '../../lib/hooks'
import { useRun } from '../../lib/useRun'
import { number, dayMonth, days, relative } from '../../lib/format'
import { STAGE, BOARD_STAGES } from '../../lib/labels'
import { PageHeader } from '../../components/ui/PageHeader'
import { SearchInput } from '../../components/ui/SearchInput'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { Status } from '../../components/ui/Status'
import { QueryError } from '../../components/ui/QueryError'
import { useCan } from '../auth/useCan'

const NEXT = { design: 'proof', proof: 'print', print: 'finish', finish: 'ready', ready: 'delivered' }

function due(wo) {
  if (wo.late) return <span className="text-bad">متأخر {days(Math.abs(wo.days_left))}</span>
  if (wo.days_left === 0) return <span className="text-warn">التسليم النهارده</span>
  if (wo.days_left === 1) return <span className="text-warn">التسليم بكرة</span>
  return <span className="text-fg-3">التسليم {dayMonth(wo.due_date)}</span>
}

export default function ProductionPage() {
  const [params, setParam] = useListParams()
  const { data, isLoading, error, refetch } = useGetWorkOrdersQuery({ search: params.search, machine_id: params.machine_id, late: params.late })
  const { data: machines } = useGetMachinesQuery()
  const [advance, state] = useAdvanceWorkOrderMutation()
  const canMove = useCan('production', 'update')
  const run = useRun()
  const [open, setOpen] = useState(null)

  const move = (wo) => run(advance(wo.id), `${wo.number} اتنقل لـ «${STAGE[NEXT[wo.stage]].label}»`)

  return (
    <>
      <PageHeader
        title="الإنتاج"
        description="كل أمر شغل بيعدي على التصميم والبروفة والطباعة والتشطيب. دخول الطباعة بيصرف الخامات من المخزن حسب تركيبة المنتج."
      />

      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="الماكينات">
        {machines?.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setParam('machine_id', String(params.machine_id) === String(m.id) ? '' : m.id)}
            aria-pressed={String(params.machine_id) === String(m.id)}
            className={`panel p-4 text-start transition-colors hover:border-fg-3 ${String(params.machine_id) === String(m.id) ? 'border-fg-2' : ''}`}
          >
            <div className="truncate text-sm">{m.name.split(' — ')[0]}</div>
            <div className="mt-0.5 text-2xs text-fg-3">{m.name.split(' — ')[1]}</div>
            <div className="mt-3 flex items-baseline gap-3 text-xs text-fg-2">
              <span>
                <span className="num text-base text-fg">{m.queue}</span> في الطابور
              </span>
              {m.late ? <span className="text-bad">{m.late} متأخر</span> : null}
            </div>
          </button>
        )) ?? Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-[104px]" />)}
      </section>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث برقم الأمر أو العميل أو المنتج" />
        <button type="button" className={`btn btn-sm ${params.late === '1' ? 'btn-secondary' : 'btn-ghost'}`} aria-pressed={params.late === '1'} onClick={() => setParam('late', params.late === '1' ? '' : '1')}>
          <AlertTriangle />
          المتأخر بس
          {data?.late ? <span className="num text-2xs text-bad">{data.late}</span> : null}
        </button>
      </div>

      {error && !data ? (
        <QueryError error={error} onRetry={refetch} />
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          <div className="grid min-w-[960px] grid-cols-5 gap-3">
            {BOARD_STAGES.map((stage) => {
              const cards = data?.data.filter((wo) => wo.stage === stage) ?? []
              return (
                <section key={stage} className="flex min-w-0 flex-col rounded-[var(--radius-lg)] bg-surface-2/60 p-2" aria-label={STAGE[stage].label}>
                  <header className="flex items-baseline justify-between px-2 pb-2 pt-1">
                    <h2 className="text-sm font-medium">{STAGE[stage].label}</h2>
                    <span className="num text-xs text-fg-3">{isLoading ? '' : cards.length}</span>
                  </header>
                  <ul className="flex flex-col gap-2">
                    {isLoading
                      ? Array.from({ length: 3 }, (_, i) => <li key={i} className="skeleton h-28" />)
                      : cards.map((wo) => (
                          <li key={wo.id} className={`panel p-3 ${wo.late ? 'border-bad/40' : ''}`}>
                            <button type="button" className="block w-full text-start" onClick={() => setOpen(wo.id)}>
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="num text-2xs text-fg-3">{wo.number}</span>
                                {wo.order?.channel === 'web' ? <span className="text-2xs text-fg-3">الموقع</span> : null}
                              </div>
                              <div className="mt-1 line-clamp-2 text-sm leading-snug">{wo.product?.name}</div>
                              <div className="num mt-0.5 text-xs text-fg-2">
                                {number(wo.quantity)} {wo.product?.unit}
                              </div>
                              <div className="mt-2 truncate text-xs text-fg-2">{wo.customer?.name}</div>
                              <div className="mt-1 flex items-center justify-between gap-2 text-2xs">
                                {due(wo)}
                                <span className="truncate text-fg-3">{wo.assignee?.name.split(' ')[0]}</span>
                              </div>
                            </button>
                            {canMove && stage !== 'ready' ? (
                              <button type="button" className="btn btn-ghost btn-sm mt-2 w-full justify-between" disabled={state.isLoading} onClick={() => move(wo)}>
                                {STAGE[NEXT[stage]].label}
                                <ChevronLeft />
                              </button>
                            ) : null}
                          </li>
                        ))}
                    {!isLoading && !cards.length ? <li className="px-2 py-6 text-center text-2xs text-fg-3">فاضي</li> : null}
                  </ul>
                </section>
              )
            })}
          </div>
        </div>
      )}
      <WorkOrderDetail id={open} onClose={() => setOpen(null)} machines={machines} onAdvance={move} canMove={canMove} busy={state.isLoading} />
    </>
  )
}

function WorkOrderDetail({ id, onClose, machines, onAdvance, canMove, busy }) {
  const { data: wo } = useGetWorkOrderQuery(id, { skip: !id })
  const [update] = useUpdateWorkOrderMutation()
  const run = useRun()
  const short = wo?.materials?.filter((m) => m.available < m.quantity) ?? []
  return (
    <Modal
      open={Boolean(id)}
      onClose={onClose}
      size="lg"
      title={wo ? `${wo.number} — ${wo.product?.name}` : 'أمر شغل'}
      description={wo ? `${wo.customer?.name}، أمر البيع ${wo.order?.number}` : ''}
      footer={
        wo && canMove && !['ready', 'delivered'].includes(wo.stage) ? (
          <>
            <button type="button" className="btn btn-ghost me-auto" onClick={onClose}>
              إغلاق
            </button>
            <button type="button" className="btn btn-primary" disabled={busy || (wo.stage === 'proof' && short.length > 0)} onClick={() => onAdvance(wo)}>
              نقل لـ «{STAGE[NEXT[wo.stage]].label}»
            </button>
          </>
        ) : null
      }
    >
      {wo ? (
        <div className="flex flex-col gap-6">
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-fg-3">المرحلة</dt>
              <dd className="mt-1">
                <Status map={STAGE} value={wo.stage} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-fg-3">الكمية</dt>
              <dd className="num mt-1">
                {number(wo.quantity)} {wo.product?.unit}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-fg-3">التسليم</dt>
              <dd className="mt-1">{due(wo)}</dd>
            </div>
            <Field label="الماكينة" className="text-xs">
              <select className="control" value={wo.machine?.id ?? ''} disabled={!canMove} onChange={(e) => run(update({ id: wo.id, machine_id: e.target.value }), 'اتغيرت الماكينة')}>
                {machines?.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name.split(' — ')[0]}
                  </option>
                ))}
              </select>
            </Field>
          </dl>

          <section>
            <h3 className="mb-2 text-sm font-medium">الخامات {wo.materials_issued ? <span className="text-xs font-normal text-fg-3">— اتصرفت من المخزن</span> : null}</h3>
            {wo.materials.length ? (
              <ul className="divide-y divide-line-soft rounded-[var(--radius-md)] border border-line text-sm">
                {wo.materials.map((m) => {
                  const lacking = !wo.materials_issued && m.available < m.quantity
                  return (
                    <li key={m.product.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <span>{m.product.name}</span>
                      <span className="num whitespace-nowrap text-fg-2">
                        {number(m.quantity)} {m.product.unit}
                        {!wo.materials_issued ? <span className={`ms-3 text-xs ${lacking ? 'text-bad' : 'text-fg-3'}`}>المتاح {number(m.available)}</span> : null}
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="text-xs text-fg-3">المنتج ده من غير تركيبة خامات.</p>
            )}
            {short.length && !wo.materials_issued ? <p className="mt-2 text-xs text-bad">الخامات مش كفاية للطباعة. اعمل أمر شراء أو حوّل من مخزن تاني.</p> : null}
          </section>

          <section>
            <h3 className="mb-2 text-sm font-medium">المراحل</h3>
            <ol className="flex flex-col gap-2 border-s border-line ps-4 text-sm">
              {wo.history.map((h, i) => (
                <li key={i} className="relative">
                  <span className="absolute -start-[21px] top-1.5 size-2 rounded-full bg-fg-3" aria-hidden="true" />
                  {h.label} <span className="text-xs text-fg-3">— {relative(h.at)}{h.user ? `، ${h.user}` : ''}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      ) : (
        <div className="skeleton h-64" />
      )}
    </Modal>
  )
}
