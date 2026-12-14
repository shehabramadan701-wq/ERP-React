import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { LinesEditor, newLine } from '../../components/documents/LinesEditor'
import { TotalsBlock } from '../../components/documents/TotalsBlock'
import { fieldError } from '../../api/errors'
import { todayIso, addDaysIso } from '../../lib/format'
import { pushToast } from '../ui/uiSlice'
import { useCreateInvoiceMutation, useGetCustomersQuery } from './accountingApi'
import { useGetProductsQuery } from '../products/productsApi'

const SELLABLE = ['printed', 'service', 'stocked']
const blankHead = () => ({ customer_id: '', issue_date: todayIso(), due_date: todayIso() })

export function InvoiceForm({ open, onClose }) {
  const dispatch = useDispatch()
  const { data: customers } = useGetCustomersQuery(undefined, { skip: !open })
  const { data: products } = useGetProductsQuery({ per_page: 100, status: 'active' }, { skip: !open })
  const [create, state] = useCreateInvoiceMutation()
  const [head, setHead] = useState(blankHead)
  const [lines, setLines] = useState(() => [newLine()])

  useEffect(() => {
    if (!open) return
    state.reset()
    setHead(blankHead())
    setLines([newLine()])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const sellable = products?.data.filter((p) => SELLABLE.includes(p.type)) ?? []
  const customer = customers?.find((c) => c.id === Number(head.customer_id))
  const isCompany = customer?.type === 'company'
  const priceOf = (p) => (isCompany ? p.b2b_price : p.sale_price)

  // Companies buy on their agreed terms at B2B prices; walk-in customers pay on the day.
  const pickCustomer = (id) => {
    const c = customers?.find((x) => x.id === Number(id))
    const company = c?.type === 'company'
    setHead((h) => ({ ...h, customer_id: id, due_date: addDaysIso(h.issue_date, company ? c.payment_terms : 0) }))
    const byId = new Map(sellable.map((p) => [p.id, p]))
    setLines((ls) =>
      ls.map((l) => {
        const p = byId.get(Number(l.product_id))
        return p ? { ...l, unit_price: String((company ? p.b2b_price : p.sale_price) ?? '') } : l
      }),
    )
  }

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
      description="المنتجات الجاهزة تُخصم من المخزون عند الإصدار. المطبوعات والخدمات تُنفَّذ حسب الطلب."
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
          <Field
            label="العميل"
            error={err('customer_id')}
            hint={customer ? (isCompany ? `عميل شركة: أسعار الشركات، والسداد خلال ${customer.payment_terms} يومًا.` : 'عميل فرد: سعر الأفراد، والسداد عند الاستلام.') : undefined}
          >
            <select className="control" value={head.customer_id} onChange={(e) => pickCustomer(e.target.value)}>
              <option value="">اختر عميلًا</option>
              <optgroup label="شركات">
                {customers
                  ?.filter((c) => c.type === 'company')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="أفراد">
                {customers
                  ?.filter((c) => c.type !== 'company')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </optgroup>
            </select>
          </Field>
          <Field label="تاريخ الإصدار" error={err('issue_date')}>
            <input
              type="date"
              className="control num"
              value={head.issue_date}
              onChange={(e) => {
                const issue = e.target.value
                setHead((h) => ({ ...h, issue_date: issue, due_date: issue ? addDaysIso(issue, isCompany ? customer.payment_terms : 0) : h.due_date }))
              }}
            />
          </Field>
          <Field label="تاريخ الاستحقاق" error={err('due_date')}>
            <input type="date" className="control num" value={head.due_date} onChange={(e) => setHead((h) => ({ ...h, due_date: e.target.value }))} />
          </Field>
        </div>

        <div className="mt-6">
          <LinesEditor lines={lines} onChange={setLines} products={sellable} priceOf={priceOf} errorFor={err} />
        </div>

        <div className="mt-4 flex justify-end">
          <TotalsBlock lines={lines} />
        </div>
      </form>
    </Modal>
  )
}
