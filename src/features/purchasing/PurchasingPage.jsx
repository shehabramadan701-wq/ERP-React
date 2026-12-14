import { useEffect, useState } from 'react'
import { Plus, Send, Check, X, PackageOpen, FileText, Banknote, Eye } from 'lucide-react'
import {
  useGetPurchaseOrdersQuery,
  useGetPurchaseOrderQuery,
  useCreatePurchaseOrderMutation,
  usePurchaseOrderActionMutation,
  useGetBillsQuery,
  usePayBillMutation,
  useGetSuppliersQuery,
} from '../../api/operationsApi'
import { useListParams } from '../../lib/hooks'
import { useRun } from '../../lib/useRun'
import { amount, money, number, compact, dayMonth } from '../../lib/format'
import { PO_STATUS, BILL_STATUS } from '../../lib/labels'
import { PageHeader } from '../../components/ui/PageHeader'
import { Tabs, useTab } from '../../components/ui/Tabs'
import { SearchInput } from '../../components/ui/SearchInput'
import { DataTable } from '../../components/ui/DataTable'
import { Pagination } from '../../components/ui/Pagination'
import { Status } from '../../components/ui/Status'
import { Menu } from '../../components/ui/Menu'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { Prompt } from '../../components/ui/Prompt'
import { QueryError } from '../../components/ui/QueryError'
import { LinesEditor, newLine } from '../../components/documents/LinesEditor'
import { TotalsBlock } from '../../components/documents/TotalsBlock'
import { fieldError } from '../../api/errors'
import { CASH_ACCOUNTS } from '../../domain/accounts'
import { useGetAccountsQuery } from '../accounting/accountingApi'
import { useGetProductsQuery } from '../products/productsApi'
import { useCan } from '../auth/useCan'

const TABS = [
  { id: 'orders', label: 'أوامر الشراء' },
  { id: 'bills', label: 'فواتير الموردين' },
  { id: 'suppliers', label: 'الموردون' },
]

export default function PurchasingPage() {
  const [tab, setTab] = useTab(TABS)
  const [creating, setCreating] = useState(false)
  const canCreate = useCan('purchasing', 'create')
  return (
    <>
      <PageHeader
        title="المشتريات"
        description="أمر الشراء بيتعمل، يتعتمد من المدير، يتستلم في المخزن، وبعدها تتسجل فاتورة المورد وتتدفع. كل خطوة بتتقيد في الحسابات."
        actions={
          tab === 'orders' && canCreate ? (
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
              <Plus />
              أمر شراء جديد
            </button>
          ) : null
        }
      />
      <Tabs tabs={TABS} current={tab} onSelect={setTab} />
      {tab === 'orders' ? <Orders /> : tab === 'bills' ? <Bills /> : <Suppliers />}
      <PurchaseOrderForm open={creating} onClose={() => setCreating(false)} />
    </>
  )
}

