import { useEffect } from 'react'
import { useDispatch } from 'react-redux'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { useForm } from '../../lib/hooks'
import { pushToast } from '../ui/uiSlice'
import { useCreateUserMutation, useUpdateUserMutation } from './usersApi'

const empty = { name: '', email: '', phone: '', role: '', status: 'active' }

export function UserForm({ open, onClose, user, roles }) {
  const dispatch = useDispatch()
  const { values, bind, setValues, submitted, errorFor } = useForm(empty)
  const [create, createState] = useCreateUserMutation()
  const [update, updateState] = useUpdateUserMutation()
  const state = user ? updateState : createState

  useEffect(() => {
    if (!open) return
    createState.reset()
    updateState.reset()
    setValues(user ? { ...empty, ...user } : empty)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user])

  const role = roles?.find((r) => r.name === values.role)
  const err = (k) => errorFor(state.error, k)

  const onSubmit = async (e) => {
    e.preventDefault()
    submitted()
    const res = user ? await update({ id: user.id, ...values }) : await create(values)
    if (res.error) return
    dispatch(pushToast(user ? `حُفظت بيانات ${values.name}` : `أُرسلت دعوة إلى ${values.email}`))
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={user ? 'تعديل مستخدم' : 'دعوة مستخدم'}
      description={user ? user.email : 'يصله بريد لتعيين كلمة المرور. يظل «بانتظار التفعيل» حتى يدخل أول مرة.'}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <button type="submit" form="user-form" className="btn btn-primary" disabled={state.isLoading}>
            {state.isLoading ? 'جارٍ الحفظ…' : user ? 'حفظ التعديلات' : 'إرسال الدعوة'}
          </button>
        </>
      }
    >
      <form id="user-form" onSubmit={onSubmit} className="grid grid-cols-2 gap-x-4 gap-y-5" noValidate>
        <Field label="الاسم" error={err('name')} className="col-span-2">
          <input className="control" {...bind('name')} autoFocus />
        </Field>
        <Field label="البريد الإلكتروني" error={err('email')}>
          <input className="control text-start" dir="ltr" type="email" {...bind('email')} />
        </Field>
        <Field label="الموبايل" error={err('phone')} hint="اختياري">
          <input className="control num text-start" dir="ltr" inputMode="tel" {...bind('phone')} />
        </Field>
        <Field label="الدور" error={err('role')} hint={role?.description} className={user ? '' : 'col-span-2'}>
          <select className="control" {...bind('role')}>
            <option value="">اختر دورًا</option>
            {roles?.map((r) => (
              <option key={r.id} value={r.name}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
        {user ? (
          <Field label="الحالة" error={err('status')}>
            <select className="control" {...bind('status')}>
              <option value="active">نشط</option>
              <option value="invited">بانتظار التفعيل</option>
              <option value="suspended">موقوف</option>
            </select>
          </Field>
        ) : null}
      </form>
    </Modal>
  )
}
