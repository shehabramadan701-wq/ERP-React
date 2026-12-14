// Everything the app needs to know about the backend lives here.
// Switch to the real Laravel API by setting VITE_USE_MOCK=false in .env.

export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'

export const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')

// Sanctum's /sanctum/csrf-cookie lives at the app root, not under /api.
export const APP_URL = API_URL.replace(/\/api$/, '')

// 'token'  → Sanctum personal access tokens (Authorization: Bearer …)
// 'cookie' → Sanctum SPA authentication (session cookie + X-XSRF-TOKEN)
export const AUTH_MODE = import.meta.env.VITE_AUTH_MODE === 'cookie' ? 'cookie' : 'token'
