import { Link } from 'react-router'
import { useSelector } from 'react-redux'
import { NAV } from '../components/layout/nav'
import { can, MODULE_LABEL } from '../domain/permissions'
import { usePermissions } from '../features/auth/useCan'

export default function Forbidden({ module }) {
  const permissions = usePermissions()
  const role = useSelector((s) => s.auth.user?.role_label)
  const open = NAV.flatMap((g) => g.items).filter((i) => can(permissions, i.module))

  return (
    <div className="panel px-6 py-14 sm:px-10">
      <div className="mx-auto max-w-lg text-center">
        <h1 className="text-xl">هذه الصفحة غير متاحة لدور «{role}»</h1>
        <p className="mt-3 text-sm leading-relaxed text-fg-2">
          قسم {MODULE_LABEL[module]} يحتاج صلاحية «عرض». إذا كان عملك يتطلبه، اطلب من مدير النظام إضافتها لدورك.
        </p>
        {open.length ? (
          <>
            <p className="mt-8 text-xs text-fg-3">الأقسام المتاحة لك</p>
            <ul className="mt-3 flex flex-wrap justify-center gap-2">
              {open.map((i) => (
                <li key={i.to}>
                  <Link to={i.to} className="btn btn-secondary btn-sm">
                    {i.label}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </div>
  )
}
