import { Fragment, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useGetJournalQuery } from './accountingApi'
import { useListParams } from '../../lib/hooks'
import { number, date } from '../../lib/format'
import { JOURNAL_STATUS } from '../../lib/labels'
import { SearchInput } from '../../components/ui/SearchInput'
import { Pagination } from '../../components/ui/Pagination'
import { Status } from '../../components/ui/Status'
import { QueryError } from '../../components/ui/QueryError'

export function JournalTab() {
  const [params, setParam] = useListParams()
  const query = { search: params.search, status: params.status, page: params.page }
  const { data, isLoading, isFetching, error, refetch } = useGetJournalQuery(query)
  const [open, setOpen] = useState(() => new Set())

  const toggle = (id) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={params.search} onChange={(v) => setParam('search', v)} placeholder="ابحث برقم القيد أو البيان" />
        <select className="control w-auto min-w-32" value={params.status ?? ''} onChange={(e) => setParam('status', e.target.value)} aria-label="الحالة">
          <option value="">كل القيود</option>
          <option value="posted">مُرحّلة</option>
          <option value="draft">مسودات</option>
        </select>
      </div>
      {error && !data ? (
        <QueryError error={error} onRetry={refetch} />
      ) : (
        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className={`table ${isFetching && !isLoading ? 'is-refetching' : ''}`}>
              <thead>
                <tr>
                  <th scope="col" className="w-10">
                    <span className="sr-only">تفاصيل</span>
                  </th>
                  <th scope="col">رقم القيد</th>
                  <th scope="col">التاريخ</th>
                  <th scope="col">البيان</th>
                  <th scope="col" className="cell-end">
                    المبلغ
                  </th>
                  <th scope="col">الحالة</th>
                  <th scope="col">أنشأه</th>
                </tr>
              </thead>
              <tbody>
                {isLoading
                  ? Array.from({ length: 8 }, (_, i) => (
                      <tr key={i}>
                        {Array.from({ length: 7 }, (_, j) => (
                          <td key={j}>
                            <div className="skeleton h-3.5 w-3/4" />
                          </td>
                        ))}
                      </tr>
                    ))
                  : data?.data.map((j) => {
                      const expanded = open.has(j.id)
                      return (
                        <Fragment key={j.id}>
                          <tr className="cursor-pointer" onClick={() => toggle(j.id)}>
                            <td>
                              <button
                                type="button"
                                className="btn btn-ghost btn-icon btn-sm"
                                aria-expanded={expanded}
                                aria-label={`أسطر القيد ${j.number}`}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  toggle(j.id)
                                }}
                              >
                                <ChevronDown className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
                              </button>
                            </td>
                            <td className="num whitespace-nowrap text-fg-2">{j.number}</td>
                            <td className="whitespace-nowrap text-fg-2">{date(j.date)}</td>
                            <td className="min-w-[220px]">{j.description}</td>
                            <td className="num cell-end">{number(j.total)}</td>
                            <td>
                              <Status map={JOURNAL_STATUS} value={j.status} />
                            </td>
                            <td className="whitespace-nowrap text-fg-2">{j.created_by?.name}</td>
                          </tr>
                          {expanded ? (
                            <tr className="!bg-transparent">
                              <td />
                              <td colSpan={6} className="!pt-0">
                                <table className="w-full max-w-2xl text-xs">
                                  <thead>
                                    <tr className="text-fg-3">
                                      <th className="py-1.5 text-start font-normal">الحساب</th>
                                      <th className="w-28 py-1.5 text-end font-normal">مدين</th>
                                      <th className="w-28 py-1.5 text-end font-normal">دائن</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {j.lines.map((l, i) => (
                                      <tr key={i} className="border-t border-line-soft">
                                        <td className="py-1.5">
                                          <span className="num me-2 text-fg-3">{l.account?.code}</span>
                                          {l.account?.name}
                                        </td>
                                        <td className="num py-1.5 text-end">{l.debit ? number(l.debit) : '—'}</td>
                                        <td className="num py-1.5 text-end">{l.credit ? number(l.credit) : '—'}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      )
                    })}
              </tbody>
            </table>
          </div>
          <Pagination meta={data?.meta} onPage={(p) => setParam('page', p)} noun="قيد" />
        </div>
      )}
    </>
  )
}
