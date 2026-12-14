import { createSlice } from '@reduxjs/toolkit'
import { tokenStorage } from '../../api/tokenStorage'
import { AUTH_MODE } from '../../api/config'
import { sessionExpired } from '../../api/events'
import { authApi } from './authApi'
import { can } from '../../domain/permissions'

// In cookie mode there is no token; "maybe signed in" until GET /user answers.
const initialState = {
  token: tokenStorage.get(),
  user: null,
  sessionKnown: AUTH_MODE === 'cookie',
}

const signedOut = (state) => {
  state.token = null
  state.user = null
  state.sessionKnown = false
  tokenStorage.clear()
}

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    signOut: signedOut,
  },
  extraReducers: (builder) => {
    builder
      .addCase(sessionExpired, signedOut)
      .addMatcher(authApi.endpoints.login.matchFulfilled, (state, { payload }) => {
        const { token, user } = payload.data
        if (token) {
          state.token = token
          tokenStorage.set(token)
        }
        state.user = user
        state.sessionKnown = true
      })
      .addMatcher(authApi.endpoints.me.matchFulfilled, (state, { payload }) => {
        state.user = payload
      })
  },
})

export const { signOut } = authSlice.actions
export default authSlice.reducer

export const selectIsAuthenticated = (s) => Boolean(s.auth.token) || s.auth.sessionKnown
export const selectUser = (s) => s.auth.user
export const selectCan = (module, action = 'view') => (s) => can(s.auth.user?.permissions, module, action)
