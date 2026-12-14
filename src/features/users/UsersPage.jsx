import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Ban, CircleCheck, Pencil, Trash2, UserPlus } from 'lucide-react'
import { useGetUsersQuery, useGetRolesQuery, useUpdateUserMutation, useDeleteUserMutation } from './usersApi'
import { UserForm } from './UserForm'
import { RolesTab } from './RolesTab'
import { pushToast } from '../ui/uiSlice'
import { useListParams } from '../../lib/hooks'
import { relative, date } from '../../lib/format'
import { USER_STATUS } from '../../lib/labels'
import { PageHeader } from '../../components/ui/PageHeader'
import { Tabs, useTab } from '../../components/ui/Tabs'
import { SearchInput } from '../../components/ui/SearchInput'
import { DataTable } from '../../components/ui/DataTable'
import { Pagination } from '../../components/ui/Pagination'
import { Status } from '../../components/ui/Status'
import { Menu } from '../../components/ui/Menu'
import { Avatar } from '../../components/ui/Avatar'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { QueryError } from '../../components/ui/QueryError'
import { useCan } from '../auth/useCan'

const TABS = [
  { id: 'users', label: 'المستخدمون' },
  { id: 'roles', label: 'الأدوار والصلاحيات' },
]

export default function UsersPage() {
  const [tab, setTab] = useTab(TABS)
  const { data: roles } = useGetRolesQuery()
  const [editing, setEditing] = useState(null)
  const canCreate = useCan('users', 'create')

  return (
    <>
      <PageHeader
        title="المستخدمون والصلاحيات"
        description="من يدخل النظام، وماذا يرى كل دور. الموظف لا يحتاج حسابًا إلا إذا كان سيستخدم النظام."
        actions={
          tab === 'users' && canCreate ? (
            <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
              <UserPlus />
              دعوة مستخدم
            </button>
          ) : null
        }
      />
      <Tabs tabs={TABS} current={tab} onSelect={setTab} />
      {tab === 'users' ? <UsersTab roles={roles} onEdit={setEditing} /> : <RolesTab />}
      <UserForm open={editing !== null} user={editing === 'new' ? null : editing} roles={roles} onClose={() => setEditing(null)} />
    </>
  )
}

function UsersTab({ roles, onEdit }) {
  const dispatch = useDispatch()
  const me = useSelector((s) => s.auth.user)
  const [params, setParam] = useListParams()
  const query = { search: params.search, role: params.role, status: params.status, page: params.page }
  const { data, isLoading, isFetching, error, refetch } = useGetUsersQuery(query)
  const [update] = useUpdateUserMutation()
  const [remove, removeState] = useDeleteUserMutation()
  const [deleting, setDeleting] = useState(null)
  const canUpdate = useCan('users', 'update')
  const canDelete = useCan('users', 'delete')

  const setStatus = async (u, status) => {
    const res = await update({ ...u, status })
    dispatch(res.error ? pushToast(res.error.message, 'bad') : pushToast(status === 'suspended' ? `أُوقف حساب ${u.name}` : `أُعيد تفعيل حساب ${u.name}`))
  }
  const onDelete = async () => {
    const res = await remove(deleting.id)
    dispatch(res.error ? pushToast(res.error.message, 'bad') : pushToast(`حُذف حساب ${deleting.name}`))
    setDeleting(null)
  }

  const columns = [
    {
      key: 'name',
      header: 'المستخدم',
      render: (u) => (
        <div className="flex min-w-[240px] items-center gap-3">
          <Avatar name={u.name} />
          <div className="min-w-0">
            <div>
              {u.name}
              {u.id === me?.id ? <span className="ms-2 text-2xs text-fg-3">(أنت)</span> : null}
            </div>
            <div className="mt-0.5 truncate text-2xs text-fg-3">{u.email}</div>
          </div>
        </div>
      ),
    },
    { key: 'role', header: 'الدور', render: (u) => <span className="whitespace-nowrap">{u.role_label}</span> },
    { key: 'status', header: 'الحالة', render: (u) => <Status map={USER_STATUS} value={u.status} /> },
    { key: 'last_login_at', header: 'آخر دخول', render: (u) => <span className="whitespace-nowrap text-fg-2">{u.last_login_at ? relative(u.last_login_at) : 'لم يدخل بعد'}</span> },
    { key: 'created_at', header: 'أُضيف', render: (u) => <span className="whitespace-nowrap text-fg-3">{date(u.created_at)}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">إجراءات</span>,
      align: 'end',
      render: (u) => (
        <Menu
          label={`إجراءات ${u.name}`}
          items={[
            { label: 'تعديل', icon: Pencil, hidden: !canUpdate, onSelect: () => onEdit(u) },
            u.status === 'suspended'
              ? { label: 'إعادة التفعيل', icon: CircleCheck, hidden: !canUpdate, onSelect: () => setStatus(u, 'active') }
              : { label: 'إيقاف الحساب', icon: Ban, hidden: !canUpdate, disabled: u.id === me?.id, onSelect: () => setStatus(u, 'suspended') },
            { label: 'حذف', icon: Trash2, danger: true, hidden: !canDelete, disabled: u.id === me?.id, onSelect: () => setDeleting(u) },
          ]}
        />
      ),
    },
  ]

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث بالاسم أو البريد" />
        <select className="control w-auto min-w-36" value={params.role ?? ''} onChange={(e) => setParam('role', e.target.value)} aria-label="الدور">
          <option value="">كل الأدوار</option>
          {roles?.map((r) => (
            <option key={r.id} value={r.name}>
              {r.label}
            </option>
          ))}
        </select>
        <select className="control w-auto min-w-36" value={params.status ?? ''} onChange={(e) => setParam('status', e.target.value)} aria-label="الحالة">
          <option value="">كل الحالات</option>
          {Object.entries(USER_STATUS).map(([k, v]) => (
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
          <Pagination meta={data?.meta} onPage={(p) => setParam('page', p)} noun="مستخدم" />
        </div>
      )}
      <ConfirmDialog open={deleting !== null} onClose={() => setDeleting(null)} onConfirm={onDelete} busy={removeState.isLoading} title="حذف مستخدم" confirmLabel="حذف الحساب">
        لن يتمكن {deleting?.name} من الدخول بعد الآن. الفواتير والحركات التي سجّلها تبقى باسمه.
      </ConfirmDialog>
    </>
  )
}
