import { useEffect, useState } from 'react'
import { Pencil, HandCoins } from 'lucide-react'
import { useGetPayrollQuery, useSetPayrollInputsMutation, useApprovePayrollMutation, usePayPayrollMutation, useGiveAdvanceMutation } from '../../api/operationsApi'
import { useGetAccountsQuery } from '../accounting/accountingApi'
import { useRun } from '../../lib/useRun'
import { amount, money, number, compact, monthName } from '../../lib/format'
import { PAYROLL_STATUS } from '../../lib/labels'
import { CASH_ACCOUNTS } from '../../domain/accounts'
import { DataTable } from '../../components/ui/DataTable'
import { Status } from '../../components/ui/Status'
import { Menu } from '../../components/ui/Menu'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { QueryError } from '../../components/ui/QueryError'
import { useCan } from '../auth/useCan'

const monthOf = (key) => `${monthName(`${key}-01`)} ${key.slice(0, 4)}`

export function PayrollTab() {
  const { data, error, refetch } = useGetPayrollQuery()
  const [approve, approveState] = useApprovePayrollMutation()
  const [pay, payState] = usePayPayrollMutation()
  const { data: accounts } = useGetAccountsQuery()
  const canEdit = useCan('hr', 'update')
  const canApprove = useCan('hr', 'approve')
  const canPay = useCan('accounting', 'create')
  const canAdvance = useCan('hr', 'create')
  const run = useRun()
  const [editing, setEditing] = useState(null)
  const [advancing, setAdvancing] = useState(null)
  const [account, setAccount] = useState('1102')

  if (error && !data) return <QueryError error={error} onRetry={refetch} />
  if (!data) return <div className="skeleton h-96" />
  const run_ = data.current
  const draft = run_.status === 'draft'

  const columns = [
    {
      key: 'name',
      header: 'الموظف',
      render: (s) => (
        <div className="min-w-[180px]">
          <div>{s.name}</div>
          <div className="text-2xs text-fg-3">{s.department}</div>
        </div>
      ),
    },
    { key: 'basic', header: 'الأساسي', align: 'end', render: (s) => <span className="num">{amount(s.basic)}</span> },
    { key: 'allowances', header: 'البدلات', align: 'end', render: (s) => <span className="num text-fg-2">{amount(s.allowances)}</span> },
    {
      key: 'absence',
      header: 'غياب وتأخير',
      align: 'end',
      render: (s) =>
        s.absence + s.lateness ? (
          <div className="whitespace-nowrap">
            <span className="num text-bad">−{amount(s.absence + s.lateness)}</span>
            <div className="text-2xs text-fg-3">
              {s.absent_days ? `${s.absent_days} يوم غياب` : ''}
              {s.absent_days && s.late_count ? '، ' : ''}
              {s.late_count ? `${s.late_count} تأخير` : ''}
            </div>
          </div>
        ) : (
          <span className="text-fg-3">—</span>
        ),
    },
    { key: 'advance', header: 'سلف', align: 'end', render: (s) => (s.advance ? <span className="num text-bad">−{amount(s.advance)}</span> : <span className="text-fg-3">—</span>) },
    { key: 'net', header: 'الصافي', align: 'end', render: (s) => <span className="num font-medium">{amount(s.net)}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">إجراءات</span>,
      align: 'end',
      render: (s) => (
        <Menu
          label={`إجراءات ${s.name}`}
          items={[
            { label: 'تعديل الغياب والتأخير', icon: Pencil, hidden: !canEdit || !draft, onSelect: () => setEditing(s) },
            { label: 'صرف سلفة', icon: HandCoins, hidden: !canAdvance || !draft, onSelect: () => setAdvancing(s) },
          ]}
        />
      ),
    },
  ]

  return (
    <>
      <section className="panel mb-6 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-3 text-base">
              رواتب {monthOf(run_.month)} <Status map={PAYROLL_STATUS} value={run_.status} />
            </h2>
            <p className="mt-1 text-xs text-fg-3">الغياب بيتخصم بأجر اليوم (الأساسي ÷ 30)، والتأخير 75 ج.م للمرة، والسلف بتتخصم من صافي الشهر.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {draft && canApprove ? (
              <button type="button" className="btn btn-primary" disabled={approveState.isLoading} onClick={() => run(approve(), 'اتعتمدت الرواتب واتقيد الاستحقاق')}>
                اعتماد رواتب الشهر
              </button>
            ) : null}
            {run_.status === 'approved' && canPay ? (
              <>
                <select className="control w-auto" value={account} onChange={(e) => setAccount(e.target.value)} aria-label="صرف من">
                  {accounts
                    ?.filter((a) => CASH_ACCOUNTS.includes(a.code))
                    .map((a) => (
                      <option key={a.code} value={a.code}>
                        {a.name}
                      </option>
                    ))}
                </select>
                <button type="button" className="btn btn-primary" disabled={payState.isLoading} onClick={() => run(pay({ account }), `اتصرفت رواتب ${monthOf(run_.month)}`)}>
                  صرف {money(run_.net)}
                </button>
              </>
            ) : null}
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-fg-3">الموظفين</dt>
            <dd className="num mt-1 text-lg">{number(run_.employees_count)}</dd>
          </div>
          <div>
            <dt className="text-xs text-fg-3">إجمالي المستحق</dt>
            <dd className="num mt-1 text-lg">{compact(run_.gross)}</dd>
          </div>
          <div>
            <dt className="text-xs text-fg-3">خصم السلف</dt>
            <dd className="num mt-1 text-lg">{compact(run_.deductions)}</dd>
          </div>
          <div>
            <dt className="text-xs text-fg-3">الصافي للصرف</dt>
            <dd className="num mt-1 text-lg font-medium">{compact(run_.net)}</dd>
          </div>
        </dl>
      </section>

      {run_.slips ? (
        <div className="panel mb-6 overflow-hidden">
          <DataTable columns={columns} rows={run_.slips} rowKey="employee_id" />
        </div>
      ) : null}

      <section className="panel overflow-hidden">
        <h2 className="border-b border-line px-5 py-3.5 text-sm font-medium">الشهور اللي فاتت</h2>
        <DataTable
          rowKey="month"
          rows={data.history.slice(0, 12)}
          columns={[
            { key: 'month', header: 'الشهر', render: (r) => monthOf(r.month) },
            { key: 'employees_count', header: 'الموظفين', align: 'end', render: (r) => <span className="num">{r.employees_count}</span> },
            { key: 'gross', header: 'الإجمالي', align: 'end', render: (r) => <span className="num">{amount(r.gross)}</span> },
            { key: 'net', header: 'الصافي', align: 'end', render: (r) => <span className="num">{amount(r.net)}</span> },
            { key: 'status', header: 'الحالة', render: (r) => <Status map={PAYROLL_STATUS} value={r.status} /> },
          ]}
        />
      </section>
      <InputsForm slip={editing} onClose={() => setEditing(null)} />
      <AdvanceForm slip={advancing} onClose={() => setAdvancing(null)} />
    </>
  )
}

