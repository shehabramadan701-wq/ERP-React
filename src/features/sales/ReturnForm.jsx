import { useEffect, useState } from 'react'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { SearchInput } from '../../components/ui/SearchInput'
import { fieldError } from '../../api/errors'
import { amount, money, number, dayMonth } from '../../lib/format'
import { useRun } from '../../lib/useRun'
import { documentTotals } from '../../domain/documents'
import { useGetReturnableQuery, useCreateReturnMutation } from '../../api/operationsApi'
import { useGetInvoicesQuery } from '../accounting/accountingApi'

// A credit note: pick the invoice, say how much of each line came back and why.
export function ReturnForm({ open, onClose, invoiceId: given = null }) {
  const run = useRun()
  const [invoiceId, setInvoiceId] = useState(given)
  const [search, setSearch] = useState('')
  const [qty, setQty] = useState({})
  const [reason, setReason] = useState('')
  const [create, state] = useCreateReturnMutation()
  const { data: found } = useGetInvoicesQuery({ search, per_page: 6 }, { skip: !open || Boolean(invoiceId) || search.length < 2 })
  const { data } = useGetReturnableQuery(invoiceId, { skip: !open || !invoiceId })

  useEffect(() => {
    if (!open) return
    state.reset()
    setInvoiceId(given)
    setSearch('')
    setQty({})
    setReason('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, given])

  const lines = data?.items.filter((it) => it.left > 0) ?? []
  const picked = lines.map((it) => ({ ...it, quantity: Number(qty[it.product_id]) || 0 })).filter((it) => it.quantity > 0)
  const totals = documentTotals(picked)

  const submit = async (e) => {
    e.preventDefault()
    const done = await run(create({ invoice_id: invoiceId, reason, items: lines.map((it) => ({ product_id: it.product_id, quantity: Number(qty[it.product_id]) || 0 })) }), (r) => `اتسجل المرتجع ${r.data.number}`)
    if (done) onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="مرتجع مبيعات"
      description="بيقلل مديونية العميل ويرجّع الضريبة. المنتجات الجاهزة بترجع المخزن بسعر التكلفة."
      footer={
        invoiceId ? (
          <>
            <button type="button" className="btn btn-ghost me-auto" onClick={onClose}>
              إلغاء
            </button>
            <button type="submit" form="return-form" className="btn btn-primary" disabled={state.isLoading || !picked.length}>
              تسجيل المرتجع {picked.length ? money(totals.total) : ''}
            </button>
          </>
        ) : null
      }
    >
      {!invoiceId ? (
        <div className="flex flex-col gap-3">
          <SearchInput value={search} onChange={setSearch} placeholder="اكتب رقم الفاتورة أو اسم العميل" className="w-full" />
          <ul className="divide-y divide-line-soft rounded-[var(--radius-md)] border border-line">
            {search.length < 2 ? <li className="px-4 py-6 text-center text-xs text-fg-3">ابدأ بكتابة رقم الفاتورة.</li> : null}
            {found?.data
              .filter((i) => i.status !== 'draft')
              .map((i) => (
                <li key={i.id}>
                  <button type="button" className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start hover:bg-surface-2" onClick={() => setInvoiceId(i.id)}>
                    <span className="min-w-0">
                      <span className="num block text-sm">{i.number}</span>
                      <span className="block truncate text-xs text-fg-3">
                        {i.customer?.name} — {dayMonth(i.issue_date)}
                      </span>
                    </span>
                    <span className="num text-sm text-fg-2">{amount(i.total)}</span>
                  </button>
                </li>
              ))}
          </ul>
        </div>
      ) : (
        <form id="return-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
          {data ? (
            <p className="text-sm text-fg-2">
              <span className="num text-fg">{data.invoice.number}</span> — {data.invoice.customer?.name}، الإجمالي {money(data.invoice.total)}
            </p>
          ) : (
            <div className="skeleton h-5 w-64" />
          )}
          <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line">
            <table className="table">
              <thead>
                <tr>
                  <th>الصنف</th>
                  <th className="cell-end">اتباع</th>
                  <th className="cell-end">اترجع قبل كده</th>
                  <th className="cell-end w-36">المرتجع الآن</th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((it, i) => (
                  <tr key={it.product_id}>
                    <td>
                      {it.description}
                      {fieldError(state.error, `items.${i}.quantity`) ? <p className="field-error">{fieldError(state.error, `items.${i}.quantity`)}</p> : null}
                    </td>
                    <td className="cell-end num">{number(it.quantity)}</td>
                    <td className="cell-end num text-fg-3">{it.returned ? number(it.returned) : '—'}</td>
                    <td className="cell-end">
                      <input
                        className="control num"
                        type="number"
                        min="0"
                        max={it.left}
                        disabled={!it.left}
                        value={qty[it.product_id] ?? ''}
                        placeholder={it.left ? `حتى ${number(it.left)}` : 'اترجع كله'}
                        onChange={(e) => setQty((q) => ({ ...q, [it.product_id]: e.target.value }))}
                        aria-label={`الكمية المرتجعة من ${it.description}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {fieldError(state.error, 'items') ? <p className="field-error">{fieldError(state.error, 'items')}</p> : null}
          <Field label="سبب المرتجع" error={fieldError(state.error, 'reason')}>
            <input className="control" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثلًا: اللون مختلف عن البروفة" />
          </Field>
        </form>
      )}
    </Modal>
  )
}
