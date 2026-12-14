import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { useDispatch, useSelector } from 'react-redux'
import { useLoginMutation } from './authApi'
import { baseApi } from '../../api/baseApi'
import { DEMO_ACCOUNTS } from './demoAccounts'
import { BrandMark } from '../../components/ui/BrandMark'
import { selectIsAuthenticated } from './authSlice'
import { Field } from '../../components/ui/Field'
import { fieldError } from '../../api/errors'
import { USE_MOCK } from '../../api/config'

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const dispatch = useDispatch()
  const authed = useSelector(selectIsAuthenticated)
  const [login, { isLoading, error, originalArgs }] = useLoginMutation()
  const [form, setForm] = useState({ email: USE_MOCK ? 'admin@mercado.test' : '', password: USE_MOCK ? 'password' : '' })

  if (authed) return <Navigate to="/" replace />

  // Nothing cached for the previous user may show for the next one.
  const signIn = async (credentials) => {
    dispatch(baseApi.util.resetApiState())
    const res = await login(credentials)
    if (!res.error) navigate(location.state?.from ?? '/', { replace: true })
  }

  const onSubmit = (e) => {
    e.preventDefault()
    signIn(form)
  }

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-20">
        <div className="mx-auto w-full max-w-[380px]">
          <BrandMark className="size-10" />
          <h1 className="mt-8 text-2xl">تسجيل الدخول</h1>
          <p className="mt-2 text-sm text-fg-2">ادخل بحساب العمل الذي أرسله لك مدير النظام.</p>

          <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-5" noValidate>
            <Field label="البريد الإلكتروني" error={fieldError(error, 'email')}>
              <input type="email" dir="ltr" autoComplete="username" className="control text-start" value={form.email} onChange={set('email')} />
            </Field>
            <Field label="كلمة المرور" error={fieldError(error, 'password')}>
              <input type="password" dir="ltr" autoComplete="current-password" className="control text-start" value={form.password} onChange={set('password')} />
            </Field>
            {error && !Object.keys(error.errors ?? {}).length ? <p className="field-error">{error.message}</p> : null}
            <button type="submit" className="btn btn-primary mt-1 h-10" disabled={isLoading}>
              {isLoading ? 'جارٍ الدخول…' : 'دخول'}
            </button>
          </form>

          {USE_MOCK ? (
            <section className="mt-10 border-t border-line pt-6" aria-labelledby="demo-roles">
              <h2 id="demo-roles" className="font-sans text-sm font-medium">
                جرّب بدور مختلف
              </h2>
              <p className="mt-1 text-xs text-fg-3">نسخة تجريبية ببيانات وهمية. كل حساب يرى ما يسمح به دوره فقط.</p>
              <ul className="mt-3 flex flex-col">
                {DEMO_ACCOUNTS.map((a) => {
                  const busy = isLoading && originalArgs?.email === a.email
                  return (
                    <li key={a.email}>
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => signIn({ email: a.email, password: 'password' })}
                        className="-mx-3 flex w-[calc(100%+1.5rem)] flex-col rounded-md px-3 py-2.5 text-start hover:bg-surface disabled:opacity-60"
                      >
                        <span className="flex items-baseline justify-between gap-3 text-sm">
                          <span>{a.role}</span>
                          <span className="text-xs text-fg-3">{busy ? 'جارٍ الدخول…' : a.name}</span>
                        </span>
                        <span className="mt-0.5 text-xs text-fg-2">{a.sees}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}
        </div>
      </section>

      <aside className="relative hidden overflow-hidden border-s border-line bg-surface lg:block" aria-hidden="true">
        <div className="absolute inset-0 flex flex-col justify-end p-14">
          <p className="max-w-[24ch] font-display text-[2.25rem] leading-[1.35] text-fg">
            من أول مكالمة مع العميل حتى تسليم الطلبية، كل قسم يرى ما يخصه في نظام واحد.
          </p>
          <ol className="mt-12 grid max-w-xl grid-cols-6 gap-4 border-t border-line pt-6">
            {['نسمعك', 'نخطّط', 'نصمّم', 'نجرّب', 'نطبع', 'نسلّم'].map((step, i) => (
              <li key={step}>
                <span className="block text-xs text-fg-3">{i + 1}</span>
                <span className="mt-1 block text-sm text-fg">{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </aside>
    </main>
  )
}