function Orders() {
  const [params, setParam] = useListParams()
  const { data, isLoading, isFetching, error, refetch } = useGetPurchaseOrdersQuery({ search: params.search, status: params.status, page: params.page })
  const [act, state] = usePurchaseOrderActionMutation()
  const canCreate = useCan('purchasing', 'create')
  const canApprove = useCan('purchasing', 'approve')
  const canReceive = useCan('purchasing', 'update')
  const canBill = useCan('accounting', 'create')
  const run = useRun()
  const [rejecting, setRejecting] = useState(null)
  const [receiving, setReceiving] = useState(null)
  const [viewing, setViewing] = useState(null)
  const counts = data?.counts ?? {}

  const columns = [
    { key: 'number', header: 'الرقم', render: (po) => <span className="num whitespace-nowrap text-fg-2">{po.number}</span> },
    { key: 'supplier', header: 'المورد', render: (po) => <div className="min-w-[180px] max-w-[240px] truncate">{po.supplier?.name}</div> },
    { key: 'date', header: 'التاريخ', render: (po) => <span className="whitespace-nowrap text-fg-2">{dayMonth(po.date)}</span> },
    {
      key: 'expected',
      header: 'الوصول المتوقع',
      render: (po) => <span className={`whitespace-nowrap ${po.late ? 'text-bad' : 'text-fg-2'}`}>{dayMonth(po.expected_date)}{po.late ? '، متأخر' : ''}</span>,
    },
    {
      key: 'received',
      header: 'المستلم',
      render: (po) => (['partial', 'received', 'billed'].includes(po.status) ? <span className="num text-fg-2">{po.received_pct}%</span> : <span className="text-fg-3">—</span>),
    },
    { key: 'total', header: 'الإجمالي', align: 'end', render: (po) => <span className="num">{amount(po.total)}</span> },
    { key: 'status', header: 'الحالة', render: (po) => <Status map={PO_STATUS} value={po.status} /> },
    {
      key: 'actions',
      header: <span className="sr-only">إجراءات</span>,
      align: 'end',
      render: (po) => (
        <Menu
          label={`إجراءات ${po.number}`}
          items={[
            { label: 'التفاصيل', icon: Eye, onSelect: () => setViewing(po.id) },
            { label: 'إرسال للاعتماد', icon: Send, hidden: !canCreate || po.status !== 'draft', onSelect: () => run(act({ id: po.id, action: 'submit' }), `${po.number} مستني الاعتماد`) },
            { label: 'اعتماد', icon: Check, hidden: !canApprove || po.status !== 'pending', onSelect: () => run(act({ id: po.id, action: 'approve' }), `اتعتمد ${po.number}`) },
            { label: 'رفض', icon: X, danger: true, hidden: !canApprove || po.status !== 'pending', onSelect: () => setRejecting(po) },
            { label: 'استلام البضاعة', icon: PackageOpen, hidden: !canReceive || !['approved', 'partial'].includes(po.status), onSelect: () => setReceiving(po.id) },
            { label: 'تسجيل فاتورة المورد', icon: FileText, hidden: !canBill || !['received', 'partial'].includes(po.status), onSelect: () => run(act({ id: po.id, action: 'bill' }), (r) => `اتسجلت ${r.data.number}`) },
          ]}
        />
      ),
    },
  ]

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="الحالة">
        {[['', 'الكل'], ...Object.entries(PO_STATUS).map(([k, v]) => [k, v.label])].map(([s, label]) => (
          <button key={s || 'all'} type="button" className={`btn btn-sm ${(params.status ?? '') === s ? 'btn-secondary' : 'btn-ghost'}`} aria-pressed={(params.status ?? '') === s} onClick={() => setParam('status', s)}>
            {label}
            {s && counts[s] ? <span className="num text-2xs text-fg-3">{counts[s]}</span> : null}
          </button>
        ))}
      </div>
      <div className="mb-4">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث برقم الأمر أو المورد" />
      </div>
      {error && !data ? (
        <QueryError error={error} onRetry={refetch} />
      ) : (
        <div className="panel overflow-hidden">
          <DataTable columns={columns} rows={data?.data} isLoading={isLoading} isFetching={isFetching} />
          <Pagination meta={data?.meta} onPage={(p) => setParam('page', p)} noun="أمر" />
        </div>
      )}
      <Prompt
        open={rejecting !== null}
        onClose={() => setRejecting(null)}
        title={`رفض ${rejecting?.number ?? ''}`}
        description={rejecting?.supplier?.name}
        label="السبب"
        multiline
        confirmLabel="رفض الأمر"
        busy={state.isLoading}
        error={state.error?.errors?.reason?.[0]}
        onConfirm={async (reason) => (await run(act({ id: rejecting.id, action: 'reject', reason }), 'اترفض الأمر')) && setRejecting(null)}
      />
      <ReceiveForm id={receiving} onClose={() => setReceiving(null)} />
      <PurchaseOrderDetail id={viewing} onClose={() => setViewing(null)} />
    </>
  )
}

