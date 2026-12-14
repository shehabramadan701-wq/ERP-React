import { useEffect, useMemo, useState } from 'react'
import { Plus, Pencil } from 'lucide-react'
import { useGetCustomerListQuery, useGetCustomerQuery, useCreateCustomerMutation, useUpdateCustomerMutation } from '../../api/operationsApi'
import { useListParams, useForm } from '../../lib/hooks'
import { useRun } from '../../lib/useRun'
import { amount, money, number, compact, dayMonth, date } from '../../lib/format'
import { PageHeader } from '../../components/ui/PageHeader'
import { SearchInput } from '../../components/ui/SearchInput'
import { DataTable } from '../../components/ui/DataTable'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { Menu } from '../../components/ui/Menu'
import { QueryError } from '../../components/ui/QueryError'
import { StatStrip, Stat } from '../../components/ui/Stat'
import { useCan } from '../auth/useCan'

const TYPE = { company: 'شركة', individual: 'فرد' }
const KIND = { invoice: 'فاتورة', payment: 'تحصيل', return: 'مرتجع' }
const SORTS = { balance: 'الأعلى مديونية', sales: 'الأكثر شراءً', recent: 'آخر تعامل' }

export default function CustomersPage() {
  const [params, setParam] = useListParams()
  const { data, isLoading, isFetching, error, refetch } = useGetCustomerListQuery()
  const [editing, setEditing] = useState(null)
  const [viewing, setViewing] = useState(null)
  const canCreate = useCan('customers', 'create')
  const canUpdate = useCan('customers', 'update')

  const rows = useMemo(() => {
    const sort = params.sort ?? 'balance'
    const q = (params.search ?? '').trim()
    return (data ?? [])
      .filter((c) => (!params.type || c.type === params.type) && (!q || c.name.includes(q) || c.code.includes(q) || c.phone.includes(q)))
      .toSorted((a, b) => (sort === 'sales' ? b.sales_12m - a.sales_12m : sort === 'recent' ? String(b.last_invoice_date).localeCompare(String(a.last_invoice_date)) : b.balance - a.balance))
  }, [data, params.search, params.type, params.sort])

  const companies = data?.filter((c) => c.type === 'company') ?? []
  const owed = data?.reduce((s, c) => s + c.balance, 0) ?? 0
  const overdue = data?.reduce((s, c) => s + c.overdue, 0) ?? 0

  const columns = [
    { key: 'code', header: 'الكود', render: (c) => <span className="num text-fg-2">{c.code}</span> },
    {
      key: 'name',
      header: 'العميل',
      render: (c) => (
        <div className="min-w-[200px] max-w-[280px]">
          <div className="truncate">{c.name}</div>
          <div className="text-2xs text-fg-3">
            {TYPE[c.type]} — {c.city}
          </div>
        </div>
      ),
    },
    { key: 'phone', header: 'الموبايل', render: (c) => <span className="num ltr text-fg-2">{c.phone}</span> },
    { key: 'terms', header: 'السداد', render: (c) => <span className="text-fg-2">{c.type === 'company' ? `${c.payment_terms} يوم` : 'عند الاستلام'}</span> },
    { key: 'sales', header: 'مبيعات 12 شهر', align: 'end', render: (c) => <span className="num">{c.sales_12m ? compact(c.sales_12m) : '—'}</span> },
    {
      key: 'balance',
      header: 'الرصيد',
      align: 'end',
      render: (c) => (
        <div className="whitespace-nowrap">
          <span className={`num ${c.balance ? '' : 'text-fg-3'}`}>{c.balance ? amount(c.balance) : '—'}</span>
          {c.overdue > 0 ? <div className="text-2xs text-bad">متأخر {compact(c.overdue)}</div> : null}
        </div>
      ),
    },
    { key: 'last', header: 'آخر فاتورة', render: (c) => <span className="whitespace-nowrap text-fg-2">{dayMonth(c.last_invoice_date)}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">إجراءات</span>,
      align: 'end',
      render: (c) => (
        <div onClick={(e) => e.stopPropagation()}>
          <Menu label={`إجراءات ${c.name}`} items={[{ label: 'تعديل البيانات', icon: Pencil, hidden: !canUpdate, onSelect: () => setEditing(c) }]} />
        </div>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title="العملاء"
        description="الشركات بتشتري بأسعار الشركات وعلى فترة سداد، والأفراد بسعر القطاعي والدفع عند الاستلام. اضغط على أي عميل تشوف كشف حسابه."
        actions={
          canCreate ? (
            <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
              <Plus />
              عميل جديد
            </button>
          ) : null
        }
      />
      <StatStrip>
        <Stat label="العملاء" value={number(data?.length ?? 0)} note={`${companies.length} شركة و${(data?.length ?? 0) - companies.length} فرد`} />
        <Stat label="مستحق على العملاء" value={compact(owed)} unit="ج.م" />
        <Stat label="منه متأخر" value={compact(overdue)} unit="ج.م" tone={overdue ? 'bad' : undefined} />
        <Stat label="عليهم طلبات مفتوحة" value={number(data?.filter((c) => c.open_orders).length ?? 0)} note="أوامر بيع لسه ما اتفوترتش" />
      </StatStrip>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث بالاسم أو الكود أو الموبايل" />
        <select className="control w-auto" value={params.type ?? ''} onChange={(e) => setParam('type', e.target.value)} aria-label="النوع">
          <option value="">شركات وأفراد</option>
          <option value="company">شركات</option>
          <option value="individual">أفراد</option>
        </select>
        <select className="control w-auto" value={params.sort ?? 'balance'} onChange={(e) => setParam('sort', e.target.value)} aria-label="الترتيب">
          {Object.entries(SORTS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      {error && !data ? (
        <QueryError error={error} onRetry={refetch} />
      ) : (
        <div className="panel overflow-hidden">
          <DataTable columns={columns} rows={rows} isLoading={isLoading} isFetching={isFetching} onRowClick={(c) => setViewing(c.id)} />
          <p className="border-t border-line px-4 py-3 text-xs text-fg-3">{number(rows.length)} عميل</p>
        </div>
      )}
      <Statement id={viewing} onClose={() => setViewing(null)} />
      <CustomerForm customer={editing} onClose={() => setEditing(null)} />
    </>
  )
}

function Statement({ id, onClose }) {
  const { data: c } = useGetCustomerQuery(id, { skip: !id })
  return (
    <Modal open={Boolean(id)} onClose={onClose} size="lg" title={c?.name ?? 'كشف حساب'} description={c ? `${c.code} — ${TYPE[c.type]}، ${c.city}` : ''}>
      {c ? (
        <div className="flex flex-col gap-5">
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-fg-3">الرصيد</dt>
              <dd className="num mt-1 font-medium">{money(c.balance)}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-3">متأخر</dt>
              <dd className={`num mt-1 ${c.overdue ? 'text-bad' : ''}`}>{money(c.overdue)}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-3">حد الائتمان</dt>
              <dd className="num mt-1">{c.credit_limit ? money(c.credit_limit) : '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-3">عميل من</dt>
              <dd className="mt-1">{date(c.created_at)}</dd>
            </div>
          </dl>
          <div className="max-h-[50vh] overflow-auto rounded-[var(--radius-md)] border border-line">
            <table className="table">
              <thead className="sticky top-0 bg-surface">
                <tr>
                  <th>التاريخ</th>
                  <th>المستند</th>
                  <th>البيان</th>
                  <th className="cell-end">مدين</th>
                  <th className="cell-end">دائن</th>
                  <th className="cell-end">الرصيد</th>
                </tr>
              </thead>
              <tbody>
                {c.statement.length ? (
                  c.statement.map((r, i) => (
                    <tr key={i}>
                      <td className="whitespace-nowrap text-fg-2">{dayMonth(r.date)}</td>
                      <td className="whitespace-nowrap">
                        <span className="text-2xs text-fg-3">{KIND[r.kind]}</span> <span className="num text-fg-2">{r.reference}</span>
                      </td>
                      <td>
                        <div className="max-w-[220px] truncate text-fg-2">{r.description}</div>
                      </td>
                      <td className="cell-end num">{r.debit ? amount(r.debit) : ''}</td>
                      <td className="cell-end num">{r.credit ? amount(r.credit) : ''}</td>
                      <td className="cell-end num">{amount(r.balance)}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-fg-3">
                      مفيش حركات على العميل لسه.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="skeleton h-60" />
      )}
    </Modal>
  )
}

const blank = { name: '', type: 'company', phone: '', email: '', city: 'القاهرة', payment_terms: '30', credit_limit: '100000' }

function CustomerForm({ customer, onClose }) {
  const run = useRun()
  const isNew = customer && !customer.id
  const [create, createState] = useCreateCustomerMutation()
  const [update, updateState] = useUpdateCustomerMutation()
  const state = isNew ? createState : updateState
  const { values, bind, set, setValues, submitted, errorFor } = useForm(blank)

  useEffect(() => {
    if (!customer) return
    createState.reset()
    updateState.reset()
    setValues(customer.id ? { ...blank, ...customer, email: customer.email ?? '', payment_terms: String(customer.payment_terms), credit_limit: String(customer.credit_limit) } : blank)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer])

  const submit = async (e) => {
    e.preventDefault()
    submitted()
    const done = await run(isNew ? create(values) : update({ ...values, id: customer.id }), isNew ? `اتضاف العميل ${values.name}` : 'اتحفظت البيانات')
    if (done) onClose()
  }
  const err = (k) => errorFor(state.error, k)

  return (
    <Modal
      open={customer !== null}
      onClose={onClose}
      title={isNew ? 'عميل جديد' : 'تعديل بيانات العميل'}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <button type="submit" form="customer-form" className="btn btn-primary" disabled={state.isLoading}>
            {isNew ? 'إضافة العميل' : 'حفظ'}
          </button>
        </>
      }
    >
      <form id="customer-form" noValidate onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="الاسم" error={err('name')} className="sm:col-span-2">
          <input className="control" {...bind('name')} />
        </Field>
        <Field label="النوع" error={err('type')}>
          <select className="control" value={values.type} onChange={(e) => set('type', e.target.value)}>
            <option value="company">شركة — أسعار الشركات وآجل</option>
            <option value="individual">فرد — قطاعي وكاش</option>
          </select>
        </Field>
        <Field label="الموبايل" error={err('phone')}>
          <input className="control num ltr" inputMode="tel" placeholder="01xxxxxxxxx" {...bind('phone')} />
        </Field>
        <Field label="المدينة">
          <input className="control" {...bind('city')} />
        </Field>
        <Field label="البريد الإلكتروني (اختياري)">
          <input className="control ltr" type="email" {...bind('email')} />
        </Field>
        {values.type === 'company' ? (
          <>
            <Field label="مدة السداد (يوم)" error={err('payment_terms')}>
              <input className="control num" type="number" min="0" {...bind('payment_terms')} />
            </Field>
            <Field label="حد الائتمان (ج.م)" error={err('credit_limit')}>
              <input className="control num" type="number" min="0" {...bind('credit_limit')} />
            </Field>
          </>
        ) : null}
      </form>
    </Modal>
  )
}
