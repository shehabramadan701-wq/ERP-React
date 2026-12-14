import { baseApi, listTags } from '../../api/baseApi'

export const hrApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getEmployees: build.query({
      query: (params) => ({ url: '/employees', params }),
      providesTags: listTags('Employee'),
    }),
    createEmployee: build.mutation({
      query: (body) => ({ url: '/employees', method: 'POST', body }),
      invalidatesTags: ['Ops', { type: 'Employee', id: 'LIST' }, 'Department'],
    }),
    updateEmployee: build.mutation({
      query: ({ id, ...body }) => ({ url: `/employees/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, { id }) => ['Ops', { type: 'Employee', id }, { type: 'Employee', id: 'LIST' }, 'Department'],
    }),
    deleteEmployee: build.mutation({
      query: (id) => ({ url: `/employees/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Ops', { type: 'Employee', id: 'LIST' }, 'Department', 'Attendance'],
    }),
    getDepartments: build.query({
      query: () => '/departments',
      transformResponse: (res) => res.data,
      providesTags: ['Department'],
    }),
    getLeaveRequests: build.query({
      query: (params) => ({ url: '/leave-requests', params }),
      providesTags: listTags('Leave'),
    }),
    decideLeave: build.mutation({
      query: ({ id, status }) => ({ url: `/leave-requests/${id}`, method: 'PATCH', body: { status } }),
      invalidatesTags: (_r, _e, { id }) => ['Ops', { type: 'Leave', id }, { type: 'Leave', id: 'LIST' }, 'Dashboard'],
    }),
    getAttendanceToday: build.query({
      query: () => '/attendance/today',
      transformResponse: (res) => res.data,
      providesTags: ['Attendance'],
    }),
  }),
})

export const {
  useGetEmployeesQuery,
  useCreateEmployeeMutation,
  useUpdateEmployeeMutation,
  useDeleteEmployeeMutation,
  useGetDepartmentsQuery,
  useGetLeaveRequestsQuery,
  useDecideLeaveMutation,
  useGetAttendanceTodayQuery,
} = hrApi
