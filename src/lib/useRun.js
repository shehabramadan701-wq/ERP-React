import { useDispatch } from 'react-redux'
import { pushToast } from '../features/ui/uiSlice'

// Runs a mutation from a menu or a button: a toast for success, the server's own words for a refusal.
// const run = useRun(); run(advance(wo.id), 'اتنقل لمرحلة الطباعة')
export function useRun() {
  const dispatch = useDispatch()
  return async (pending, success) => {
    const res = await pending
    if (res.error) {
      dispatch(pushToast(res.error.message ?? 'تعذّر تنفيذ الطلب.', 'bad'))
      return null
    }
    if (success) dispatch(pushToast(typeof success === 'function' ? success(res.data) : success))
    return res.data ?? true
  }
}
