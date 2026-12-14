import { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router'
import { Bell, LogOut, Menu as MenuIcon, Moon, Search, Sun } from 'lucide-react'
import { toggleTheme, setMobileNav } from '../../features/ui/uiSlice'
import { signOut } from '../../features/auth/authSlice'
import { useLogoutMutation } from '../../features/auth/authApi'
import { baseApi } from '../../api/baseApi'
import { Avatar } from '../ui/Avatar'
import { useGetNotificationsQuery } from '../../api/operationsApi'
import { relative } from '../../lib/format'

function UserMenu({ user }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const [logout] = useLogoutMutation()

  useEffect(() => {
    if (!open) return
    const close = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false)
    }
    const key = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  const onLogout = async () => {
    await logout().catch(() => {})
    dispatch(signOut())
    dispatch(baseApi.util.resetApiState())
    navigate('/login', { replace: true })
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2.5 rounded-md py-1 pe-1 ps-2 hover:bg-surface-2"
      >
        <Avatar name={user?.name ?? ''} size={30} />
        <span className="hidden text-start leading-tight md:block">
          <span className="block text-sm">{user?.name}</span>
          <span className="block text-2xs text-fg-3">{user?.role_label}</span>
        </span>
      </button>
      {open ? (
        <div role="menu" className="floating fade-in absolute end-0 top-full z-40 mt-1.5 w-60 p-1">
          <div className="border-b border-line px-3 pb-2.5 pt-2">
            <div className="text-sm">{user?.name}</div>
            <div className="truncate text-2xs text-fg-3">{user?.email}</div>
          </div>
          <button type="button" role="menuitem" onClick={onLogout} className="mt-1 flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm hover:bg-surface-2">
            <LogOut className="size-4 opacity-80" />
            تسجيل الخروج
          </button>
        </div>
      ) : null}
    </div>
  )
}

// What needs the signed-in user's attention, from the sections their role can open.
function Notifications() {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const navigate = useNavigate()
  const { data = [] } = useGetNotificationsQuery(undefined, { pollingInterval: 60_000 })
  const urgent = data.some((n) => n.tone === 'danger')

  useEffect(() => {
    if (!open) return
    const close = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false)
    }
    const key = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className="btn btn-ghost btn-icon relative"
        aria-label={data.length ? `التنبيهات، ${data.length}` : 'التنبيهات'}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Bell />
        {data.length ? <span className={`absolute end-2 top-2 size-1.5 rounded-full ${urgent ? 'bg-bad' : 'bg-warn'}`} aria-hidden="true" /> : null}
      </button>
      {open ? (
        <div className="floating fade-in fixed inset-x-3 top-16 z-40 mt-1.5 sm:absolute sm:inset-x-auto sm:end-0 sm:top-full sm:w-96">
          <div className="border-b border-line px-4 py-3 text-sm font-medium">محتاج انتباهك</div>
          {data.length ? (
            <ul className="max-h-[70vh] overflow-auto p-1">
              {data.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    className="flex w-full gap-3 rounded-md px-3 py-2.5 text-start hover:bg-surface-2"
                    onClick={() => {
                      setOpen(false)
                      navigate(n.to)
                    }}
                  >
                    <span className={`mt-1.5 size-2 flex-none rounded-full ${n.tone === 'danger' ? 'bg-bad' : n.tone === 'warning' ? 'bg-warn' : 'bg-data'}`} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-sm">{n.title}</span>
                      <span className="block truncate text-xs text-fg-3">{n.body}</span>
                      <span className="mt-0.5 block text-2xs text-fg-3">{relative(n.at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-8 text-center text-xs text-fg-3">مفيش حاجة مستنياك. كله تمام.</p>
          )}
        </div>
      ) : null}
    </div>
  )
}

// Jumps to the module that owns the reference the user typed.
const ROUTES = [
  [/^INV-/i, '/sales'],
  [/^QT-/i, '/sales?tab=quotes'],
  [/^SO-/i, '/sales?tab=orders'],
  [/^CN-/i, '/sales?tab=returns'],
  [/^WEB-/i, '/store'],
  [/^WO-/i, '/production'],
  [/^PO-/i, '/purchasing'],
  [/^BILL-/i, '/purchasing?tab=bills'],
  [/^CUS-/i, '/customers'],
  [/^JV-/i, '/accounting?tab=journal'],
  [/^STK-/i, '/inventory?tab=movements'],
  [/^EMP-/i, '/hr'],
  [/@/, '/users'],
]

function GlobalSearch() {
  const navigate = useNavigate()
  const onSubmit = (e) => {
    e.preventDefault()
    const q = new FormData(e.currentTarget).get('q').toString().trim()
    if (!q) return
    const base = ROUTES.find(([re]) => re.test(q))?.[1] ?? '/products'
    navigate(`${base}${base.includes('?') ? '&' : '?'}search=${encodeURIComponent(q)}`)
    e.currentTarget.reset()
  }
  return (
    <form role="search" onSubmit={onSubmit} className="relative hidden w-full max-w-sm sm:block">
      <label htmlFor="global-search" className="sr-only">
        بحث سريع
      </label>
      <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
      <input id="global-search" name="q" type="search" placeholder="رقم مستند، كود صنف أو عميل" className="control ps-9" autoComplete="off" />
    </form>
  )
}

export function Topbar() {
  const dispatch = useDispatch()
  const theme = useSelector((s) => s.ui.theme)
  const user = useSelector((s) => s.auth.user)

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur-md md:px-8">
      <button type="button" className="btn btn-ghost btn-icon lg:hidden" aria-label="فتح القائمة" onClick={() => dispatch(setMobileNav(true))}>
        <MenuIcon />
      </button>

      <GlobalSearch />

      <div className="ms-auto flex items-center gap-1">
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={() => dispatch(toggleTheme())}
          aria-label={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
          title={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
        >
          {theme === 'dark' ? <Sun /> : <Moon />}
        </button>
        <Notifications />
        <span className="mx-2 h-6 w-px bg-line" aria-hidden="true" />
        <UserMenu user={user} />
      </div>
    </header>
  )
}
