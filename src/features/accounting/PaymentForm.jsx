import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { fieldError } from '../../api/errors'
import { money } from '../../lib/format'
import { pushToast } from '../ui/uiSlice'
import { useRecordPaymentMutation } from './accountingApi'

export function PaymentForm({ invoice, onClose }) {
  const dispatch = useDispatch()
  const [amount, setAmount] = useState('')
  const [record, state] = useRecordPaymentMutation()

  useEffect(() => {
    if (invoice) {
      state.reset()
      setAmount(String(invoice.balance))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoice])

  const onSubmit = async (e) => {
    e.preventDefault()
    const res = await record({ id: invoice.id, amount })
    if (res.error) return
    dispatch(pushToast(`سُجّلت دفعة ${money(Number(amount))} على ${invoice.number}`))
    onClose()
  }

  return (
    <Modal
      open={invoice !== null}
      onClose={onClose}
      size="sm"
      title="تسجيل دفعة"
      description={invoice ? `${invoice.number} — ${invoice.customer?.name}` : ''}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <button type="submit" form="payment-form" className="btn btn-primary" disabled={state.isLoading}>
            {state.isLoading ? 'جارٍ التسجيل…' : 'تسجيل الدفعة'}
          </button>
        </>
      }
    >
      {invoice ? (
        <form id="payment-form" onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs text-fg-3">إجمالي الفاتورة</dt>
              <dd className="mt-1">{money(invoice.total)}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-3">المتبقي</dt>
              <dd className="mt-1">{money(invoice.balance)}</dd>
            </div>
          </dl>
          <Field label="المبلغ المحصّل (ج.م)" error={fieldError(state.error, 'amount')}>
            <input className="control num" type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
          </Field>
        </form>
      ) : null}
    </Modal>
  )
}
