import { useEffect } from 'react'
import { useDispatch } from 'react-redux'
import { Modal } from '../../components/ui/Modal'
import { Field } from '../../components/ui/Field'
import { useForm } from '../../lib/hooks'
import { todayIso } from '../../lib/format'
import { pushToast } from '../ui/uiSlice'
import { useCreateEmployeeMutation, useUpdateEmployeeMutation } from './hrApi'

const empty = { name: '', email: '', phone: '', department_id: '', job_title: '', hire_date: todayIso(), salary: '', status: 'active' }

export function EmployeeForm({ open, onClose, employee, departments }) {
  const dispatch = useDispatch()
  const { values, bind, setValues, submitted, errorFor } = useForm(empty)
  const [create, createState] = useCreateEmployeeMutation()
  const [update, updateState] = useUpdateEmployeeMutation()
  const state = employee ? updateState : createState

  useEffect(() => {
    if (!open) return
    createState.reset()
    updateState.reset()
    setValues(employee ? { ...empty, ...employee, department_id: String(employee.department_id) } : { ...empty, hire_date: todayIso() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, employee])

  const onSubmit = async (e) => {
    e.preventDefault()
    submitted()
    const res = employee ? await update({ id: employee.id, ...values }) : await create(values)
    if (res.error) return
    dispatch(pushToast(employee ? `حُفظت بيانات ${values.name}` : `أُضيف ${values.name} برقم ${res.data.data.code}`))
    onClose()
  }
  const err = (k) => errorFor(state.error, k)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={employee ? 'تعديل بيانات موظف' : 'إضافة موظف'}
      description={employee ? employee.code : 'يُنشأ الرقم الوظيفي تلقائيًا بعد الحفظ.'}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <button type="submit" form="employee-form" className="btn btn-primary" disabled={state.isLoading}>
            {state.isLoading ? 'جارٍ الحفظ…' : employee ? 'حفظ التعديلات' : 'إضافة الموظف'}
          </button>
        </>
      }
    >
      <form id="employee-form" onSubmit={onSubmit} className="grid grid-cols-2 gap-x-4 gap-y-5" noValidate>
        <Field label="الاسم بالكامل" error={err('name')} className="col-span-2">
          <input className="control" {...bind('name')} autoFocus />
        </Field>
        <Field label="البريد الإلكتروني" error={err('email')}>
          <input className="control text-start" dir="ltr" type="email" {...bind('email')} />
        </Field>
        <Field label="الموبايل" error={err('phone')}>
          <input className="control num text-start" dir="ltr" inputMode="tel" {...bind('phone')} />
        </Field>
        <Field label="القسم" error={err('department_id')}>
          <select className="control" {...bind('department_id')}>
            <option value="">اختر قسمًا</option>
            {departments?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="المسمى الوظيفي" error={err('job_title')}>
          <input className="control" {...bind('job_title')} />
        </Field>
        <Field label="تاريخ التعيين" error={err('hire_date')}>
          <input className="control num" type="date" {...bind('hire_date')} />
        </Field>
        <Field label="الراتب الشهري (ج.م)" error={err('salary')}>
          <input className="control num" type="number" min="0" step="250" {...bind('salary')} />
        </Field>
        {employee ? (
          <Field label="الحالة" error={err('status')}>
            <select className="control" {...bind('status')}>
              <option value="active">على رأس العمل</option>
              <option value="on_leave">في إجازة</option>
              <option value="terminated">انتهت خدمته</option>
            </select>
          </Field>
        ) : null}
      </form>
    </Modal>
  )
}
