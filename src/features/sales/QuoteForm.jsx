import { useEffect, useState } from 'react'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { LinesEditor, newLine } from '../../components/documents/LinesEditor'
import { TotalsBlock } from '../../components/documents/TotalsBlock'
import { CustomerSelect } from '../../components/documents/CustomerSelect'
import { fieldError } from '../../api/errors'
import { todayIso, addDaysIso, dayMonth } from '../../lib/format'
import { useRun } from '../../lib/useRun'
import { useCreateQuoteMutation, useGetCustomerListQuery } from '../../api/operationsApi'
import { useGetProductsQuery } from '../products/productsApi'

const SELLABLE = ['printed', 'service', 'stocked']

export function QuoteForm({ open, onClose }) {
  const run = useRun()
  const { data: customers } = useGetCustomerListQuery(undefined, { skip: !open })
  const { data: products } = useGetProductsQuery({ per_page: 100, status: 'active' }, { skip: !open })
  const [create, state] = useCreateQuoteMutation()
  const [customerId, setCustomerId] = useState('')
  const [validDays, setValidDays] = useState('14')
  const [lines, setLines] = useState(() => [newLine()])

  useEffect(() => {
    if (!open) return
    state.reset()
    setCustomerId('')
    setValidDays('14')
    setLines([newLine()])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const sellable = products?.data.filter((p) => SELLABLE.includes(p.type)) ?? []
  const customer = customers?.find((c) => c.id === Number(customerId))
  const isCompany = customer?.type === 'company'
  const priceOf = (p) => (isCompany ? p.b2b_price : p.sale_price)

  const pick = (id) => {
    setCustomerId(id)
    const c = customers?.find((x) => x.id === Number(id))
    const byId = new Map(sellable.map((p) => [p.id, p]))
    setLines((ls) => ls.map((l) => (byId.get(Number(l.product_id)) ? { ...l, unit_price: String(c?.type === 'company' ? byId.get(Number(l.product_id)).b2b_price : byId.get(Number(l.product_id)).sale_price) } : l)))
  }

  const submit = async (send) => {
    const done = await run(
      create({
        customer_id: customerId,
        date: todayIso(),
        valid_days: validDays,
        send,
        items: lines.map(({ product_id, quantity, unit_price }) => ({ product_id: Number(product_id), quantity: Number(quantity), unit_price: Number(unit_price) })),
      }),
      (res) => (send ? `اتبعت عرض السعر ${res.data.number}` : `اتحفظ عرض السعر ${res.data.number} كمسودة`),
    )
    if (done) onClose()
  }
  const err = (k) => fieldError(state.error, k)

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="عرض سعر جديد"
      description="لما العميل يوافق، العرض يتحول لأمر بيع بنفس الأسعار، وأمر البيع يفتح أوامر الشغل في المطبعة."
      footer={
        <>
          <button type="button" className="btn btn-ghost me-auto" onClick={onClose}>
            إلغاء
          </button>
          <button type="button" className="btn btn-secondary" disabled={state.isLoading} onClick={() => submit(false)}>
            حفظ كمسودة
          </button>
          <button type="submit" form="quote-form" className="btn btn-primary" disabled={state.isLoading}>
            إرسال للعميل
          </button>
        </>
      }
    >
      <form
        id="quote-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          submit(true)
        }}
      >
        <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Field label="العميل" error={err('customer_id')} hint={customer ? (isCompany ? 'أسعار الشركات.' : 'سعر الأفراد.') : undefined}>
            <CustomerSelect customers={customers} value={customerId} onChange={pick} />
          </Field>
          <Field label="صالح لمدة (يوم)" hint={`لحد ${dayMonth(addDaysIso(todayIso(), Number(validDays) || 0))}`}>
            <input className="control num" type="number" min="1" value={validDays} onChange={(e) => setValidDays(e.target.value)} />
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
