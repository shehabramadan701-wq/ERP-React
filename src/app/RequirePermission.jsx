import { useCan } from '../features/auth/useCan'
import Forbidden from './Forbidden'

// Route guard: a section opened by URL without "view" shows why instead of the page.
export function RequirePermission({ module, children }) {
  return useCan(module) ? children : <Forbidden module={module} />
}
