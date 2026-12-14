import { baseApi, listTags } from '../../api/baseApi'

export const usersApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getUsers: build.query({
      query: (params) => ({ url: '/users', params }),
      providesTags: listTags('User'),
    }),
    createUser: build.mutation({
      query: (body) => ({ url: '/users', method: 'POST', body }),
      invalidatesTags: [{ type: 'User', id: 'LIST' }, 'Role'],
    }),
    updateUser: build.mutation({
      query: ({ id, ...body }) => ({ url: `/users/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, { id }) => [{ type: 'User', id }, { type: 'User', id: 'LIST' }, 'Role'],
    }),
    deleteUser: build.mutation({
      query: (id) => ({ url: `/users/${id}`, method: 'DELETE' }),
      invalidatesTags: [{ type: 'User', id: 'LIST' }, 'Role'],
    }),
    getRoles: build.query({
      query: () => '/roles',
      transformResponse: (res) => res.data,
      providesTags: ['Role'],
    }),
    updateRole: build.mutation({
      query: ({ id, permissions }) => ({ url: `/roles/${id}`, method: 'PUT', body: { permissions } }),
      invalidatesTags: ['Role', 'Me'],
    }),
  }),
})

export const {
  useGetUsersQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useDeleteUserMutation,
  useGetRolesQuery,
  useUpdateRoleMutation,
} = usersApi
