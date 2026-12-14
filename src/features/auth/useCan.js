import { useSelector } from 'react-redux'
import { can } from '../../domain/permissions'

// useCan('accounting', 'approve') — reads the signed-in user's role permissions.
export const useCan = (module, action = 'view') => useSelector((s) => can(s.auth.user?.permissions, module, action))
export const usePermissions = () => useSelector((s) => s.auth.user?.permissions)
