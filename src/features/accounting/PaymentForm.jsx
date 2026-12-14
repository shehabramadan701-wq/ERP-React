import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { fieldError } from '../../api/errors'
import { money } from '../../lib/format'
import { pushToast } from '../ui/uiSlice'
import { useGetAccountsQuery, useRecordPaymentMutation } from './accountingApi'
import { CASH_ACCOUNTS } from '../../domain/accounts'

export function PaymentForm({ invoice, onClose }) {
  const dispatch = useDispatch()
  const [amount, setAmount] = useState('')
  const [account, setAccount] = useState('1102')
  const [record, state] = useRecordPaymentMutation()
  const { data: accounts } = useGetAccountsQuery(undefined, { skip: !invoice })
  const cashAccounts = accounts?.filter((a) => CASH_ACCOUNTS.includes(a.code)) ?? []

  useEffect(() => {
    if (invoice) {
      state.reset()
      setAmount(String(invoice.balance))
      setAccount('1102')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoice])

  const onSubmit = async (e) => {
    e.preventDefault()
    const res = await record({ id: invoice.id, amount, account })
    if (res.error) return
    const into = cashAccounts.find((a) => a.code === account)?.name
    dispatch(pushToast(`سُجّلت دفعة ${money(Number(amount))} على ${invoice.number}${into ? ` في ${into}` : ''}`))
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
            <input className="control num" type="number" min="0" step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
          </Field>
          <Field label="استُلم في" error={fieldError(state.error, 'account')}>
            <select className="control" value={account} onChange={(e) => setAccount(e.target.value)}>
              {cashAccounts.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.name}
                </option>
              ))}
            </select>
          </Field>
        </form>
      ) : null}
    </Modal>
  )
}