function InputsForm({ slip, onClose }) {
  const run = useRun()
  const [save, state] = useSetPayrollInputsMutation()
  const [absent, setAbsent] = useState('0')
  const [late, setLate] = useState('0')
  useEffect(() => {
    if (slip) {
      state.reset()
      setAbsent(String(slip.absent_days))
      setLate(String(slip.late_count))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slip])
  return (
    <Modal
      open={slip !== null}
      onClose={onClose}
      size="sm"
      title={slip?.name ?? ''}
      description="من كشف الحضور. التعديل بيظهر في الصافي على طول."
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <button type="button" className="btn btn-primary" disabled={state.isLoading} onClick={async () => (await run(save({ id: slip.employee_id, absent, late }), 'اتعدلت القسيمة')) && onClose()}>
            حفظ
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <Field label="أيام الغياب" error={state.error?.errors?.absent?.[0]}>
          <input className="control num" type="number" min="0" max="30" value={absent} onChange={(e) => setAbsent(e.target.value)} />
        </Field>
        <Field label="مرات التأخير" error={state.error?.errors?.late?.[0]}>
          <input className="control num" type="number" min="0" value={late} onChange={(e) => setLate(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}

function AdvanceForm({ slip, onClose }) {
  const run = useRun()
  const [give, state] = useGiveAdvanceMutation()
  const { data: accounts } = useGetAccountsQuery(undefined, { skip: !slip })
  const [value, setValue] = useState('')
  const [account, setAccount] = useState('1101')
  useEffect(() => {
    if (slip) {
      state.reset()
      setValue('')
      setAccount('1101')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slip])
  return (
    <Modal
      open={slip !== null}
      onClose={onClose}
      size="sm"
      title={`سلفة لـ${slip?.name ?? ''}`}
      description="بتتخصم من مرتب الشهر ده. أقصاها مرتب شهر."
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <button type="button" className="btn btn-primary" disabled={state.isLoading} onClick={async () => (await run(give({ id: slip.employee_id, amount: value, account }), `اتصرفت سلفة ${money(Number(value))}`)) && onClose()}>
            صرف السلفة
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="المبلغ (ج.م)" error={state.error?.errors?.amount?.[0]}>
          <input className="control num" type="number" min="100" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Field label="من">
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
      </div>
    </Modal>
  )
}
