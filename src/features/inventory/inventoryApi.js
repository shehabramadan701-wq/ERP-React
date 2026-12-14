import { baseApi, listTags } from '../../api/baseApi'

export const inventoryApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getWarehouses: build.query({
      query: () => '/warehouses',
      transformResponse: (res) => res.data,
      providesTags: ['Warehouse'],
    }),
    getStock: build.query({
      query: (params) => ({ url: '/stock', params }),
      providesTags: ['Stock'],
    }),
    getMovements: build.query({
      query: (params) => ({ url: '/stock-movements', params }),
      providesTags: listTags('Movement'),
    }),
    createMovement: build.mutation({
      query: (body) => ({ url: '/stock-movements', method: 'POST', body }),
      invalidatesTags: ['Ops', { type: 'Movement', id: 'LIST' }, 'Stock', 'Warehouse', 'Product', 'Dashboard', 'Account'],
    }),
  }),
})

export const { useGetWarehousesQuery, useGetStockQuery, useGetMovementsQuery, useCreateMovementMutation } = inventoryApi
