import { useState } from 'react'
import { Send, Check, X, FileCheck2, Receipt, Ban, Eye } from 'lucide-react'
import {
  useGetQuotesQuery,
  useSendQuoteMutation,
  useAcceptQuoteMutation,
  useRejectQuoteMutation,
  useGetOrdersQuery,
  useGetOrderQuery,
  useConfirmOrderMutation,
  useInvoiceOrderMutation,
  useCancelOrderMutation,
  useGetReturnsQuery,
} from '../../api/operationsApi'
import { useListParams } from '../../lib/hooks'
import { useRun } from '../../lib/useRun'
import { amount, money, dayMonth, number } from '../../lib/format'
import { QUOTE_STATUS, ORDER_STATUS, CHANNEL } from '../../lib/labels'
import { SearchInput } from '../../components/ui/SearchInput'
import { DataTable } from '../../components/ui/DataTable'
import { Pagination } from '../../components/ui/Pagination'
import { Status } from '../../components/ui/Status'
import { Menu } from '../../components/ui/Menu'
import { Modal } from '../../components/ui/Modal'
import { Prompt } from '../../components/ui/Prompt'
import { QueryError } from '../../components/ui/QueryError'
import { useCan } from '../auth/useCan'

function Filters({ params, setParam, statuses, placeholder, children }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder={placeholder} />
      <select className="control w-auto min-w-40" value={params.status ?? ''} onChange={(e) => setParam('status', e.target.value)} aria-label="الحالة">
        <option value="">كل الحالات</option>
        {Object.entries(statuses).map(([k, v]) => (
          <option key={k} value={k}>
            {v.label}
          </option>
        ))}
      </select>
      {children}
    </div>
  )
}

function Table({ query, columns, noun }) {
  const [, setParam] = useListParams()
  const { data, isLoading, isFetching, error, refetch } = query
  if (error && !data) return <QueryError error={error} onRetry={refetch} />
  return (
    <div className="panel overflow-hidden">
      <DataTable columns={columns} rows={data?.data} isLoading={isLoading} isFetching={isFetching} />
      <Pagination meta={data?.meta} onPage={(p) => setParam('page', p)} noun={noun} />
    </div>
  )
}

const docNumber = (key) => ({ key, header: 'الرقم', render: (r) => <span className="num whitespace-nowrap text-fg-2">{r[key]}</span> })
const customerCol = { key: 'customer', header: 'العميل', render: (r) => <div className="min-w-[180px] max-w-[260px] truncate">{r.customer?.name}</div> }
const totalCol = { key: 'total', header: 'الإجمالي', align: 'end', render: (r) => <span className="num">{amount(r.total)}</span> }

/* Quotes ------------------------------------------------------------------------- */

