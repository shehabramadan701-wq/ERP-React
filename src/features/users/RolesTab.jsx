import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { Check, Lock } from 'lucide-react'
import { useGetRolesQuery, useUpdateRoleMutation } from './usersApi'
import { pushToast } from '../ui/uiSlice'
import { MODULE_LABEL, ACTION_LABEL, ACTIONS, MODULE_GROUPS } from '../../domain/permissions'
import { QueryError } from '../../components/ui/QueryError'
import { useCan } from '../auth/useCan'

export function RolesTab() {
  const dispatch = useDispatch()
  const { data: roles, isLoading, error, refetch } = useGetRolesQuery()
  const [selectedId, setSelectedId] = useState(2)
  const [draft, setDraft] = useState(null)
  const [save, saveState] = useUpdateRoleMutation()

  const role = roles?.find((r) => r.id === selectedId) ?? roles?.[0]
  const canEdit = useCan('users', 'update')
  const locked = role?.name === 'admin' || !canEdit

  useEffect(() => {
    if (role) setDraft(structuredClone(role.permissions))
  }, [role])

  if (error && !roles) return <QueryError error={error} onRetry={refetch} />
  if (isLoading || !role || !draft) return <div className="skeleton h-96" />

  const dirty = JSON.stringify(draft) !== JSON.stringify(role.permissions)
  const has = (m, a) => draft[m]?.includes(a)
  const toggle = (m, a) =>
    setDraft((d) => {
      const set = new Set(d[m] ?? [])
      if (set.has(a)) {
        set.delete(a)
        if (a === 'view') set.clear() // no actions without view
      } else {
        set.add(a)
        set.add('view')
      }
      return { ...d, [m]: ACTIONS.filter((x) => set.has(x)) }
    })

  const onSave = async () => {
    const res = await save({ id: role.id, permissions: draft })
    dispatch(res.error ? pushToast(res.error.message, 'bad') : pushToast(`حُفظت صلاحيات «${role.label}»`))
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <nav aria-label="الأدوار" className="panel h-fit p-1.5">
        <ul className="flex flex-col gap-0.5">
          {roles.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                aria-current={r.id === role.id ? 'true' : undefined}
                onClick={() => setSelectedId(r.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2.5 text-start text-sm ${r.id === role.id ? 'bg-surface-2 text-fg' : 'text-fg-2 hover:bg-surface-2/60'}`}
              >
                <span>{r.label}</span>
                <span className="text-2xs text-fg-3">
                  <span>{r.users_count}</span> مستخدم
                </span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <section className="panel overflow-hidden" aria-labelledby="role-title">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-6 py-5">
          <div>
            <h2 id="role-title" className="text-base">
              {role.label}
            </h2>
            <p className="mt-1 text-xs text-fg-3">{role.description}</p>
          </div>
          {locked ? (
            <span className="chip gap-1.5">
              <Lock className="size-3" />
              {role.name === 'admin' ? 'صلاحيات ثابتة' : 'للعرض فقط'}
            </span>
          ) : (
            <div className="flex gap-2">
              <button type="button" className="btn btn-ghost btn-sm" disabled={!dirty} onClick={() => setDraft(structuredClone(role.permissions))}>
                تراجع
              </button>
              <button type="button" className="btn btn-primary btn-sm" disabled={!dirty || saveState.isLoading} onClick={onSave}>
                {saveState.isLoading ? 'جارٍ الحفظ…' : 'حفظ الصلاحيات'}
              </button>
            </div>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">القسم</th>
                {ACTIONS.map((a) => (
                  <th key={a} scope="col" className="w-24 !text-center">
                    {ACTION_LABEL[a]}
                  </th>
                ))}
              </tr>
            </thead>
            {MODULE_GROUPS.map((g) => (
            <tbody key={g.label ?? 'root'}>
              {g.label ? (
                <tr>
                  <th scope="rowgroup" colSpan={ACTIONS.length + 1} className="!static !bg-transparent !pb-1.5 !pt-5 !text-2xs !font-normal !text-fg-3">
                    {g.label}
                  </th>
                </tr>
              ) : null}
              {g.modules.map((m) => (
                <tr key={m}>
                  <th scope="row" className="!static !border-b-line-soft !bg-transparent !text-sm !font-normal !text-fg">
                    {MODULE_LABEL[m]}
                  </th>
                  {ACTIONS.map((a) => {
                    const on = has(m, a)
                    return (
                      <td key={a} className="text-center">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={on}
                          aria-label={`${ACTION_LABEL[a]} في ${MODULE_LABEL[m]}`}
                          disabled={locked}
                          onClick={() => toggle(m, a)}
                          className={`inline-grid size-5 place-items-center rounded-[5px] border transition-colors ${
                            on ? 'border-ink bg-ink text-ink-text' : 'border-line bg-surface-2 hover:border-fg-3'
                          } disabled:cursor-default`}
                        >
                          {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
            ))}
          </table>
        </div>
        <p className="border-t border-line px-6 py-3 text-xs text-fg-3">إلغاء «عرض» يلغي باقي صلاحيات القسم، لأن المستخدم لن يرى الصفحة أصلًا.</p>
      </section>
    </div>
  )
}