function PurchaseOrderDetail({ id, onClose }) {
  const { data: po } = useGetPurchaseOrderQuery(id, { skip: !id })
  return (
    <Modal open={Boolean(id)} onClose={onClose} size="lg" title={po ? `أمر الشراء ${po.number}` : 'أمر شراء'} description={po ? `${po.supplier?.name}، عمله ${po.created_by}${po.approved_by ? `، واعتمده ${po.approved_by}` : ''}` : ''}>
      {po ? (
        <div className="flex flex-col gap-4">
          {po.reject_reason ? <p className="text-sm text-bad">اترفض: {po.reject_reason}</p> : null}
          <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line">
            <table className="table">
              <thead>
                <tr>
                  <th>الصنف</th>
                  <th className="cell-end">المطلوب</th>
                  <th className="cell-end">المستلم</th>
                  <th className="cell-end">سعر الشراء</th>
                </tr>
              </thead>
              <tbody>
                {po.items.map((it) => (
                  <tr key={it.product_id}>
                    <td>{it.description}</td>
                    <td className="cell-end num">
                      {number(it.quantity)} <span className="text-xs text-fg-3">{it.unit}</span>
                    </td>
                    <td className="cell-end num">{it.received ? number(it.received) : '—'}</td>
                    <td className="cell-end num">{amount(it.unit_price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm">
            الإجمالي شامل الضريبة <span className="num font-medium">{money(po.total)}</span>
            {po.bill ? <span className="text-fg-3">، فاتورة المورد {po.bill.number}</span> : null}
          </p>
        </div>
      ) : (
        <div className="skeleton h-48" />
      )}
    </Modal>
  )
}

function ReceiveForm({ id, onClose }) {
  const { data: po } = useGetPurchaseOrderQuery(id, { skip: !id })
  const [act, state] = usePurchaseOrderActionMutation()
  const run = useRun()
  const [qty, setQty] = useState({})
  useEffect(() => {
    if (po && id) setQty(Object.fromEntries(po.items.map((it) => [it.product_id, String(it.left)])))
  }, [po, id])
  return (
    <Modal
      open={Boolean(id)}
      onClose={onClose}
      size="lg"
      title={po ? `استلام ${po.number}` : 'استلام'}
      description="اكتب اللي وصل فعلًا. الباقي يفضل مفتوح لحد ما ييجي. البضاعة بتدخل المخزن الرئيسي بسعر الشراء."
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={state.isLoading || !po}
            onClick={async () => (await run(act({ id, action: 'receive', lines: po.items.map((it) => ({ product_id: it.product_id, quantity: Number(qty[it.product_id]) || 0 })) }), 'اتسجل الاستلام ودخلت البضاعة المخزن')) && onClose()}
          >
            تسجيل الاستلام
          </button>
        </>
      }
    >
      {po ? (
        <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line">
          <table className="table">
            <thead>
              <tr>
                <th>الصنف</th>
                <th className="cell-end">المطلوب</th>
                <th className="cell-end">وصل قبل كده</th>
                <th className="cell-end w-36">وصل دلوقتي</th>
              </tr>
            </thead>
            <tbody>
              {po.items.map((it, i) => (
                <tr key={it.product_id}>
                  <td>
                    {it.description}
                    {fieldError(state.error, `lines.${i}.quantity`) ? <p className="field-error">{fieldError(state.error, `lines.${i}.quantity`)}</p> : null}
                  </td>
                  <td className="cell-end num">{number(it.quantity)}</td>
                  <td className="cell-end num text-fg-3">{it.received ? number(it.received) : '—'}</td>
                  <td className="cell-end">
                    <input className="control num" type="number" min="0" max={it.left} disabled={!it.left} value={qty[it.product_id] ?? ''} onChange={(e) => setQty((q) => ({ ...q, [it.product_id]: e.target.value }))} aria-label={`الكمية المستلمة من ${it.description}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="skeleton h-40" />
      )}
    </Modal>
  )
}

function PurchaseOrderForm({ open, onClose }) {
  const run = useRun()
  const { data: suppliers } = useGetSuppliersQuery(undefined, { skip: !open })
  const { data: products } = useGetProductsQuery({ per_page: 100 }, { skip: !open })
  const [create, state] = useCreatePurchaseOrderMutation()
  const [supplierId, setSupplierId] = useState('')
  const [days, setDays] = useState('5')
  const [lines, setLines] = useState(() => [newLine()])
  useEffect(() => {
    if (!open) return
    state.reset()
    setSupplierId('')
    setDays('5')
    setLines([newLine()])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  // What a supplier is bought from: materials for the press and ready goods for resale.
  const buyable = (products?.data ?? []).filter((p) => ['material', 'stocked'].includes(p.type) && !p.vendor).map((p) => ({ ...p, line: p.type === 'material' ? 'print' : 'ads', line_label: p.type === 'material' ? 'خامات' : 'منتجات جاهزة', min_qty: 1 }))
  const submit = async (submitNow) => {
    const done = await run(
      create({ supplier_id: supplierId, expected_days: days, submit: submitNow, items: lines.map((l) => ({ product_id: Number(l.product_id), quantity: Number(l.quantity), unit_price: Number(l.unit_price) })) }),
      (r) => (submitNow ? `${r.data.number} اتبعت للاعتماد` : `اتحفظ ${r.data.number} كمسودة`),
    )
    if (done) onClose()
  }
  const err = (k) => fieldError(state.error, k)
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="أمر شراء جديد"
      description="السعر المقترح هو آخر سعر تكلفة. المدير بيعتمد الأمر قبل ما يتبعت للمورد."
      footer={
        <>
          <button type="button" className="btn btn-ghost me-auto" onClick={onClose}>
            إلغاء
          </button>
          <button type="button" className="btn btn-secondary" disabled={state.isLoading} onClick={() => submit(false)}>
            حفظ كمسودة
          </button>
          <button type="button" className="btn btn-primary" disabled={state.isLoading} onClick={() => submit(true)}>
            إرسال للاعتماد
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Field label="المورد" error={err('supplier_id')}>
          <select className="control" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">اختر المورد</option>
            {suppliers?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}، {s.category}
              </option>
            ))}
          </select>
        </Field>
        <Field label="يوصل خلال (يوم)">
          <input className="control num" type="number" min="1" value={days} onChange={(e) => setDays(e.target.value)} />
        </Field>
      </div>
      <div className="mt-6">
        <LinesEditor lines={lines} onChange={setLines} products={buyable} priceOf={(p) => p.cost_price} errorFor={err} />
      </div>
      <div className="mt-4 flex justify-end">
        <TotalsBlock lines={lines} />
      </div>
    </Modal>
  )
}

function Bills() {
  const [params, setParam] = useListParams()
  const { data, isLoading, isFetching, error, refetch } = useGetBillsQuery({ search: params.search, status: params.status, page: params.page })
  const [pay, state] = usePayBillMutation()
  const canPay = useCan('accounting', 'create')
  const run = useRun()
  const [paying, setPaying] = useState(null)
  const [account, setAccount] = useState('1102')
  const { data: accounts } = useGetAccountsQuery(undefined, { skip: !paying })
  const columns = [
    { key: 'number', header: 'الرقم', render: (b) => <span className="num whitespace-nowrap text-fg-2">{b.number}</span> },
    { key: 'supplier', header: 'المورد', render: (b) => <div className="min-w-[180px] max-w-[240px] truncate">{b.supplier?.name}</div> },
    { key: 'po', header: 'أمر الشراء', render: (b) => <span className="num text-fg-2">{b.purchase_order?.number ?? '—'}</span> },
    { key: 'due', header: 'الاستحقاق', render: (b) => <span className={`whitespace-nowrap ${b.status === 'overdue' ? 'text-bad' : 'text-fg-2'}`}>{dayMonth(b.due_date)}</span> },
    { key: 'total', header: 'الإجمالي', align: 'end', render: (b) => <span className="num">{amount(b.total)}</span> },
    { key: 'balance', header: 'المتبقي', align: 'end', render: (b) => <span className={`num ${b.balance ? '' : 'text-fg-3'}`}>{b.balance ? amount(b.balance) : '—'}</span> },
    { key: 'status', header: 'الحالة', render: (b) => <Status map={BILL_STATUS} value={b.status} /> },
    {
      key: 'actions',
      header: <span className="sr-only">إجراءات</span>,
      align: 'end',
      render: (b) => <Menu label={`إجراءات ${b.number}`} items={[{ label: 'سداد', icon: Banknote, hidden: !canPay, disabled: !b.balance, onSelect: () => setPaying(b) }]} />,
    },
  ]
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث برقم الفاتورة أو المورد" />
        <select className="control w-auto min-w-40" value={params.status ?? ''} onChange={(e) => setParam('status', e.target.value)} aria-label="الحالة">
          <option value="">كل الحالات</option>
          <option value="open">لسه عليها فلوس</option>
          {Object.entries(BILL_STATUS).map(([k, v]) => (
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
      <Prompt
        open={paying !== null}
        onClose={() => setPaying(null)}
        title={`سداد ${paying?.number ?? ''}`}
        description={paying ? `${paying.supplier?.name}، المتبقي ${money(paying.balance)}` : ''}
        label="المبلغ (ج.م)"
        type="number"
        initial={paying ? String(paying.balance) : ''}
        confirmLabel="تسجيل السداد"
        busy={state.isLoading}
        error={state.error?.errors?.amount?.[0]}
        onConfirm={async (value) => (await run(pay({ id: paying.id, amount: value, account }), `اتسجل سداد ${paying.number}`)) && setPaying(null)}
      >
        <Field label="من حساب">
          <select className="control" value={account} onChange={(e) => setAccount(e.target.value)}>
            {accounts
              ?.filter((a) => CASH_ACCOUNTS.includes(a.code))
              .map((a) => (
                <option key={a.code} value={a.code}>
                  {a.name}
                </option>
              ))}
          </select>
        </Field>
      </Prompt>
    </>
  )
}

function Suppliers() {
  const { data, isLoading, isFetching, error, refetch } = useGetSuppliersQuery()
  const columns = [
    {
      key: 'name',
      header: 'المورد',
      render: (s) => (
        <div className="min-w-[200px]">
          <div>{s.name}</div>
          <div className="text-2xs text-fg-3">
            {s.category}، {s.city}
          </div>
        </div>
      ),
    },
    { key: 'phone', header: 'التليفون', render: (s) => <span className="num ltr text-fg-2">{s.phone}</span> },
    { key: 'terms', header: 'السداد', render: (s) => <span className="text-fg-2">{s.payment_terms} يوم</span> },
    { key: 'open', header: 'أوامر مفتوحة', align: 'end', render: (s) => <span className="num text-fg-2">{s.open_orders || '—'}</span> },
    { key: 'purchases', header: 'مشتريات 12 شهر', align: 'end', render: (s) => <span className="num">{s.purchases_12m ? compact(s.purchases_12m) : '—'}</span> },
    {
      key: 'balance',
      header: 'المستحق له',
      align: 'end',
      render: (s) => (
        <div className="whitespace-nowrap">
          <span className={`num ${s.balance ? '' : 'text-fg-3'}`}>{s.balance ? amount(s.balance) : '—'}</span>
          {s.overdue > 0 ? <div className="text-2xs text-bad">متأخر {compact(s.overdue)}</div> : null}
        </div>
      ),
    },
  ]
  if (error && !data) return <QueryError error={error} onRetry={refetch} />
  return (
    <div className="panel overflow-hidden">
      <DataTable columns={columns} rows={data} isLoading={isLoading} isFetching={isFetching} skeletonRows={6} />
    </div>
  )
}
