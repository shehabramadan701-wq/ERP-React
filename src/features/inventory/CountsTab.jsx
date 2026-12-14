import { useEffect, useState } from 'react'
import { ClipboardList } from 'lucide-react'
import { useGetStockCountsQuery, useGetStockCountQuery, useOpenStockCountMutation, useSaveStockCountMutation, useApproveStockCountMutation } from '../../api/operationsApi'
import { useRun } from '../../lib/useRun'
import { number, money, dayMonth, signed } from '../../lib/format'
import { COUNT_STATUS } from '../../lib/labels'
import { DataTable } from '../../components/ui/DataTable'
import { Status } from '../../components/ui/Status'
import { Modal } from '../../components/ui/Modal'
import { QueryError } from '../../components/ui/QueryError'
import { useCan } from '../auth/useCan'

export function CountsTab({ warehouses }) {
  const { data, isLoading, isFetching, error, refetch } = useGetStockCountsQuery()
  const [open, setOpen] = useState(null)
  const [warehouseId, setWarehouseId] = useState('')
  const [start, startState] = useOpenStockCountMutation()
  const canOpen = useCan('inventory', 'create')
  const run = useRun()

  const columns = [
    { key: 'number', header: 'الجرد', render: (c) => <span className="num text-fg-2">{c.number}</span> },
    { key: 'warehouse', header: 'المخزن', render: (c) => c.warehouse?.name },
    { key: 'date', header: 'التاريخ', render: (c) => <span className="text-fg-2">{dayMonth(c.date)}</span> },
    {
      key: 'progress',
      header: 'اتعد',
      render: (c) => (
        <span className="num text-fg-2">
          {c.lines_counted} من {c.lines_total}
        </span>
      ),
    },
    { key: 'differences', header: 'فروق', align: 'end', render: (c) => <span className={`num ${c.differences ? 'text-warn' : 'text-fg-3'}`}>{c.differences || '—'}</span> },
    { key: 'value', header: 'قيمة الفرق', align: 'end', render: (c) => <span className="num">{c.difference_value ? signed(c.difference_value, (v) => number(v)) : '—'}</span> },
    { key: 'status', header: 'الحالة', render: (c) => <Status map={COUNT_STATUS} value={c.status} /> },
  ]

  if (error && !data) return <QueryError error={error} onRetry={refetch} />
  return (
    <>
      {canOpen ? (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <select className="control w-auto min-w-56" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} aria-label="المخزن">
            <option value="">اختر مخزن للجرد</option>
            {warehouses?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!warehouseId || startState.isLoading}
            onClick={async () => {
              const res = await run(start({ warehouse_id: warehouseId }), (r) => `اتفتح ${r.data.number}`)
              if (res) setOpen(res.data.id)
            }}
          >
            <ClipboardList />
            بدء جرد
          </button>
        </div>
      ) : null}
      <div className="panel overflow-hidden">
        <DataTable columns={columns} rows={data} isLoading={isLoading} isFetching={isFetching} onRowClick={(c) => setOpen(c.id)} skeletonRows={3} empty={<p className="py-10 text-center text-xs text-fg-3">مفيش جرد لسه.</p>} />
      </div>
      <CountSheet id={open} onClose={() => setOpen(null)} />
    </>
  )
}

// The count sheet: the system quantity is hidden while counting would bias the count,
// so it shows only after a number is entered.
function CountSheet({ id, onClose }) {
  const { data: c } = useGetStockCountQuery(id, { skip: !id })
  const [save, saveState] = useSaveStockCountMutation()
  const [approve, approveState] = useApproveStockCountMutation()
  const canCount = useCan('inventory', 'update')
  const run = useRun()
  const [counted, setCounted] = useState({})
  useEffect(() => {
    if (c) setCounted(Object.fromEntries(c.lines.map((l) => [l.product_id, l.counted == null ? '' : String(l.counted)])))
  }, [c])
  const editable = c?.status === 'counting' && canCount
  const lines = () => c.lines.map((l) => ({ product_id: l.product_id, counted: counted[l.product_id] }))
  const value = c?.lines.reduce((s, l) => (counted[l.product_id] === '' || counted[l.product_id] == null ? s : s + (Number(counted[l.product_id]) - l.system) * l.product.cost_price), 0) ?? 0

  return (
    <Modal
      open={Boolean(id)}
      onClose={onClose}
      size="lg"
      title={c ? `${c.number}، ${c.warehouse?.name}` : 'جرد'}
      description={c ? (c.status === 'approved' ? `اتعتمد. الفروق اتسجلت تسوية جرد${c.approved_by ? ` بواسطة ${c.approved_by}` : ''}.` : 'اكتب العدد الفعلي على الرف. الاعتماد بيسوّي المخزن والحسابات بالفرق.') : ''}
      footer={
        editable ? (
          <>
            <span className="me-auto text-xs text-fg-3">
              قيمة الفرق لحد دلوقتي <span className={`num ${value < 0 ? 'text-bad' : ''}`}>{money(value)}</span>
            </span>
            <button type="button" className="btn btn-secondary" disabled={saveState.isLoading} onClick={() => run(save({ id, lines: lines() }), 'اتحفظ العد')}>
              حفظ
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={approveState.isLoading}
              onClick={async () => {
                if (!(await run(save({ id, lines: lines() })))) return
                if (await run(approve(id), 'اتعتمد الجرد واتسوّى المخزن')) onClose()
              }}
            >
              اعتماد الجرد
            </button>
          </>
        ) : null
      }
    >
      {c ? (
        <div className="max-h-[60vh] overflow-auto rounded-[var(--radius-md)] border border-line">
          <table className="table">
            <thead className="sticky top-0 bg-surface">
              <tr>
                <th>الصنف</th>
                <th className="cell-end w-36">العدد الفعلي</th>
                <th className="cell-end">على السيستم</th>
                <th className="cell-end">الفرق</th>
              </tr>
            </thead>
            <tbody>
              {c.lines.map((l) => {
                const v = counted[l.product_id]
                const entered = v !== '' && v != null
                const diff = entered ? Number(v) - l.system : null
                return (
                  <tr key={l.product_id}>
                    <td>
                      <div>{l.product.name}</div>
                      <div className="num text-2xs text-fg-3">{l.product.sku}</div>
                    </td>
                    <td className="cell-end">
                      {editable ? (
                        <input className="control num" type="number" min="0" aria-label={`العدد الفعلي لـ ${l.product.name}`} value={v ?? ''} onChange={(e) => setCounted((m) => ({ ...m, [l.product_id]: e.target.value }))} />
                      ) : (
                        <span className="num">{entered ? number(Number(v)) : '—'}</span>
                      )}
                    </td>
                    <td className="cell-end num text-fg-2">{entered || !editable ? number(l.system) : '••'}</td>
                    <td className={`cell-end num ${diff ? (diff < 0 ? 'text-bad' : 'text-warn') : 'text-fg-3'}`}>{diff == null ? '' : diff ? signed(diff) : '0'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="skeleton h-64" />
      )}
    </Modal>
  )
}
