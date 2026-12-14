import { baseApi } from '../../api/baseApi'

export const dashboardApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getDashboard: build.query({
      query: (period) => ({ url: '/dashboard/summary', params: { period } }),
      transformResponse: (res) => res.data,
      providesTags: ['Dashboard'],
    }),
  }),
})

export const { useGetDashboardQuery } = dashboardApi
