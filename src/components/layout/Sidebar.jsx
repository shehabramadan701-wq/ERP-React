import { NavLink } from 'react-router'
import { useDispatch, useSelector } from 'react-redux'
import { PanelRightClose, PanelRightOpen } from 'lucide-react'
import { NAV, loaders } from './nav'
import { toggleNav, setMobileNav } from '../../features/ui/uiSlice'
import { can } from '../../domain/permissions'

function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="size-8 flex-none" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--ink)" />
      <path d="M10 23V13.5a6 6 0 0 1 12 0V23" fill="none" stroke="var(--ink-text)" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="16" cy="17" r="2.4" fill="var(--ink-text)" />
    </svg>
  )
}

export function Sidebar() {
  const dispatch = useDispatch()
  const collapsed = useSelector((s) => s.ui.navCollapsed)
  const mobileOpen = useSelector((s) => s.ui.mobileNavOpen)
  const permissions = useSelector((s) => s.auth.user?.permissions)

  const allowed = (module) => can(permissions, module)

  return (
    <>
      {mobileOpen ? (
        <div className="scrim-in fixed inset-0 z-40 bg-[var(--scrim)] lg:hidden" onClick={() => dispatch(setMobileNav(false))} aria-hidden="true" />
      ) : null}
      <aside
        className={`fixed inset-y-0 start-0 z-50 flex flex-col border-e border-line bg-bg transition-[width,transform] duration-200 lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 ${
          collapsed ? 'lg:w-[68px]' : 'lg:w-[244px]'
        } w-[264px] ${mobileOpen ? 'translate-x-0' : 'translate-x-full'}`}
        aria-label="التنقل الرئيسي"
      >
        <div className={`flex h-16 items-center gap-3 ${collapsed ? 'lg:justify-center lg:px-0' : ''} px-5`}>
          <Mark />
          <div className={`min-w-0 leading-tight ${collapsed ? 'lg:hidden' : ''}`}>
            <div className="font-display text-base font-medium">مشكاة</div>
            <div className="truncate text-2xs text-fg-3">للتوريدات الكهربائية</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4 pt-2">
          {NAV.map(({ group, items }) => {
            const visible = items.filter((i) => allowed(i.module))
            if (!visible.length) return null
            return (
              <div key={group ?? 'root'} className="mt-4 first:mt-0">
                {group ? <div className={`mb-1.5 px-3 text-2xs text-fg-3 ${collapsed ? 'lg:sr-only' : ''}`}>{group}</div> : null}
                <ul className="flex flex-col gap-0.5">
                  {visible.map(({ to, label, icon: Icon, end, module }) => (
                    <li key={to}>
                      <NavLink
                        to={to}
                        end={end}
                        title={collapsed ? label : undefined}
                        onMouseEnter={() => loaders[module]?.()}
                        onFocus={() => loaders[module]?.()}
                        onClick={() => dispatch(setMobileNav(false))}
                        className={({ isActive }) =>
                          `flex h-9 items-center gap-3 rounded-md px-3 text-sm transition-colors ${
                            collapsed ? 'lg:justify-center lg:px-0' : ''
                          } ${isActive ? 'bg-surface-2 text-fg' : 'text-fg-2 hover:bg-surface hover:text-fg'}`
                        }
                      >
                        <Icon className="size-[18px] flex-none" strokeWidth={1.75} />
                        <span className={`truncate ${collapsed ? 'lg:sr-only' : ''}`}>{label}</span>
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </nav>

        <div className="hidden border-t border-line p-3 lg:block">
          <button
            type="button"
            onClick={() => dispatch(toggleNav())}
            className={`btn btn-ghost w-full ${collapsed ? 'btn-icon' : 'justify-start'}`}
            aria-label={collapsed ? 'توسيع القائمة' : 'طي القائمة'}
          >
            {collapsed ? <PanelRightOpen /> : <PanelRightClose />}
            <span className={collapsed ? 'sr-only' : ''}>طي القائمة</span>
          </button>
        </div>
      </aside>
    </>
  )
}
