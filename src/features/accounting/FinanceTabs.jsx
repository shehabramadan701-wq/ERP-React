import { useEffect } from 'react'
import { useGetTreasuryQuery, useCreateTransferMutation, useGetVouchersQuery, useCreateVoucherMutation, useGetExpensesQuery, useCreateExpenseMutation } from '../../api/operationsApi'
import { useGetAccountsQuery } from './accountingApi'
import { useListParams, useForm } from '../../lib/hooks'
import { useRun } from '../../lib/useRun'
import { amount, money, number, compact, dayMonth, todayIso, monthName } from '../../lib/format'
import { VOUCHER_KIND } from '../../lib/labels'
import { CASH_ACCOUNTS } from '../../domain/accounts'
import { SearchInput } from '../../components/ui/SearchInput'
import { DataTable } from '../../components/ui/DataTable'
import { Pagination } from '../../components/ui/Pagination'
import { Status } from '../../components/ui/Status'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { QueryError } from '../../components/ui/QueryError'
import { Sparkline } from '../../components/charts/Sparkline'
import { BarList } from '../../components/charts/BarList'

function CashSelect({ accounts, ...props }) {
  return (
    <select className="control" {...props}>
      {accounts
        ?.filter((a) => CASH_ACCOUNTS.includes(a.code))
        .map((a) => (
          <option key={a.code} value={a.code}>
            {a.name}
          </option>
        ))}
    </select>
  )
}

/* Treasury ----------------------------------------------------------------------- */

export function TreasuryTab() {
  const { data, error, refetch } = useGetTreasuryQuery()
  if (error && !data) return <QueryError error={error} onRetry={refetch} />
  if (!data) return <div className="skeleton h-96" />
  return (
    <>
      <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="الأرصدة">
        {data.accounts.map((a) => (
          <div key={a.code} className="panel flex flex-col gap-3 p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm text-fg-2">{a.name}</h3>
              <span className="num text-2xs text-fg-3">{a.code}</span>
            </div>
            <div className="flex items-end justify-between gap-3">
              <p className="flex items-baseline gap-1.5">
                <span className="num text-2xl font-medium leading-none">{number(a.balance)}</span>
                <span className="text-xs text-fg-3">ج.م</span>
              </p>
              <Sparkline values={a.trail} width={96} height={32} label={`رصيد ${a.name} آخر 30 يوم`} />
            </div>
            <p className="text-2xs text-fg-3">
              {monthName(todayIso())}: دخل <span className="num text-fg-2">{compact(a.month_in)}</span>، خرج <span className="num text-fg-2">{compact(a.month_out)}</span>
            </p>
          </div>
        ))}
      </section>
      <section className="panel overflow-hidden">
        <h2 className="border-b border-line px-5 py-3.5 text-sm font-medium">آخر حركات الخزينة والبنوك</h2>
        <ul className="divide-y divide-line-soft">
          {data.recent.map((j) => {
            const cash = j.lines.filter((l) => CASH_ACCOUNTS.includes(l.account?.code))
            const net = cash.reduce((s, l) => s + l.debit - l.credit, 0)
            return (
              <li key={j.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                <div className="min-w-0">
                  <div className="truncate">{j.description}</div>
                  <div className="text-2xs text-fg-3">
                    <span className="num">{j.number}</span>، {dayMonth(j.date)}، {cash.map((l) => l.account?.name).join(' و')}
                  </div>
                </div>
                <span className={`num whitespace-nowrap ${net > 0 ? 'text-good' : net < 0 ? '' : 'text-fg-3'}`}>{net === 0 ? 'تحويل' : `${net > 0 ? '+' : '−'}${amount(Math.abs(net))}`}</span>
              </li>
            )
          })}
        </ul>
      </section>
    </>
  )
}

export function TransferForm({ open, onClose }) {
  const run = useRun()
  const { data: accounts } = useGetAccountsQuery(undefined, { skip: !open })
  const [create, state] = useCreateTransferMutation()
  const blank = { from: '1101', to: '1102', amount: '', note: '' }
  const { values, bind, setValues, submitted, errorFor } = useForm(blank)
  useEffect(() => {
    if (open) {
      state.reset()
      setValues(blank)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const err = (k) => errorFor(state.error, k)
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="تحويل بين الحسابات"
      description="إيداع الخزينة في البنك، أو تسوية Paymob للبنك."
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <button type="submit" form="transfer-form" className="btn btn-primary" disabled={state.isLoading}>
            تحويل
          </button>
        </>
      }
    >
      <form
        id="transfer-form"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault()
          submitted()
          if (await run(create(values), `اتحول ${money(Number(values.amount))}`)) onClose()
        }}
      >
        <Field label="من" error={err('from')}>
          <CashSelect accounts={accounts} {...bind('from')} />
        </Field>
        <Field label="إلى" error={err('to')}>
          <CashSelect accounts={accounts} {...bind('to')} />
        </Field>
        <Field label="المبلغ (ج.م)" error={err('amount')}>
          <input className="control num" type="number" min="0" step="0.01" {...bind('amount')} />
        </Field>
        <Field label="ملاحظة (اختياري)">
          <input className="control" {...bind('note')} />
        </Field>
      </form>
    </Modal>
  )
}

