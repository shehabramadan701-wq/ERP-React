import { useState } from 'react'
import { Banknote, Undo2 } from 'lucide-react'
import { useGetInvoicesQuery, useGetInvoiceSummaryQuery } from './accountingApi'
import { PaymentForm } from './PaymentForm'
import { ReturnForm } from '../sales/ReturnForm'
import { useListParams } from '../../lib/hooks'
import { number, amount, compact, money, dayMonth, days, count } from '../../lib/format'
import { INVOICE_STATUS } from '../../lib/labels'
import { SearchInput } from '../../components/ui/SearchInput'
import { DataTable } from '../../components/ui/DataTable'
import { Pagination } from '../../components/ui/Pagination'
import { Status } from '../../components/ui/Status'
import { Menu } from '../../components/ui/Menu'
import { QueryError } from '../../components/ui/QueryError'
import { SegmentedBar } from '../../components/charts/SegmentedBar'
import { useCan } from '../auth/useCan'

const INVOICE_FORMS = ['فاتورة واحدة', 'فاتورتين', 'فواتير', 'فاتورة']

function Receivables() {
  const { data } = useGetInvoiceSummaryQuery()
  if (!data) return <div className="skeleton mb-6 h-[184px]" />
  return (
    <section className="panel mb-6 grid gap-8 p-6 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]" aria-labelledby="receivables">
      <div>
        <h2 id="receivables" className="font-sans text-sm font-normal text-fg-2">
          المستحق من العملاء
        </h2>
        <p className="mt-2 flex items-baseline gap-2">
          <span className="font-display text-[2.5rem] font-medium leading-none tracking-[-0.02em]">{number(data.receivables)}</span>
          <span className="text-sm text-fg-3">ج.م</span>
        </p>
        <p className="mt-3 text-xs leading-relaxed text-fg-3">
          موزعة على {count(data.open_count, INVOICE_FORMS)} مفتوحة. صدر هذا الشهر <span className="text-fg-2">{compact(data.issued_this_month)} ج.م</span> في{' '}
          {count(data.issued_this_month_count, INVOICE_FORMS)}.
        </p>
      </div>
      <div className="self-center">
        <div className="mb-3 text-xs text-fg-3">عمر المستحقات</div>
        <SegmentedBar parts={data.aging.map((b) => ({ label: b.label, value: b.amount }))} format={money} label="توزيع المستحقات حسب مدة التأخير" />
      </div>
    </section>
  )
}

export function InvoicesTab() {
  const [params, setParam] = useListParams()
  const query = { search: params.search, status: params.status, page: params.page }
  const { data, isLoading, isFetching, error, refetch } = useGetInvoicesQuery(query)
  const [paying, setPaying] = useState(null)
  const [returning, setReturning] = useState(null)
  const canCollect = useCan('accounting', 'create')
  const canReturn = useCan('sales', 'create')

  const columns = [
    { key: 'number', header: 'رقم الفاتورة', render: (i) => <span className="num whitespace-nowrap text-fg-2">{i.number}</span> },
    { key: 'customer', header: 'العميل', render: (i) => <div className="min-w-[200px] max-w-[280px] truncate">{i.customer?.name}</div> },
    { key: 'issue_date', header: 'الإصدار', render: (i) => <span className="whitespace-nowrap text-fg-2">{dayMonth(i.issue_date)}</span> },
    {
      key: 'due_date',
      header: 'الاستحقاق',
      render: (i) => (
        <span className="whitespace-nowrap text-fg-2">
          {dayMonth(i.due_date)}
          {i.status === 'overdue' ? <span className="ms-2 text-2xs text-bad">متأخرة {days(i.days_overdue)}</span> : null}
        </span>
      ),
    },
    { key: 'total', header: 'الإجمالي', align: 'end', render: (i) => <span className="num">{amount(i.total)}</span> },
    {
      key: 'balance',
      header: 'المتبقي',
      align: 'end',
      render: (i) => <span className={`num ${i.balance === 0 ? 'text-fg-3' : ''}`}>{i.balance === 0 ? '—' : amount(i.balance)}</span>,
    },
    { key: 'status', header: 'الحالة', render: (i) => <Status map={INVOICE_STATUS} value={i.status} /> },
    {
      key: 'actions',
      header: <span className="sr-only">إجراءات</span>,
      align: 'end',
      render: (i) => (
        <Menu
          label={`إجراءات ${i.number}`}
          items={[
            { label: 'تسجيل دفعة', icon: Banknote, hidden: !canCollect, disabled: i.balance === 0 || i.status === 'draft', onSelect: () => setPaying(i) },
            { label: 'مرتجع على الفاتورة', icon: Undo2, hidden: !canReturn, disabled: i.status === 'draft', onSelect: () => setReturning(i.id) },
          ]}
        />
      ),
    },
  ]

  return (
    <>
      <Receivables />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث برقم الفاتورة أو العميل" />
        <select className="control w-auto min-w-40" value={params.status ?? ''} onChange={(e) => setParam('status', e.target.value)} aria-label="الحالة">
          <option value="">كل الحالات</option>
          {Object.entries(INVOICE_STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </div>
      {error && !data ? (
        <QueryError error={error} onRetry={refetch} />
      ) : (
        <div className="panel overflow-hidden">
          <DataTable columns={columns} rows={data?.data} isLoading={isLoading} isFetching={isFetching} />
          <Pagination meta={data?.meta} onPage={(p) => setParam('page', p)} noun="فاتورة" />
        </div>
      )}
      <PaymentForm invoice={paying} onClose={() => setPaying(null)} />
      <ReturnForm open={returning !== null} invoiceId={returning} onClose={() => setReturning(null)} />
    </>
  )
}
