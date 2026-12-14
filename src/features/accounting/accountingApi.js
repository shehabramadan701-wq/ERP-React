import { baseApi, listTags } from '../../api/baseApi'

export const accountingApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getInvoices: build.query({
      query: (params) => ({ url: '/invoices', params }),
      providesTags: listTags('Invoice'),
    }),
    getInvoiceSummary: build.query({
      query: () => '/invoices/summary',
      transformResponse: (res) => res.data,
      providesTags: [{ type: 'Invoice', id: 'SUMMARY' }],
    }),
    createInvoice: build.mutation({
      query: (body) => ({ url: '/invoices', method: 'POST', body }),
      invalidatesTags: ['Ops', { type: 'Invoice', id: 'LIST' }, { type: 'Invoice', id: 'SUMMARY' }, 'Dashboard', 'Account', 'Stock', 'Product', 'Warehouse', { type: 'Movement', id: 'LIST' }],
    }),
    recordPayment: build.mutation({
      query: ({ id, amount, account }) => ({ url: `/invoices/${id}/payments`, method: 'POST', body: { amount, account } }),
      invalidatesTags: (_r, _e, { id }) => ['Ops', { type: 'Invoice', id }, { type: 'Invoice', id: 'LIST' }, { type: 'Invoice', id: 'SUMMARY' }, 'Dashboard', 'Account'],
    }),
    getCustomers: build.query({
      query: () => '/customers',
      transformResponse: (res) => res.data,
      providesTags: ['Customer'],
    }),
    getJournal: build.query({
      query: (params) => ({ url: '/journal-entries', params }),
      providesTags: listTags('Journal'),
    }),
    createJournal: build.mutation({
      query: (body) => ({ url: '/journal-entries', method: 'POST', body }),
      invalidatesTags: ['Ops', { type: 'Journal', id: 'LIST' }, 'Account'],
    }),
    getAccounts: build.query({
      query: () => '/accounts',
      transformResponse: (res) => res.data,
      providesTags: ['Account'],
    }),
  }),
})

export const {
  useGetInvoicesQuery,
  useGetInvoiceSummaryQuery,
  useCreateInvoiceMutation,
  useRecordPaymentMutation,
  useGetCustomersQuery,
  useGetJournalQuery,
  useCreateJournalMutation,
  useGetAccountsQuery,
} = accountingApi
