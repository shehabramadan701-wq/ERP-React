// Endpoints for sales documents, the store, production, projects, purchasing,
// treasury, payroll, reports and settings. Laravel routes: docs/API_CONTRACT.md.
import { baseApi, BOOKS } from './baseApi'

const data = (res) => res.data
const read = (url, { unwrap = false } = {}) => ({
  query: (params) => ({ url: typeof url === 'function' ? url(params) : url, params: typeof url === 'function' ? undefined : params }),
  ...(unwrap ? { transformResponse: data } : {}),
  providesTags: ['Ops'],
})
// A mutation takes either an id or { id, ...body }.
const write = (method, url) => ({
  query: (arg = {}) => {
    const { id, ...body } = typeof arg === 'object' ? arg : { id: arg }
    return { url: typeof url === 'function' ? url(id) : url, method, body }
  },
  invalidatesTags: BOOKS,
})

export const operationsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    // Sales
    getQuotes: build.query(read('/quotes')),
    getQuote: build.query(read((id) => `/quotes/${id}`, { unwrap: true })),
    createQuote: build.mutation(write('POST', '/quotes')),
    sendQuote: build.mutation(write('POST', (id) => `/quotes/${id}/send`)),
    acceptQuote: build.mutation(write('POST', (id) => `/quotes/${id}/accept`)),
    rejectQuote: build.mutation(write('POST', (id) => `/quotes/${id}/reject`)),
    getOrders: build.query(read('/orders')),
    getOrder: build.query(read((id) => `/orders/${id}`, { unwrap: true })),
    confirmOrder: build.mutation(write('POST', (id) => `/orders/${id}/confirm`)),
    invoiceOrder: build.mutation(write('POST', (id) => `/orders/${id}/invoice`)),
    cancelOrder: build.mutation(write('POST', (id) => `/orders/${id}/cancel`)),
    getReturns: build.query(read('/returns')),
    getReturnable: build.query(read((id) => `/invoices/${id}/returnable`, { unwrap: true })),
    createReturn: build.mutation(write('POST', '/returns')),
    getCustomerList: build.query(read('/customers', { unwrap: true })),
    getCustomer: build.query(read((id) => `/customers/${id}`, { unwrap: true })),
    createCustomer: build.mutation(write('POST', '/customers')),
    updateCustomer: build.mutation(write('PUT', (id) => `/customers/${id}`)),

    // Store
    getWebOrders: build.query(read('/web-orders')),
    getWebOrder: build.query(read((id) => `/web-orders/${id}`, { unwrap: true })),
    webOrderAction: build.mutation({
      query: ({ id, action, ...body }) => ({ url: `/web-orders/${id}/${action}`, method: 'POST', body }),
      invalidatesTags: BOOKS,
    }),
    getVendors: build.query(read('/vendors', { unwrap: true })),
    vendorAction: build.mutation({
      query: ({ id, action, ...body }) => ({ url: `/vendors/${id}/${action}`, method: 'POST', body }),
      invalidatesTags: BOOKS,
    }),
    getCoupons: build.query(read('/coupons', { unwrap: true })),
    createCoupon: build.mutation(write('POST', '/coupons')),
    updateCoupon: build.mutation(write('PATCH', (id) => `/coupons/${id}`)),
    getStoreProducts: build.query(read('/store/products', { unwrap: true })),
    setOnWebsite: build.mutation(write('PATCH', (id) => `/products/${id}/website`)),

    // Production and projects
    getWorkOrders: build.query(read('/work-orders')),
    getWorkOrder: build.query(read((id) => `/work-orders/${id}`, { unwrap: true })),
    advanceWorkOrder: build.mutation(write('POST', (id) => `/work-orders/${id}/advance`)),
    updateWorkOrder: build.mutation(write('PATCH', (id) => `/work-orders/${id}`)),
    getMachines: build.query(read('/machines', { unwrap: true })),
    getProjects: build.query(read('/projects', { unwrap: true })),
    getProject: build.query(read((id) => `/projects/${id}`, { unwrap: true })),
    updateProject: build.mutation(write('PATCH', (id) => `/projects/${id}`)),
    addProjectSpend: build.mutation(write('POST', (id) => `/projects/${id}/spend`)),
    billProjectMonth: build.mutation(write('POST', (id) => `/projects/${id}/bill-month`)),

    // Purchasing
    getSuppliers: build.query(read('/suppliers', { unwrap: true })),
    getPurchaseOrders: build.query(read('/purchase-orders')),
    getPurchaseOrder: build.query(read((id) => `/purchase-orders/${id}`, { unwrap: true })),
    createPurchaseOrder: build.mutation(write('POST', '/purchase-orders')),
    purchaseOrderAction: build.mutation({
      query: ({ id, action, ...body }) => ({ url: `/purchase-orders/${id}/${action}`, method: 'POST', body }),
      invalidatesTags: BOOKS,
    }),
    getBills: build.query(read('/bills')),
    payBill: build.mutation(write('POST', (id) => `/bills/${id}/payments`)),

    // Treasury, vouchers, expenses
    getTreasury: build.query(read('/treasury', { unwrap: true })),
    createTransfer: build.mutation(write('POST', '/treasury/transfers')),
    getVouchers: build.query(read('/vouchers')),
    createVoucher: build.mutation(write('POST', '/vouchers')),
    getExpenses: build.query(read('/expenses')),
    createExpense: build.mutation(write('POST', '/expenses')),

    // Stock counts
    getStockCounts: build.query(read('/stock-counts', { unwrap: true })),
    getStockCount: build.query(read((id) => `/stock-counts/${id}`, { unwrap: true })),
    openStockCount: build.mutation(write('POST', '/stock-counts')),
    saveStockCount: build.mutation(write('PUT', (id) => `/stock-counts/${id}`)),
    approveStockCount: build.mutation(write('POST', (id) => `/stock-counts/${id}/approve`)),

    // Payroll
    getPayroll: build.query(read('/payroll', { unwrap: true })),
    setPayrollInputs: build.mutation(write('PUT', (id) => `/payroll/inputs/${id}`)),
    approvePayroll: build.mutation(write('POST', '/payroll/approve')),
    payPayroll: build.mutation(write('POST', '/payroll/pay')),
    giveAdvance: build.mutation(write('POST', (id) => `/employees/${id}/advances`)),

    // Reports, settings, notifications
    getReports: build.query(read('/reports', { unwrap: true })),
    getReport: build.query({
      query: ({ key, ...params }) => ({ url: `/reports/${key}`, params }),
      transformResponse: data,
      providesTags: ['Ops'],
    }),
    getSettings: build.query(read('/settings', { unwrap: true })),
    updateSettings: build.mutation(write('PUT', '/settings')),
    syncIntegration: build.mutation(write('POST', (id) => `/settings/integrations/${id}/sync`)),
    getNotifications: build.query(read('/notifications', { unwrap: true })),
  }),
})

