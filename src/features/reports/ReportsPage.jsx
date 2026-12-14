import { Download, Printer } from 'lucide-react'
import { useGetReportsQuery, useGetReportQuery } from '../../api/operationsApi'
import { useListParams } from '../../lib/hooks'
import { amount, number, compact, percent, money, date, todayIso } from '../../lib/format'
import { PageHeader } from '../../components/ui/PageHeader'
import { QueryError } from '../../components/ui/QueryError'
import { BarList } from '../../components/charts/BarList'
import { SegmentedBar } from '../../components/charts/SegmentedBar'

const yearStart = () => `${todayIso().slice(0, 4)}-01-01`

const cell = (type, v) => {
  if (v == null || v === '') return ''
  if (type === 'money') return amount(v)
  if (type === 'number') return Number.isInteger(v) ? number(v) : String(v)
  if (type === 'percent') return percent(v)
  return v
}

// CSV with a BOM so Excel opens the Arabic correctly.
function downloadCsv(report) {
  const esc = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`
  const plain = (type, v) => (v == null ? '' : type === 'percent' ? (v * 100).toFixed(1) : v)
  const rows = [report.columns.map((c) => esc(c.label)).join(',')]
  for (const r of report.rows) rows.push(report.columns.map((c) => esc(plain(c.type, r[c.key]))).join(','))
  if (report.totals) rows.push(report.columns.map((c) => esc(plain(c.type, report.totals[c.key]))).join(','))
  const blob = new Blob(['﻿' + rows.join('\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${report.key}-${report.to}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

export default function ReportsPage() {
  const [params, setParam] = useListParams()
  const { data: list } = useGetReportsQuery()
  const key = params.report ?? 'income'
  const meta = list?.find((r) => r.key === key)
  const from = params.from ?? yearStart()
  const to = params.to ?? todayIso()
  const { data: report, isFetching, error, refetch } = useGetReportQuery({ key, from: meta?.as_of ? undefined : from, to })
  const groups = list ? [...new Set(list.map((r) => r.group))] : []

  return (
    <>
      <PageHeader title="التقارير" description="كل التقارير محسوبة من نفس القيود والمستندات اللي في السيستم، فالأرقام بتتطابق مع الحسابات." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label="التقارير" className="min-w-0 lg:sticky lg:top-20 lg:self-start">
          <div className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:gap-5 lg:overflow-visible lg:px-0">
            {groups.map((g) => (
              <div key={g} className="contents lg:block">
                <div className="mb-1.5 hidden px-3 text-2xs text-fg-3 lg:block">{g}</div>
                <ul className="contents lg:flex lg:flex-col lg:gap-0.5">
                  {list
                    .filter((r) => r.group === g)
                    .map((r) => (
                      <li key={r.key} className="shrink-0">
                        <button
                          type="button"
                          onClick={() => setParam('report', r.key)}
                          aria-current={r.key === key ? 'page' : undefined}
                          className={`w-full whitespace-nowrap rounded-[var(--radius-md)] px-3 py-2 text-start text-sm transition-colors ${r.key === key ? 'bg-surface-2 text-fg' : 'text-fg-2 hover:bg-surface-2/60 hover:text-fg'}`}
                        >
                          {r.title}
                        </button>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        <section className="min-w-0" aria-labelledby="report-title">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="report-title" className="text-lg">
                {report?.title ?? meta?.title ?? ' '}
              </h2>
              <p className="mt-0.5 text-xs text-fg-3">{report ? (report.as_of ? `حتى ${date(report.to)}` : `من ${date(report.from)} إلى ${date(report.to)}`) : ' '}</p>
            </div>
            <div className="flex flex-wrap items-end gap-2 print:hidden">
              {!meta?.as_of ? (
                <label className="text-2xs text-fg-3">
                  من
                  <input type="date" className="control num mt-1 w-auto" value={from} max={to} onChange={(e) => setParam('from', e.target.value)} />
                </label>
              ) : null}
              <label className="text-2xs text-fg-3">
                {meta?.as_of ? 'حتى' : 'إلى'}
                <input type="date" className="control num mt-1 w-auto" value={to} onChange={(e) => setParam('to', e.target.value)} />
              </label>
              <button type="button" className="btn btn-secondary" disabled={!report} onClick={() => downloadCsv(report)}>
                <Download />
                تصدير لـ Excel
              </button>
              <button type="button" className="btn btn-ghost btn-icon" aria-label="طباعة" onClick={() => window.print()}>
                <Printer />
              </button>
            </div>
          </div>

          {error && !report ? (
            <QueryError error={error} onRetry={refetch} />
          ) : !report ? (
            <div className="skeleton h-96" />
          ) : (
            <div className={isFetching ? 'opacity-60 transition-opacity' : ''}>
              {report.highlights ? (
                <div className="panel mb-4 grid grid-cols-1 gap-4 p-5 sm:grid-cols-3">
                  {report.highlights.map((h) => (
                    <div key={h.label}>
                      <div className="text-xs text-fg-3">{h.label}</div>
                      <div className="num mt-1.5 text-xl font-medium">{money(h.value)}</div>
                      {h.note ? <div className="mt-1 text-2xs text-fg-3">{h.note}</div> : null}
                    </div>
                  ))}
                </div>
              ) : null}
              {report.chart?.rows?.some((r) => r.value) ? (
                <div className="panel mb-4 p-5">
                  {report.chart.label ? <div className="mb-4 text-xs text-fg-3">{report.chart.label}</div> : null}
                  {report.chart.type === 'segments' ? (
                    <SegmentedBar parts={report.chart.rows.map((r) => ({ label: r.label, value: r.value }))} format={money} label={report.title} />
                  ) : (
                    <BarList rows={report.chart.rows.filter((r) => r.value).slice(0, 10)} format={report.chart.format === 'number' ? number : compact} />
                  )}
                </div>
              ) : null}
              <div className="panel overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      {report.columns.map((c) => (
                        <th key={c.key} className={c.type !== 'text' ? 'cell-end' : ''} scope="col">
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.rows.length ? (
                      report.rows.map((r, i) =>
                        r.section ? (
                          <tr key={i}>
                            <th colSpan={report.columns.length} scope="colgroup" className="!bg-surface-2/50 text-start text-xs font-medium text-fg-2">
                              {r.name}
                            </th>
                          </tr>
                        ) : (
                          <tr key={i} className={r.subtotal ? 'font-medium' : ''}>
                            {report.columns.map((c) => (
                              <td key={c.key} className={`${c.type !== 'text' ? 'cell-end num' : ''} ${c.key === 'code' ? 'num text-fg-3' : ''} ${r.grand ? 'border-t border-line' : ''}`}>
                                {cell(c.type, r[c.key])}
                              </td>
                            ))}
                          </tr>
                        ),
                      )
                    ) : (
                      <tr>
                        <td colSpan={report.columns.length} className="py-12 text-center text-xs text-fg-3">
                          مفيش بيانات في الفترة دي.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {report.totals ? (
                    <tfoot>
                      <tr className="font-medium">
                        {report.columns.map((c) => (
                          <td key={c.key} className={`border-t border-line ${c.type !== 'text' ? 'cell-end num' : ''}`}>
                            {cell(c.type, report.totals[c.key])}
                          </td>
                        ))}
                      </tr>
                    </tfoot>
                  ) : null}
                </table>
              </div>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
