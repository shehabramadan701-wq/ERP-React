import { useMemo } from 'react'
import { useGetAccountsQuery } from './accountingApi'
import { amount } from '../../lib/format'
import { ACCOUNT_TYPE } from '../../lib/labels'
import { QueryError } from '../../components/ui/QueryError'

// Depth-first order so the flat API list reads as a tree.
function flatten(accounts) {
  const children = new Map()
  for (const a of accounts) {
    const k = a.parent_id ?? 0
    if (!children.has(k)) children.set(k, [])
    children.get(k).push(a)
  }
  const out = []
  const walk = (parent, depth) => {
    for (const a of (children.get(parent) ?? []).toSorted((x, y) => x.code.localeCompare(y.code))) {
      out.push({ ...a, depth })
      walk(a.id, depth + 1)
    }
  }
  walk(0, 0)
  return out
}

export function AccountsTab() {
  const { data, isLoading, error, refetch } = useGetAccountsQuery()
  const rows = useMemo(() => (data ? flatten(data) : []), [data])

  if (error && !data) return <QueryError error={error} onRetry={refetch} />

  return (
    <div className="panel overflow-hidden">
      <div className="overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th scope="col" className="w-28">
                الكود
              </th>
              <th scope="col">الحساب</th>
              <th scope="col">النوع</th>
              <th scope="col" className="cell-end">
                الرصيد (ج.م)
              </th>
            </tr>
          </thead>
          <tbody>
            {isLoading
              ? Array.from({ length: 12 }, (_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 4 }, (_, j) => (
                      <td key={j}>
                        <div className="skeleton h-3.5 w-2/3" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows.map((a) => (
                  <tr key={a.id}>
                    <td className={`num ${a.is_group ? 'text-fg-2' : 'text-fg-3'}`}>{a.code}</td>
                    <td style={{ paddingInlineStart: `${1 + a.depth * 1.5}rem` }} className={a.depth === 0 ? 'font-medium' : a.is_group ? 'text-fg' : 'text-fg-2'}>
                      {a.name}
                    </td>
                    <td className="text-fg-3">{a.depth === 0 ? ACCOUNT_TYPE[a.type] : ''}</td>
                    <td className={`num cell-end ${a.depth === 0 ? 'font-medium' : a.is_group ? '' : 'text-fg-2'}`}>
                      {a.balance < 0 ? `(${amount(-a.balance)})` : amount(a.balance)}
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
