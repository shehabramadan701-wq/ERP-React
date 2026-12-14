import { useState } from 'react'
import { useDispatch } from 'react-redux'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import {
  useGetEmployeesQuery,
  useGetDepartmentsQuery,
  useDeleteEmployeeMutation,
  useGetLeaveRequestsQuery,
  useDecideLeaveMutation,
  useGetAttendanceTodayQuery,
} from './hrApi'
import { EmployeeForm } from './EmployeeForm'
import { pushToast } from '../ui/uiSlice'
import { useListParams } from '../../lib/hooks'
import { number, compact, date, dayMonth, time, days } from '../../lib/format'
import { EMPLOYEE_STATUS, LEAVE_STATUS, LEAVE_TYPE, ATTENDANCE_STATE } from '../../lib/labels'
import { PageHeader } from '../../components/ui/PageHeader'
import { Tabs, useTab } from '../../components/ui/Tabs'
import { PayrollTab } from './PayrollTab'
import { SearchInput } from '../../components/ui/SearchInput'
import { DataTable } from '../../components/ui/DataTable'
import { Pagination } from '../../components/ui/Pagination'
import { Status } from '../../components/ui/Status'
import { Menu } from '../../components/ui/Menu'
import { Avatar } from '../../components/ui/Avatar'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { QueryError } from '../../components/ui/QueryError'
import { EmptyState } from '../../components/ui/EmptyState'
import { useCan } from '../auth/useCan'

export default function HrPage() {
  const { data: departments } = useGetDepartmentsQuery()
  const { data: pending } = useGetLeaveRequestsQuery({ status: 'pending' })
  const [editing, setEditing] = useState(null)
  const canCreate = useCan('hr', 'create')

  const tabs = [
    { id: 'employees', label: 'الموظفون' },
    { id: 'leave', label: 'الإجازات', count: pending?.meta.total || null },
    { id: 'attendance', label: 'حضور اليوم' },
    { id: 'payroll', label: 'الرواتب' },
    { id: 'departments', label: 'الأقسام' },
  ]
  const [tab, setTab] = useTab(tabs)
  const headcount = departments?.reduce((s, d) => s + d.employees_count, 0)
  const payroll = departments?.reduce((s, d) => s + d.monthly_payroll, 0)

  return (
    <>
      <PageHeader
        title="الموارد البشرية"
        description={departments ? `${number(headcount)} موظفًا في ${departments.length} أقسام، وإجمالي الرواتب الشهرية ${compact(payroll)} ج.م.` : ' '}
        actions={
          tab === 'employees' && canCreate ? (
            <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
              <Plus />
              إضافة موظف
            </button>
          ) : null
        }
      />
      <Tabs tabs={tabs} current={tab} onSelect={setTab} />
      {tab === 'employees' ? (
        <EmployeesTab departments={departments} onEdit={setEditing} />
      ) : tab === 'leave' ? (
        <LeaveTab />
      ) : tab === 'attendance' ? (
        <AttendanceTab />
      ) : tab === 'payroll' ? (
        <PayrollTab />
      ) : (
        <DepartmentsTab departments={departments} />
      )}
      <EmployeeForm open={editing !== null} employee={editing === 'new' ? null : editing} departments={departments} onClose={() => setEditing(null)} />
    </>
  )
}

