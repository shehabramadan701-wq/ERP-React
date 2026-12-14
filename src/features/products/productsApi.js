import { baseApi, listTags } from '../../api/baseApi'

export const productsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getProducts: build.query({
      query: (params) => ({ url: '/products', params }),
      providesTags: listTags('Product'),
    }),
    getProduct: build.query({
      query: (id) => `/products/${id}`,
      transformResponse: (res) => res.data,
      providesTags: (_r, _e, id) => [{ type: 'Product', id }],
    }),
    createProduct: build.mutation({
      query: (body) => ({ url: '/products', method: 'POST', body }),
      invalidatesTags: ['Ops', { type: 'Product', id: 'LIST' }, 'Category', 'Stock'],
    }),
    updateProduct: build.mutation({
      query: ({ id, ...body }) => ({ url: `/products/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, { id }) => ['Ops', { type: 'Product', id }, { type: 'Product', id: 'LIST' }, 'Stock'],
    }),
    deleteProduct: build.mutation({
      query: (id) => ({ url: `/products/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Ops', { type: 'Product', id: 'LIST' }, 'Category', 'Stock'],
    }),
    getCategories: build.query({
      query: () => '/categories',
      transformResponse: (res) => res.data,
      providesTags: ['Category'],
    }),
  }),
})

export const {
  useGetProductsQuery,
  useGetProductQuery,
  useCreateProductMutation,
  useUpdateProductMutation,
  useDeleteProductMutation,
  useGetCategoriesQuery,
} = productsApi
