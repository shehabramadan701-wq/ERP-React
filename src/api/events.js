import { createAction } from '@reduxjs/toolkit'

// Dispatched by the base query whenever the API answers 401.
// Lives in its own module so the API layer and the auth slice don't import each other.
export const sessionExpired = createAction('auth/sessionExpired')