/* Vouchers ------------------------------------------------------------------------ */

export function VouchersTab() {
  const [params, setParam] = useListParams()
  const { data, isLoading, isFetching, error, refetch } = useGetVouchersQuery({ search: params.search, kind: params.kind, account: params.account, page: params.page })
  const { data: accounts } = useGetAccountsQuery()
  const columns = [
    { key: 'number', header: 'القيد', render: (v) => <span className="num whitespace-nowrap text-fg-2">{v.number}</span> },
    { key: 'date', header: 'التاريخ', render: (v) => <span className="whitespace-nowrap text-fg-2">{dayMonth(v.date)}</span> },
    { key: 'kind', header: 'النوع', render: (v) => <Status map={VOUCHER_KIND} value={v.kind} /> },
    { key: 'source', header: 'المصدر', render: (v) => <span className="whitespace-nowrap text-fg-2">{v.source}</span> },
    { key: 'description', header: 'البيان', render: (v) => <div className="min-w-[220px] max-w-[340px] truncate">{v.description}</div> },
    { key: 'account', header: 'الحساب', render: (v) => <span className="whitespace-nowrap text-fg-2">{v.account.name}</span> },
    { key: 'amount', header: 'المبلغ', align: 'end', render: (v) => <span className="num">{amount(v.amount)}</span> },
  ]
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث بالبيان أو رقم القيد" />
        <select className="control w-auto" value={params.kind ?? ''} onChange={(e) => setParam('kind', e.target.value)} aria-label="النوع">
          <option value="">قبض وصرف وتحويل</option>
          {Object.entries(VOUCHER_KIND).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <select className="control w-auto" value={params.account ?? ''} onChange={(e) => setParam('account', e.target.value)} aria-label="الحساب">
          <option value="">كل الخزائن والبنوك</option>
          {accounts
            ?.filter((a) => CASH_ACCOUNTS.includes(a.code))
            .map((a) => (
              <option key={a.code} value={a.code}>
                {a.name}
              </option>
            ))}
        </select>
      </div>
      {error && !data ? (
        <QueryError error={error} onRetry={refetch} />
      ) : (
        <div className="panel overflow-hidden">
          <DataTable columns={columns} rows={data?.data} isLoading={isLoading} isFetching={isFetching} />
          <Pagination meta={data?.meta} onPage={(p) => setParam('page', p)} noun="سند" />
        </div>
      )}
    </>
  )
}

