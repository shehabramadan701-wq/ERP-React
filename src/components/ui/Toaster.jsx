import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Check, CircleAlert, X } from 'lucide-react'
import { dismissToast } from '../../features/ui/uiSlice'

function Toast({ toast }) {
  const dispatch = useDispatch()
  useEffect(() => {
    const t = setTimeout(() => dispatch(dismissToast(toast.id)), 4200)
    return () => clearTimeout(t)
  }, [dispatch, toast.id])

  const Icon = toast.tone === 'bad' ? CircleAlert : Check
  return (
    <div role="status" className="floating fade-in flex items-center gap-3 py-3 pe-2 ps-4 text-sm">
      <Icon className={`size-4 flex-none ${toast.tone === 'bad' ? 'text-bad' : 'text-good'}`} />
      <span className="flex-1">{toast.message}</span>
      <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label="إخفاء" onClick={() => dispatch(dismissToast(toast.id))}>
        <X />
      </button>
    </div>
  )
}

export function Toaster() {
  const toasts = useSelector((s) => s.ui.toasts)
  return (
    <div aria-live="polite" className="fixed bottom-5 start-5 z-[60] flex w-[min(380px,calc(100vw-2.5rem))] flex-col gap-2">
      {toasts.map((t) => (
        <Toast key={t.id} toast={t} />
      ))}
    </div>
  )
}
