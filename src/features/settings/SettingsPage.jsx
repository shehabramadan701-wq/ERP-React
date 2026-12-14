import { useEffect } from 'react'
import { RefreshCw } from 'lucide-react'
import { useGetSettingsQuery, useUpdateSettingsMutation, useSyncIntegrationMutation } from '../../api/operationsApi'
import { useForm } from '../../lib/hooks'
import { useRun } from '../../lib/useRun'
import { relative } from '../../lib/format'
import { PageHeader } from '../../components/ui/PageHeader'
import { Field } from '../../components/ui/Field'
import { QueryError } from '../../components/ui/QueryError'
import { useCan } from '../auth/useCan'

const INTEGRATION = {
  connected: { label: 'متوصل', tone: 'good' },
  pending: { label: 'في انتظار التفعيل', tone: 'warn' },
  disconnected: { label: 'مش متوصل', tone: 'neutral' },
}

const NUMBERING = {
  invoice: 'فاتورة بيع',
  quote: 'عرض سعر',
  order: 'أمر بيع',
  purchase_order: 'أمر شراء',
  work_order: 'أمر شغل',
  web_order: 'طلب موقع',
}

function Section({ title, description, children }) {
  return (
    <section className="grid gap-4 border-b border-line py-8 first:pt-0 last:border-b-0 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-10">
      <div>
        <h2 className="text-base">{title}</h2>
        {description ? <p className="mt-1 text-xs leading-relaxed text-fg-3">{description}</p> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

export default function SettingsPage() {
  const { data, error, refetch } = useGetSettingsQuery()
  const [update, state] = useUpdateSettingsMutation()
  const [sync, syncState] = useSyncIntegrationMutation()
  const canEdit = useCan('settings', 'update')
  const run = useRun()
  const { values, bind, setValues, submitted, errorFor } = useForm({})

  useEffect(() => {
    if (data) setValues({ ...data.company, prices_include_vat: data.tax.prices_include_vat })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  if (error && !data) return <QueryError error={error} onRetry={refetch} />
  if (!data) return <div className="skeleton h-[32rem]" />
  const err = (k) => errorFor(state.error, k)

  const save = async (e) => {
    e.preventDefault()
    submitted()
    const { prices_include_vat, ...company } = values
    await run(update({ company, tax: { ...data.tax, prices_include_vat } }), 'اتحفظت الإعدادات')
  }

  return (
    <>
      <PageHeader title="الإعدادات" description="بيانات الشركة اللي بتطلع على الفواتير وعروض الأسعار، والضريبة، والربط مع الموقع وبوابة الدفع." />
      <div className="panel px-6 py-8">
        <form onSubmit={save} noValidate>
          <Section title="بيانات الشركة" description="بتظهر في رأس الفاتورة وعرض السعر، ولازم تطابق السجل التجاري والبطاقة الضريبية.">
            <fieldset disabled={!canEdit} className="grid gap-4 sm:grid-cols-2">
              <Field label="الاسم التجاري" error={err('name')} className="sm:col-span-2">
                <input className="control" {...bind('name')} />
              </Field>
              <Field label="الاسم القانوني" className="sm:col-span-2">
                <input className="control" {...bind('legal_name')} />
              </Field>
              <Field label="رقم التسجيل الضريبي" error={err('tax_id')}>
                <input className="control num ltr" {...bind('tax_id')} />
              </Field>
              <Field label="السجل التجاري">
                <input className="control num" {...bind('commercial_register')} />
              </Field>
              <Field label="التليفون" error={err('phone')}>
                <input className="control num ltr" {...bind('phone')} />
              </Field>
              <Field label="البريد الإلكتروني">
                <input className="control ltr" {...bind('email')} />
              </Field>
              <Field label="العنوان" className="sm:col-span-2">
                <input className="control" {...bind('address')} />
              </Field>
            </fieldset>
          </Section>

          <Section title="الضريبة والعملة" description="تغيير نسبة الضريبة بيتعمل من الخادم مع بداية فترة ضريبية، عشان الفواتير القديمة متتغيرش.">
            <dl className="grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-fg-3">ضريبة القيمة المضافة</dt>
                <dd className="num mt-1">{data.tax.vat_rate}%</dd>
              </div>
              <div>
                <dt className="text-xs text-fg-3">العملة</dt>
                <dd className="mt-1">
                  جنيه مصري <span className="num text-fg-3">({data.tax.currency})</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-fg-3">بداية السنة المالية</dt>
                <dd className="mt-1">1 يناير</dd>
              </div>
            </dl>
            <label className="mt-5 flex items-center gap-3 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--data)]" disabled={!canEdit} checked={Boolean(values.prices_include_vat)} onChange={(e) => setValues({ ...values, prices_include_vat: e.target.checked })} />
              أسعار البيع في قائمة الأسعار شاملة الضريبة
            </label>
          </Section>

          <Section title="ترقيم المستندات" description="كل نوع مستند له عدّاد سنوي بيبدأ من 1 أول يناير.">
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {Object.entries(data.numbering).map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-4 border-b border-line-soft pb-2">
                  <dt className="text-fg-2">{NUMBERING[k] ?? k}</dt>
                  <dd className="num ltr text-xs text-fg-3">{v}</dd>
                </div>
              ))}
            </dl>
          </Section>

          {canEdit ? (
            <div className="flex justify-end pt-2">
              <button type="submit" className="btn btn-primary" disabled={state.isLoading}>
                حفظ التغييرات
              </button>
            </div>
          ) : null}
        </form>
      </div>

      <div className="panel mt-6 px-6 py-8">
        <Section title="الربط مع الأنظمة التانية" description="المفاتيح السرية بتتحط في ملف .env على الخادم، مش هنا.">
          <ul className="divide-y divide-line-soft">
            {data.integrations.map((it) => (
              <li key={it.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-3 text-sm">
                    {it.name}
                    <span className="status" data-tone={INTEGRATION[it.status].tone}>
                      {INTEGRATION[it.status].label}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-fg-3">
                    {it.detail}
                    {it.last_sync ? `، آخر مزامنة ${relative(it.last_sync)}` : ''}
                  </div>
                </div>
                {it.status === 'connected' && canEdit ? (
                  <button type="button" className="btn btn-ghost btn-sm" disabled={syncState.isLoading} onClick={() => run(sync({ id: it.id }), `اتزامن ${it.name}`)}>
                    <RefreshCw />
                    مزامنة الآن
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </>
  )
}