export const {
  useGetQuotesQuery,
  useCreateQuoteMutation,
  useSendQuoteMutation,
  useAcceptQuoteMutation,
  useRejectQuoteMutation,
  useGetOrdersQuery,
  useGetOrderQuery,
  useConfirmOrderMutation,
  useInvoiceOrderMutation,
  useCancelOrderMutation,
  useGetReturnsQuery,
  useGetReturnableQuery,
  useCreateReturnMutation,
  useGetCustomerListQuery,
  useGetCustomerQuery,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
  useGetWebOrdersQuery,
  useGetWebOrderQuery,
  useWebOrderActionMutation,
  useGetVendorsQuery,
  useVendorActionMutation,
  useGetCouponsQuery,
  useCreateCouponMutation,
  useUpdateCouponMutation,
  useGetStoreProductsQuery,
  useSetOnWebsiteMutation,
  useGetWorkOrdersQuery,
  useGetWorkOrderQuery,
  useAdvanceWorkOrderMutation,
  useUpdateWorkOrderMutation,
  useGetMachinesQuery,
  useGetProjectsQuery,
  useGetProjectQuery,
  useUpdateProjectMutation,
  useAddProjectSpendMutation,
  useBillProjectMonthMutation,
  useGetSuppliersQuery,
  useGetPurchaseOrdersQuery,
  useGetPurchaseOrderQuery,
  useCreatePurchaseOrderMutation,
  usePurchaseOrderActionMutation,
  useGetBillsQuery,
  usePayBillMutation,
  useGetTreasuryQuery,
  useCreateTransferMutation,
  useGetVouchersQuery,
  useCreateVoucherMutation,
  useGetExpensesQuery,
  useCreateExpenseMutation,
  useGetStockCountsQuery,
  useGetStockCountQuery,
  useOpenStockCountMutation,
  useSaveStockCountMutation,
  useApproveStockCountMutation,
  useGetPayrollQuery,
  useSetPayrollInputsMutation,
  useApprovePayrollMutation,
  usePayPayrollMutation,
  useGiveAdvanceMutation,
  useGetReportsQuery,
  useGetReportQuery,
  useGetSettingsQuery,
  useUpdateSettingsMutation,
  useSyncIntegrationMutation,
  useGetNotificationsQuery,
} = operationsApi
