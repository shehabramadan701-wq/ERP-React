import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { Plus, X } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { fieldError } from '../../api/errors'
import { number, todayIso } from '../../lib/format'
import { pushToast } from '../ui/uiSlice'
import { useCreateJournalMutation, useGetAccountsQuery } from './accountingApi'

const newLine = () => ({ key: crypto.randomUUID(), account_id: '', debit: '', credit: '' })

export function JournalForm({ open, onClose }) {
  const dispatch = useDispatch()
  const { data: accounts } = useGetAccountsQuery(undefined, { skip: !open })
  const [create, state] = useCreateJournalMutation()
  const [head, setHead] = useState({ date: todayIso(), description: '' })
  const [lines, setLines] = useState([newLine(), newLine()])

  useEffect(() => {
    if (!open) return
    state.reset()
    setHead({ date: todayIso(), description: '' })
    setLines([newLine(), newLine()])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const postable = accounts?.filter((a) => !a.is_group) ?? []
  const update = (key, patch) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  const debit = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0)
  const credit = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0)
  const diff = debit - credit

  const submit = async (post) => {
    const res = await create({ ...head, post, lines: lines.map(({ key, ...l }) => l) })
    if (res.error) return
    dispatch(pushToast(post ? `رُحّل القيد ${res.data.data.number}` : `حُفظ القيد ${res.data.data.number} كمسودة`))
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="قيد يومية جديد"
      description="القيد يُرحّل فقط إذا تساوى المدين والدائن."
      footer={
        <>
          <button type="button" className="btn btn-ghost me-auto" onClick={onClose}>
            إلغاء
          </button>
          <button type="button" className="btn btn-secondary" disabled={state.isLoading} onClick={() => submit(false)}>
            حفظ كمسودة
          </button>
          <button type="submit" form="journal-form" className="btn btn-primary" disabled={state.isLoading || diff !== 0 || debit === 0}>
            ترحيل القيد
          </button>
        </>
      }
    >
      <form
        id="journal-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          submit(true)
        }}
      >
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2.5fr)]">
          <Field label="التاريخ" error={fieldError(state.error, 'date')}>
            <input type="date" className="control num" value={head.date} onChange={(e) => setHead((h) => ({ ...h, date: e.target.value }))} />
          </Field>
          <Field label="البيان" error={fieldError(state.error, 'description')}>
            <input className="control" placeholder="مثال: سداد إيجار فرع مدينة نصر عن ديسمبر" value={head.description} onChange={(e) => setHead((h) => ({ ...h, description: e.target.value }))} />
          </Field>
        </div>

        <div className="mt-6 overflow-hidden rounded-[var(--radius-md)] border border-line">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">الحساب</th>
                <th scope="col" className="w-36">
                  مدين
                </th>
                <th scope="col" className="w-36">
                  دائن
                </th>
                <th scope="col" className="w-10">
                  <span className="sr-only">حذف</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, idx) => (
                <tr key={l.key}>
                  <td className="!py-2">
                    <select className="control" value={l.account_id} onChange={(e) => update(l.key, { account_id: e.target.value })} aria-label={`حساب السطر ${idx + 1}`}>
                      <option value="">اختر حسابًا</option>
                      {postable.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} — {a.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="!py-2">
                    <input className="control num" type="number" min="0" value={l.debit} onChange={(e) => update(l.key, { debit: e.target.value, credit: e.target.value ? '' : l.credit })} aria-label={`مدين السطر ${idx + 1}`} />
                  </td>
                  <td className="!py-2">
                    <input className="control num" type="number" min="0" value={l.credit} onChange={(e) => update(l.key, { credit: e.target.value, debit: e.target.value ? '' : l.debit })} aria-label={`دائن السطر ${idx + 1}`} />
                  </td>
                  <td className="!py-2">
                    <button type="button" className="btn btn-ghost btn-icon" disabled={lines.length <= 2} aria-label={`حذف السطر ${idx + 1}`} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                      <X />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="text-sm">
                <td className="px-4 py-3 text-fg-2">الإجمالي</td>
                <td className="num px-4 py-3">{number(debit)}</td>
                <td className="num px-4 py-3">{number(credit)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLines((ls) => [...ls, newLine()])}>
            <Plus />
            إضافة سطر
          </button>
          <p className="status text-sm" data-tone={debit === 0 ? 'neutral' : diff === 0 ? 'good' : 'warn'} role="status">
            {debit === 0 ? 'اكتب مبالغ القيد' : diff === 0 ? 'القيد متوازن' : `الفرق ${number(Math.abs(diff))} ج.م في جانب ${diff > 0 ? 'المدين' : 'الدائن'}`}
          </p>
        </div>
        {fieldError(state.error, 'lines') ? <p className="field-error">{fieldError(state.error, 'lines')}</p> : null}
      </form>
    </Modal>
  )
}
