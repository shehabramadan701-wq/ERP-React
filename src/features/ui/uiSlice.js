import { createSlice, nanoid } from '@reduxjs/toolkit'

const THEME_KEY = 'mishkah:theme:v1'
const NAV_KEY = 'mishkah:nav-collapsed:v1'

function read(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* ignore */
  }
}

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    theme: read(THEME_KEY, 'dark') === 'light' ? 'light' : 'dark',
    navCollapsed: read(NAV_KEY, '0') === '1',
    mobileNavOpen: false,
    toasts: [],
  },
  reducers: {
    toggleTheme(state) {
      state.theme = state.theme === 'dark' ? 'light' : 'dark'
      write(THEME_KEY, state.theme)
      document.documentElement.dataset.theme = state.theme
    },
    toggleNav(state) {
      state.navCollapsed = !state.navCollapsed
      write(NAV_KEY, state.navCollapsed ? '1' : '0')
    },
    setMobileNav(state, { payload }) {
      state.mobileNavOpen = payload
    },
    pushToast: {
      reducer(state, { payload }) {
        state.toasts.push(payload)
        if (state.toasts.length > 3) state.toasts.shift()
      },
      prepare: (message, tone = 'good') => ({ payload: { id: nanoid(), message, tone } }),
    },
    dismissToast(state, { payload }) {
      state.toasts = state.toasts.filter((t) => t.id !== payload)
    },
  },
})

export const { toggleTheme, toggleNav, setMobileNav, pushToast, dismissToast } = uiSlice.actions
export default uiSlice.reducer
