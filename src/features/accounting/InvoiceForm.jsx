import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { Plus, X } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { fieldError } from '../../api/errors'
import { number, money, todayIso, addDaysIso } from '../../lib/format'
import { pushToast } from '../ui/uiSlice'
import { useCreateInvoiceMutation, useGetCustomersQuery } from './accountingApi'
import { useGetProductsQuery } from '../products/productsApi'

const VAT = 0.14
const newLine = () => ({ key: crypto.randomUUID(), product_id: '', quantity: '1', unit_price: '' })

export function InvoiceForm({ open, onClose }) {
  const dispatch = useDispatch()
  const { data: customers } = useGetCustomersQuery(undefined, { skip: !open })
  const { data: products } = useGetProductsQuery({ per_page: 100, status: 'active' }, { skip: !open })
  const [create, state] = useCreateInvoiceMutation()
  const [head, setHead] = useState({ customer_id: '', issue_date: todayIso(), due_date: addDaysIso(todayIso(), 30) })
  const [lines, setLines] = useState([newLine()])

  useEffect(() => {
    if (!open) return
    state.reset()
    setHead({ customer_id: '', issue_date: todayIso(), due_date: addDaysIso(todayIso(), 30) })
    setLines([newLine()])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const productById = new Map(products?.data.map((p) => [p.id, p]))
  const updateLine = (key, patch) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  const pickProduct = (key, id) => {
    const p = productById.get(Number(id))
    updateLine(key, { product_id: id, unit_price: p ? String(p.sale_price) : '' })
  }

  const subtotal = lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unit_price) || 0), 0)
  const tax = Math.round(subtotal * VAT)

  const submit = async (draft) => {
    const res = await create({
      ...head,
      draft,
      items: lines.map(({ product_id, quantity, unit_price }) => ({ product_id: Number(product_id), quantity: Number(quantity), unit_price: Number(unit_price) })),
    })
    if (res.error) return
    dispatch(pushToast(draft ? `حُفظت المسودة ${res.data.data.number}` : `صدرت الفاتورة ${res.data.data.number}`))
    onClose()
  }

  const err = (k) => fieldError(state.error, k)

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="فاتورة بيع جديدة"
      description="تُخصم الكميات من المخزون عند إصدار الفاتورة، لا عند حفظها كمسودة."
      footer={
        <>
          <button type="button" className="btn btn-ghost me-auto" onClick={onClose}>
            إلغاء
          </button>
          <button type="button" className="btn btn-secondary" disabled={state.isLoading} onClick={() => submit(true)}>
            حفظ كمسودة
          </button>
          <button type="submit" form="invoice-form" className="btn btn-primary" disabled={state.isLoading}>
            {state.isLoading ? 'جارٍ الإصدار…' : 'إصدار الفاتورة'}
          </button>
        </>
      }
    >
      <form
        id="invoice-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          submit(false)
        }}
      >
        <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <Field label="العميل" error={err('customer_id')}>
            <select className="control" value={head.customer_id} onChange={(e) => setHead((h) => ({ ...h, customer_id: e.target.value }))}>
              <option value="">اختر عميلًا</option>
              {customers?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="تاريخ الإصدار" error={err('issue_date')}>
            <input type="date" className="control num" value={head.issue_date} onChange={(e) => setHead((h) => ({ ...h, issue_date: e.target.value }))} />
          </Field>
          <Field label="تاريخ الاستحقاق" error={err('due_date')}>
            <input type="date" className="control num" value={head.due_date} onChange={(e) => setHead((h) => ({ ...h, due_date: e.target.value }))} />
          </Field>
        </div>

        <div className="mt-6 overflow-hidden rounded-[var(--radius-md)] border border-line">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">الصنف</th>
                <th scope="col" className="w-24">
                  الكمية
                </th>
                <th scope="col" className="w-32">
                  سعر الوحدة
                </th>
                <th scope="col" className="cell-end w-32">
                  القيمة
                </th>
                <th scope="col" className="w-10">
                  <span className="sr-only">حذف</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, idx) => {
                const qtyErr = err(`items.${idx}.quantity`)
                const prodErr = err(`items.${idx}.product_id`)
                return (
                  <tr key={l.key}>
                    <td className="!py-2 align-top">
                      <select className="control" value={l.product_id} onChange={(e) => pickProduct(l.key, e.target.value)} aria-label={`صنف السطر ${idx + 1}`} aria-invalid={prodErr ? 'true' : undefined}>
                        <option value="">اختر صنفًا</option>
                        {products?.data.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      {prodErr ? <p className="field-error">{prodErr}</p> : null}
                      {qtyErr ? <p className="field-error">{qtyErr}</p> : null}
                    </td>
                    <td className="!py-2 align-top">
                      <input className="control num" type="number" min="1" value={l.quantity} onChange={(e) => updateLine(l.key, { quantity: e.target.value })} aria-label={`كمية السطر ${idx + 1}`} aria-invalid={qtyErr ? 'true' : undefined} />
                    </td>
                    <td className="!py-2 align-top">
                      <input className="control num" type="number" min="0" value={l.unit_price} onChange={(e) => updateLine(l.key, { unit_price: e.target.value })} aria-label={`سعر السطر ${idx + 1}`} />
                    </td>
                    <td className="num cell-end !py-2 align-top leading-9">{number((Number(l.quantity) || 0) * (Number(l.unit_price) || 0))}</td>
                    <td className="!py-2 align-top">
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        aria-label={`حذف السطر ${idx + 1}`}
                        disabled={lines.length === 1}
                        onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                      >
                        <X />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {err('items') ? <p className="field-error">{err('items')}</p> : null}

        <div className="mt-4 flex flex-wrap items-start justify-between gap-6">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLines((ls) => [...ls, newLine()])}>
            <Plus />
            إضافة سطر
          </button>
          <dl className="grid w-64 grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-sm">
            <dt className="text-fg-2">قبل الضريبة</dt>
            <dd className="num">{number(subtotal)}</dd>
            <dt className="text-fg-2">
              ضريبة القيمة المضافة <span className="ltr">14%</span>
            </dt>
            <dd className="num">{number(tax)}</dd>
            <dt className="border-t border-line pt-2 font-medium">الإجمالي</dt>
            <dd className="border-t border-line pt-2 font-medium">{money(subtotal + tax)}</dd>
          </dl>
        </div>
      </form>
    </Modal>
  )
}