export function QuotesTab() {
  const [params, setParam] = useListParams()
  const query = useGetQuotesQuery({ search: params.search, status: params.status, source: params.source, page: params.page })
  const canUpdate = useCan('sales', 'update')
  const run = useRun()
  const [send] = useSendQuoteMutation()
  const [accept] = useAcceptQuoteMutation()
  const [reject, rejectState] = useRejectQuoteMutation()
  const [rejecting, setRejecting] = useState(null)

  const columns = [
    docNumber('number'),
    customerCol,
    { key: 'date', header: 'التاريخ', render: (q) => <span className="whitespace-nowrap text-fg-2">{dayMonth(q.date)}</span> },
    {
      key: 'valid_until',
      header: 'صالح لحد',
      render: (q) => <span className={`whitespace-nowrap ${q.status === 'expired' ? 'text-warn' : 'text-fg-2'}`}>{dayMonth(q.valid_until)}</span>,
    },
    { key: 'source', header: 'المصدر', render: (q) => <span className="text-fg-2">{q.source === 'calculator' ? 'حاسبة الموقع' : 'المبيعات'}</span> },
    totalCol,
    { key: 'status', header: 'الحالة', render: (q) => (
        <span className="flex items-center gap-2 whitespace-nowrap">
          <Status map={QUOTE_STATUS} value={q.status} />
          {q.order ? <span className="num text-2xs text-fg-3">{q.order.number}</span> : null}
        </span>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">إجراءات</span>,
      align: 'end',
      render: (q) => (
        <Menu
          label={`إجراءات ${q.number}`}
          items={[
            { label: 'إرسال للعميل', icon: Send, hidden: !canUpdate || q.status !== 'draft', onSelect: () => run(send(q.id), `اتبعت ${q.number}`) },
            { label: 'العميل وافق — حوّله لأمر بيع', icon: Check, hidden: !canUpdate || !['draft', 'sent'].includes(q.status), onSelect: () => run(accept(q.id), (r) => `اتعمل أمر البيع ${r.data.order.number}`) },
            { label: 'العميل رفض', icon: X, hidden: !canUpdate || !['draft', 'sent'].includes(q.status), danger: true, onSelect: () => setRejecting(q) },
          ]}
        />
      ),
    },
  ]

  return (
    <>
      <Filters params={params} setParam={setParam} statuses={QUOTE_STATUS} placeholder="ابحث برقم العرض أو العميل">
        <select className="control w-auto" value={params.source ?? ''} onChange={(e) => setParam('source', e.target.value)} aria-label="المصدر">
          <option value="">كل المصادر</option>
          <option value="manual">من المبيعات</option>
          <option value="calculator">من حاسبة الموقع</option>
        </select>
      </Filters>
      <Table query={query} columns={columns} noun="عرض" />
      <Prompt
        open={rejecting !== null}
        onClose={() => setRejecting(null)}
        title={`رفض ${rejecting?.number ?? ''}`}
        description={rejecting?.customer?.name}
        label="سبب الرفض (بيساعد في التسعير بعد كده)"
        multiline
        confirmLabel="تسجيل الرفض"
        busy={rejectState.isLoading}
        onConfirm={async (reason) => (await run(reject({ id: rejecting.id, reason }), 'اتسجل الرفض')) && setRejecting(null)}
      />
    </>
  )
}

/* Orders -------------------------------------------------------------------------- */

function OrderDetail({ id, onClose }) {
  const { data: o } = useGetOrderQuery(id, { skip: !id })
  return (
    <Modal open={Boolean(id)} onClose={onClose} size="lg" title={o ? `أمر البيع ${o.number}` : 'أمر البيع'} description={o ? `${o.customer?.name} — التسليم ${dayMonth(o.delivery_date)}` : ''}>
      {o ? (
        <div className="flex flex-col gap-5">
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-fg-3">الحالة</dt>
              <dd className="mt-1">
                <Status map={ORDER_STATUS} value={o.status} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-fg-3">جه من</dt>
              <dd className="mt-1 num">{o.quote?.number ?? o.web_order?.number ?? 'مباشر'}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-3">أوامر الشغل</dt>
              <dd className="mt-1 num">{o.work_orders.total ? `${o.work_orders.done} من ${o.work_orders.total} جاهز` : '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-3">الفاتورة</dt>
              <dd className="mt-1 num">{o.invoice?.number ?? '—'}</dd>
            </div>
          </dl>
          <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line">
            <table className="table">
              <thead>
                <tr>
                  <th>الصنف</th>
                  <th className="cell-end">الكمية</th>
                  <th className="cell-end">السعر</th>
                </tr>
              </thead>
              <tbody>
                {o.items.map((it) => (
                  <tr key={it.product_id}>
                    <td>{it.description}</td>
                    <td className="cell-end num">
                      {number(it.quantity)} <span className="text-xs text-fg-3">{it.product?.unit}</span>
                    </td>
                    <td className="cell-end num">{amount(it.unit_price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm">
            الإجمالي شامل الضريبة <span className="num font-medium">{money(o.total)}</span>
          </p>
        </div>
      ) : (
        <div className="skeleton h-40" />
      )}
    </Modal>
  )
}

export function OrdersTab() {
  const [params, setParam] = useListParams()
  const query = useGetOrdersQuery({ search: params.search, status: params.status, channel: params.channel, page: params.page })
  const canUpdate = useCan('sales', 'update')
  const canInvoice = useCan('sales', 'create')
  const run = useRun()
  const [confirm] = useConfirmOrderMutation()
  const [invoice] = useInvoiceOrderMutation()
  const [cancel] = useCancelOrderMutation()
  const [viewing, setViewing] = useState(null)

  const columns = [
    docNumber('number'),
    customerCol,
    { key: 'channel', header: 'القناة', render: (o) => <span className="text-fg-2">{CHANNEL[o.channel]}</span> },
    { key: 'delivery_date', header: 'التسليم', render: (o) => <span className="whitespace-nowrap text-fg-2">{dayMonth(o.delivery_date)}</span> },
    {
      key: 'work',
      header: 'الإنتاج',
      render: (o) =>
        o.work_orders.total ? (
          <span className="num whitespace-nowrap text-fg-2">
            {o.work_orders.done}/{o.work_orders.total} جاهز
          </span>
        ) : (
          <span className="text-fg-3">—</span>
        ),
    },
    totalCol,
    { key: 'status', header: 'الحالة', render: (o) => <Status map={ORDER_STATUS} value={o.status} /> },
    {
      key: 'actions',
      header: <span className="sr-only">إجراءات</span>,
      align: 'end',
      render: (o) => (
        <Menu
          label={`إجراءات ${o.number}`}
          items={[
            { label: 'التفاصيل', icon: Eye, onSelect: () => setViewing(o.id) },
            { label: 'تأكيد وبدء التنفيذ', icon: FileCheck2, hidden: !canUpdate || o.status !== 'open', onSelect: () => run(confirm(o.id), `اتأكد ${o.number} واتفتحت أوامر الشغل`) },
            { label: 'إصدار الفاتورة', icon: Receipt, hidden: !canInvoice || o.status !== 'confirmed', onSelect: () => run(invoice(o.id), (r) => `صدرت الفاتورة ${r.data.number}`) },
            { label: 'إلغاء الأمر', icon: Ban, danger: true, hidden: !canUpdate || o.status !== 'open', onSelect: () => run(cancel(o.id), `اتلغى ${o.number}`) },
          ]}
        />
      ),
    },
  ]

  return (
    <>
      <Filters params={params} setParam={setParam} statuses={ORDER_STATUS} placeholder="ابحث برقم الأمر أو العميل">
        <select className="control w-auto" value={params.channel ?? ''} onChange={(e) => setParam('channel', e.target.value)} aria-label="القناة">
          <option value="">كل القنوات</option>
          <option value="direct">مباشر</option>
          <option value="web">الموقع</option>
        </select>
      </Filters>
      <Table query={query} columns={columns} noun="أمر" />
      <OrderDetail id={viewing} onClose={() => setViewing(null)} />
    </>
  )
}

/* Returns -------------------------------------------------------------------------- */

export function ReturnsTab() {
  const [params, setParam] = useListParams()
  const query = useGetReturnsQuery({ search: params.search, page: params.page })
  const columns = [
    docNumber('number'),
    { key: 'invoice', header: 'على الفاتورة', render: (x) => <span className="num text-fg-2">{x.invoice?.number}</span> },
    customerCol,
    { key: 'date', header: 'التاريخ', render: (x) => <span className="whitespace-nowrap text-fg-2">{dayMonth(x.date)}</span> },
    { key: 'items', header: 'الأصناف', render: (x) => <div className="max-w-[260px] truncate text-fg-2">{x.items.map((it) => `${it.description} × ${number(it.quantity)}`).join('، ')}</div> },
    { key: 'reason', header: 'السبب', render: (x) => <div className="max-w-[220px] truncate text-fg-2">{x.reason}</div> },
    totalCol,
  ]
  return (
    <>
      <div className="mb-4">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث برقم المرتجع أو الفاتورة" />
      </div>
      <Table query={query} columns={columns} noun="مرتجع" />
    </>
  )
}