export function VoucherForm({ open, onClose }) {
  const run = useRun()
  const { data: accounts } = useGetAccountsQuery(undefined, { skip: !open })
  const [create, state] = useCreateVoucherMutation()
  const blank = { type: 'receipt', account: '1101', counter: '4201', amount: '', description: '', date: todayIso() }
  const { values, bind, setValues, submitted, errorFor } = useForm(blank)
  useEffect(() => {
    if (open) {
      state.reset()
      setValues(blank)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const err = (k) => errorFor(state.error, k)
  const leaves = accounts?.filter((a) => a.code.length === 4 && !CASH_ACCOUNTS.includes(a.code)) ?? []
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="سند قبض أو صرف"
      description="للفلوس اللي مش على فاتورة: إيراد متنوع، تأمين، رد مبلغ. تحصيل الفواتير وسداد الموردين ليهم شاشاتهم."
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <button type="submit" form="voucher-form" className="btn btn-primary" disabled={state.isLoading}>
            تسجيل السند
          </button>
        </>
      }
    >
      <form
        id="voucher-form"
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault()
          submitted()
          if (await run(create(values), 'اتسجل السند')) onClose()
        }}
      >
        <Field label="النوع">
          <select className="control" {...bind('type')}>
            <option value="receipt">قبض (فلوس داخلة)</option>
            <option value="payment">صرف (فلوس خارجة)</option>
          </select>
        </Field>
        <Field label="التاريخ">
          <input className="control num" type="date" {...bind('date')} />
        </Field>
        <Field label={values.type === 'receipt' ? 'دخلت في' : 'خرجت من'} error={err('account')}>
          <CashSelect accounts={accounts} {...bind('account')} />
        </Field>
        <Field label="الحساب المقابل" error={err('counter')}>
          <select className="control" {...bind('counter')}>
            {leaves.map((a) => (
              <option key={a.code} value={a.code}>
                {a.code}  {a.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="المبلغ (ج.م)" error={err('amount')}>
          <input className="control num" type="number" min="0" step="0.01" {...bind('amount')} />
        </Field>
        <Field label="البيان" error={err('description')}>
          <input className="control" {...bind('description')} />
        </Field>
      </form>
    </Modal>
  )
}

/* Expenses ------------------------------------------------------------------------- */

export function ExpensesTab() {
  const [params, setParam] = useListParams()
  const { data, isLoading, isFetching, error, refetch } = useGetExpensesQuery({ search: params.search, account: params.account, page: params.page })
  const columns = [
    { key: 'date', header: 'التاريخ', render: (x) => <span className="whitespace-nowrap text-fg-2">{dayMonth(x.date)}</span> },
    { key: 'description', header: 'البيان', render: (x) => <div className="min-w-[220px] max-w-[340px] truncate">{x.description}</div> },
    { key: 'account', header: 'البند', render: (x) => <span className="whitespace-nowrap text-fg-2">{x.account_name}</span> },
    { key: 'paid_from', header: 'اتدفع من', render: (x) => <span className="whitespace-nowrap text-fg-2">{x.paid_from_name}</span> },
    { key: 'tax', header: 'ضريبة', align: 'end', render: (x) => <span className="num text-fg-2">{x.tax ? amount(x.tax) : '—'}</span> },
    { key: 'amount', header: 'المبلغ', align: 'end', render: (x) => <span className="num">{amount(x.amount)}</span> },
  ]
  const month = data?.month ?? []
  return (
    <>
      <section className="panel mb-6 grid gap-6 p-5 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
        <div>
          <h2 className="text-sm text-fg-2">مصروفات {monthName(todayIso())}</h2>
          <p className="mt-2 flex items-baseline gap-1.5">
            <span className="num text-[2rem] font-medium leading-none">{number(month.reduce((s, r) => s + r.amount, 0))}</span>
            <span className="text-xs text-fg-3">ج.م</span>
          </p>
          <p className="mt-2 text-xs text-fg-3">من غير الرواتب وتكلفة الإنتاج.</p>
        </div>
        {month.length ? <BarList rows={month.map((r) => ({ label: r.name, value: r.amount }))} format={(v) => compact(v)} /> : <p className="self-center text-xs text-fg-3">مفيش مصروفات اتسجلت الشهر ده لسه.</p>}
      </section>
      <div className="mb-4">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث في البيان أو البند" />
      </div>
      {error && !data ? (
        <QueryError error={error} onRetry={refetch} />
      ) : (
        <div className="panel overflow-hidden">
          <DataTable columns={columns} rows={data?.data} isLoading={isLoading} isFetching={isFetching} />
          <Pagination meta={data?.meta} onPage={(p) => setParam('page', p)} noun="مصروف" />
        </div>
      )}
    </>
  )
}

export function ExpenseForm({ open, onClose }) {
  const run = useRun()
  const { data: accounts } = useGetAccountsQuery(undefined, { skip: !open })
  const [create, state] = useCreateExpenseMutation()
  const blank = { account: '5209', amount: '', tax: '', paid_from: '1101', description: '', date: todayIso() }
  const { values, bind, setValues, submitted, errorFor } = useForm(blank)
  useEffect(() => {
    if (open) {
      state.reset()
      setValues(blank)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const err = (k) => errorFor(state.error, k)
  // Production costs and payroll post from their own screens.
  const items = accounts?.filter((a) => a.type === 'expense' && a.code.startsWith('52') && a.code !== '5201' && a.code !== '5208') ?? []
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="مصروف جديد"
      description="لو الفاتورة فيها ضريبة قيمة مضافة اكتبها لوحدها، بتتخصم من ضريبة المبيعات."
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <button type="submit" form="expense-form" className="btn btn-primary" disabled={state.isLoading}>
            تسجيل المصروف
          </button>
        </>
      }
    >
      <form
        id="expense-form"
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault()
          submitted()
          if (await run(create(values), 'اتسجل المصروف')) onClose()
        }}
      >
        <Field label="البند" error={err('account')}>
          <select className="control" {...bind('account')}>
            {items.map((a) => (
              <option key={a.code} value={a.code}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="التاريخ">
          <input className="control num" type="date" {...bind('date')} />
        </Field>
        <Field label="المبلغ قبل الضريبة" error={err('amount')}>
          <input className="control num" type="number" min="0" step="0.01" {...bind('amount')} />
        </Field>
        <Field label="ضريبة القيمة المضافة" error={err('tax')} hint="فاضي لو مفيش فاتورة ضريبية">
          <input className="control num" type="number" min="0" step="0.01" {...bind('tax')} />
        </Field>
        <Field label="اتدفع من" error={err('paid_from')}>
          <CashSelect accounts={accounts} {...bind('paid_from')} />
        </Field>
        <Field label="البيان" error={err('description')}>
          <input className="control" placeholder="مثلًا: صيانة ماكينة القص" {...bind('description')} />
        </Field>
      </form>
    </Modal>
  )
}