function EmployeesTab({ departments, onEdit }) {
  const dispatch = useDispatch()
  const [params, setParam] = useListParams()
  const query = { search: params.search, department_id: params.department_id, status: params.status, page: params.page }
  const { data, isLoading, isFetching, error, refetch } = useGetEmployeesQuery(query)
  const [deleting, setDeleting] = useState(null)
  const canUpdate = useCan('hr', 'update')
  const canDelete = useCan('hr', 'delete')
  const [remove, removeState] = useDeleteEmployeeMutation()

  const onDelete = async () => {
    const res = await remove(deleting.id)
    dispatch(res.error ? pushToast(res.error.message, 'bad') : pushToast(`حُذف ملف ${deleting.name}`))
    setDeleting(null)
  }

  const columns = [
    {
      key: 'name',
      header: 'الموظف',
      render: (e) => (
        <div className="flex min-w-[220px] items-center gap-3">
          <Avatar name={e.name} />
          <div>
            <div>{e.name}</div>
            <div className="num mt-0.5 text-2xs text-fg-3">{e.code}</div>
          </div>
        </div>
      ),
    },
    { key: 'job_title', header: 'الوظيفة', render: (e) => <span className="whitespace-nowrap">{e.job_title}</span> },
    { key: 'department', header: 'القسم', render: (e) => <span className="whitespace-nowrap text-fg-2">{e.department?.name}</span> },
    { key: 'hire_date', header: 'تاريخ التعيين', render: (e) => <span className="whitespace-nowrap text-fg-2">{date(e.hire_date)}</span> },
    { key: 'salary', header: 'الراتب', align: 'end', render: (e) => <span className="num">{number(e.salary)}</span> },
    { key: 'status', header: 'الحالة', render: (e) => <Status map={EMPLOYEE_STATUS} value={e.status} /> },
    {
      key: 'actions',
      header: <span className="sr-only">إجراءات</span>,
      align: 'end',
      render: (e) => (
        <Menu
          label={`إجراءات ${e.name}`}
          items={[
            { label: 'تعديل البيانات', icon: Pencil, hidden: !canUpdate, onSelect: () => onEdit(e) },
            { label: 'حذف الملف', icon: Trash2, danger: true, hidden: !canDelete, onSelect: () => setDeleting(e) },
          ]}
        />
      ),
    },
  ]

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث بالاسم أو الرقم أو الوظيفة" />
        <select className="control w-auto min-w-40" value={params.department_id ?? ''} onChange={(e) => setParam('department_id', e.target.value)} aria-label="القسم">
          <option value="">كل الأقسام</option>
          {departments?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <select className="control w-auto min-w-36" value={params.status ?? ''} onChange={(e) => setParam('status', e.target.value)} aria-label="الحالة">
          <option value="">كل الحالات</option>
          {Object.entries(EMPLOYEE_STATUS).map(([k, v]) => (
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
          <Pagination meta={data?.meta} onPage={(p) => setParam('page', p)} noun="موظف" />
        </div>
      )}
      <ConfirmDialog open={deleting !== null} onClose={() => setDeleting(null)} onConfirm={onDelete} busy={removeState.isLoading} title="حذف ملف موظف" confirmLabel="حذف الملف">
        سيُحذف ملف {deleting?.name} وسجل حضوره. لإنهاء الخدمة مع الاحتفاظ بالسجل، عدّل الحالة إلى «انتهت خدمته» بدلًا من الحذف.
      </ConfirmDialog>
    </>
  )
}

function LeaveDecision({ leave }) {
  const dispatch = useDispatch()
  const [decide, { isLoading }] = useDecideLeaveMutation()
  const act = async (status) => {
    const res = await decide({ id: leave.id, status })
    dispatch(res.error ? pushToast(res.error.message, 'bad') : pushToast(status === 'approved' ? `تمت الموافقة على إجازة ${leave.employee.name}` : `تم رفض إجازة ${leave.employee.name}`))
  }
  const canDecide = useCan('hr', 'approve')
  if (leave.status !== 'pending' || !canDecide) return <Status map={LEAVE_STATUS} value={leave.status} />
  return (
    <div className="flex justify-end gap-1.5">
      <button type="button" className="btn btn-ghost btn-sm" disabled={isLoading} onClick={() => act('rejected')}>
        رفض
      </button>
      <button type="button" className="btn btn-secondary btn-sm" disabled={isLoading} onClick={() => act('approved')}>
        موافقة
      </button>
    </div>
  )
}

function LeaveTab() {
  const [params, setParam] = useListParams()
  const status = params.status ?? 'pending'
  const { data, isLoading, isFetching, error, refetch } = useGetLeaveRequestsQuery({ status: status === 'all' ? undefined : status, page: params.page })

  const columns = [
    {
      key: 'employee',
      header: 'الموظف',
      render: (l) => (
        <div className="min-w-[180px]">
          <div>{l.employee?.name}</div>
          <div className="mt-0.5 text-2xs text-fg-3">{l.employee?.department}</div>
        </div>
      ),
    },
    { key: 'type', header: 'النوع', render: (l) => LEAVE_TYPE[l.type] },
    {
      key: 'period',
      header: 'الفترة',
      render: (l) => (
        <span className="whitespace-nowrap text-fg-2">
          {l.start_date === l.end_date ? dayMonth(l.start_date) : `${dayMonth(l.start_date)} – ${dayMonth(l.end_date)}`}
        </span>
      ),
    },
    { key: 'days', header: 'المدة', render: (l) => <span className="whitespace-nowrap">{days(l.days)}</span> },
    { key: 'reason', header: 'السبب', render: (l) => <span className="text-fg-2">{l.reason}</span> },
    { key: 'created_at', header: 'قُدّم', render: (l) => <span className="whitespace-nowrap text-fg-3">{dayMonth(l.created_at)}</span> },
    { key: 'decision', header: <span className="sr-only">القرار</span>, align: 'end', render: (l) => <LeaveDecision leave={l} /> },
  ]

  return (
    <>
      <div className="mb-4">
        <div className="segmented" role="group" aria-label="حالة الطلب">
          {[
            ['pending', 'بانتظار القرار'],
            ['approved', 'موافق عليها'],
            ['rejected', 'مرفوضة'],
            ['all', 'الكل'],
          ].map(([k, label]) => (
            <button key={k} type="button" aria-pressed={status === k} onClick={() => setParam('status', k === 'pending' ? '' : k)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {error && !data ? (
        <QueryError error={error} onRetry={refetch} />
      ) : (
        <div className="panel overflow-hidden">
          <DataTable
            columns={columns}
            rows={data?.data}
            isLoading={isLoading}
            isFetching={isFetching}
            skeletonRows={5}
            empty={<EmptyState title={status === 'pending' ? 'لا توجد طلبات تنتظر قرارك' : 'لا توجد طلبات هنا'} description={status === 'pending' ? 'الطلبات الجديدة تظهر هنا فور تقديمها.' : undefined} />}
          />
          <Pagination meta={data?.meta} onPage={(p) => setParam('page', p)} noun="طلب" />
        </div>
      )}
    </>
  )
}

function AttendanceTab() {
  const { data, isLoading, error, refetch } = useGetAttendanceTodayQuery()
  const [filter, setFilter] = useState('')
  if (error && !data) return <QueryError error={error} onRetry={refetch} />

  const s = data?.summary
  const figures = s
    ? [
        ['present', 'حاضرون في الموعد', s.present],
        ['late', 'متأخرون', s.late],
        ['absent', 'غائبون', s.absent],
        ['leave', 'في إجازة', s.leave],
      ]
    : []
  const rows = data?.records.filter((r) => !filter || r.state === filter)

  const columns = [
    {
      key: 'employee',
      header: 'الموظف',
      render: (r) => (
        <div className="flex min-w-[200px] items-center gap-3">
          <Avatar name={r.employee.name} size={28} />
          <span>{r.employee.name}</span>
        </div>
      ),
    },
    { key: 'job', header: 'الوظيفة', render: (r) => <span className="text-fg-2">{r.employee.job_title}</span> },
    { key: 'dept', header: 'القسم', render: (r) => <span className="text-fg-2">{r.employee.department}</span> },
    { key: 'state', header: 'الحالة', render: (r) => <Status map={ATTENDANCE_STATE} value={r.state} /> },
    { key: 'check_in', header: 'وقت الحضور', render: (r) => <span className="text-fg-2">{r.check_in ? time(r.check_in) : '—'}</span> },
  ]

  return (
    <>
      <section className="panel mb-6 grid grid-cols-2 sm:grid-cols-4" aria-label={data ? `حضور ${date(data.date)}` : 'حضور اليوم'}>
        {isLoading
          ? Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="p-5">
                <div className="skeleton h-4 w-24" />
                <div className="skeleton mt-3 h-7 w-12" />
              </div>
            ))
          : figures.map(([key, label, value], i) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter((f) => (f === key ? '' : key))}
                className={`p-5 text-start transition-colors hover:bg-surface-2 ${i ? 'border-s border-line' : ''} ${filter === key ? 'bg-surface-2' : ''} ${i === 2 ? 'max-sm:border-s-0 max-sm:border-t' : ''} ${i === 3 ? 'max-sm:border-t' : ''}`}
              >
                <span className="status" data-tone={ATTENDANCE_STATE[key].tone}>
                  {label}
                </span>
                <span className="mt-2 block font-display text-2xl font-medium">{value}</span>
              </button>
            ))}
      </section>
      <div className="panel overflow-hidden">
        <DataTable columns={columns} rows={rows} isLoading={isLoading} rowKey="employee_id" />
      </div>
    </>
  )
}

function DepartmentsTab({ departments }) {
  const total = departments?.reduce((s, d) => s + d.monthly_payroll, 0) || 1
  const columns = [
    { key: 'name', header: 'القسم', render: (d) => <span className="font-medium">{d.name}</span> },
    { key: 'head', header: 'المدير', render: (d) => <span className="text-fg-2">{d.head?.name ?? '—'}</span> },
    { key: 'employees_count', header: 'الموظفون', align: 'end', render: (d) => <span className="num">{d.employees_count}</span> },
    { key: 'monthly_payroll', header: 'الرواتب الشهرية', align: 'end', render: (d) => <span className="num">{number(d.monthly_payroll)}</span> },
    {
      key: 'share',
      header: 'من إجمالي الرواتب',
      render: (d) => (
        <div className="flex items-center gap-3">
          <div className="h-2 w-32 rounded-e-[4px]">
            <div className="h-full rounded-e-[4px] bg-data" style={{ width: `${(d.monthly_payroll / total) * 100}%` }} />
          </div>
          <span className="num text-xs text-fg-2">{Math.round((d.monthly_payroll / total) * 100)}%</span>
        </div>
      ),
    },
  ]
  return (
    <div className="panel overflow-hidden">
      <DataTable columns={columns} rows={departments} isLoading={!departments} skeletonRows={6} />
    </div>
  )
}
