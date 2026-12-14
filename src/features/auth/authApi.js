import { baseApi } from '../../api/baseApi'
import { USE_MOCK, AUTH_MODE, APP_URL } from '../../api/config'

export const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    login: build.mutation({
      // Sanctum SPA mode needs the CSRF cookie before the first POST.
      async queryFn(credentials, _api, _extra, baseQuery) {
        if (!USE_MOCK && AUTH_MODE === 'cookie') {
          await fetch(`${APP_URL}/sanctum/csrf-cookie`, { credentials: 'include' })
        }
        return baseQuery({ url: '/login', method: 'POST', body: credentials })
      },
    }),
    logout: build.mutation({
      query: () => ({ url: '/logout', method: 'POST' }),
    }),
    me: build.query({
      query: () => '/user',
      transformResponse: (res) => res.data,
      providesTags: ['Me'],
    }),
  }),
})

export const { useLoginMutation, useLogoutMutation, useMeQuery } = authApi
