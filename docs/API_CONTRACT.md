# API contract for the Laravel backend

Every endpoint below is already called by the frontend, and the mock in `src/api/mock/`
answers with exactly these shapes. Build the Laravel side to match and switch
`VITE_USE_MOCK=false`. Field names are snake_case, as Laravel produces them by default.

## Conventions

| Topic | Rule |
|---|---|
| Prefix | `/api` (`routes/api.php`) |
| Auth | Sanctum. Every route except `POST /login` sits behind `auth:sanctum` |
| Headers sent | `Accept: application/json`, `X-Requested-With: XMLHttpRequest`, and `Authorization: Bearer <token>` (token mode) or `X-XSRF-TOKEN` (cookie mode) |
| Single item | `{ "data": { ... } }` (a `JsonResource`) |
| Lists | Laravel paginator JSON: `{ "data": [...], "meta": {...}, "links": {...} }`, i.e. `XResource::collection($query->paginate($request->integer('per_page', 15)))` |
| Query params | `page`, `per_page`, `search`, `sort` (`name` or `-created_at`), plus the filters listed per endpoint. Empty filters are never sent |
| Validation | Laravel's default 422: `{ "message": "...", "errors": { "field": ["..."] } }`. Line-item errors use dot keys: `items.0.quantity` |
| Other errors | `{ "message": "..." }` with 401, 403, 404, 409 or 500. The message is shown to the user in a toast, so write it in Arabic |
| Dates | `YYYY-MM-DD` for dates, ISO-8601 for timestamps |
| Money | Plain numbers in EGP (no currency strings) |
| No content | `DELETE` returns `204` |

Paginator `meta` the UI reads: `current_page`, `last_page`, `per_page`, `total`, `from`, `to`.

## Auth

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/login` | `email`, `password` | `{ data: { token, user } }`. Wrong credentials → 422 on `email` |
| POST | `/logout` | — | 204 |
| GET | `/user` | — | `{ data: user }` |

`user`:

```json
{
  "id": 1, "name": "…", "email": "…", "phone": "…",
  "role": "admin", "role_label": "مدير النظام", "status": "active",
  "last_login_at": "2026-12-14T08:56:00Z", "created_at": "…",
  "permissions": {
    "dashboard": ["view"], "users": ["view", "create", "update", "delete"],
    "accounting": [], "products": ["view"], "inventory": ["view"], "hr": []
  }
}
```

Modules: `dashboard`, `users`, `accounting`, `products`, `inventory`, `hr`.
Actions: `view`, `create`, `update`, `delete`. A module without `view` is hidden from the sidebar.

For cookie mode (`VITE_AUTH_MODE=cookie`) the app calls `GET /sanctum/csrf-cookie` before `POST /login`,
and `login` may omit `token`.

## Dashboard

`GET /dashboard/summary?period=7|30|90`

```json
{ "data": {
  "period": { "days": 30, "from": "2026-11-15", "to": "2026-12-14", "previous_from": "…", "previous_to": "…" },
  "revenue": { "total": 1729006, "previous": 1555000, "cash": 617314, "credit": 1111692,
               "series": [{ "date": "2026-11-15", "value": 56120 }] },
  "receivables": { "total": 887221, "overdue": 607346, "overdue_count": 19 },
  "stock": { "low_count": 7, "out_count": 2 },
  "attendance": { "rate": 0.84, "present": 37, "expected": 44, "late": 4, "absent": 7 },
  "by_category": [{ "id": 6, "name": "عدد يدوية", "amount": 325300 }],
  "recent_invoices": [ /* invoice, see below */ ],
  "attention": {
    "leave_requests": [ /* leave request, status = pending */ ],
    "overdue_invoices": [ /* top 4 invoices by balance */ ],
    "low_stock": [ /* products where stock_level != ok */ ]
  }
}}
```

## Users & roles

| Method | Path | Notes |
|---|---|---|
| GET | `/users` | filters: `search` (name, email, phone), `role`, `status` (`active`, `invited`, `suspended`) |
| POST | `/users` | `name`, `email` (unique), `phone?`, `role`. New users start as `invited` |
| PUT | `/users/{id}` | same fields + `status`. Suspending yourself → 422 on `status` |
| DELETE | `/users/{id}` | deleting yourself → 403 |
| GET | `/roles` | `{ data: [{ id, name, label, description, permissions, users_count }] }` (not paginated) |
| PUT | `/roles/{id}` | `{ permissions }`. The `admin` role is fixed → 403 |

## Products

| Method | Path | Notes |
|---|---|---|
| GET | `/categories` | `{ data: [{ id, name, products_count }] }` |
| GET | `/products` | filters: `search` (name, sku, barcode), `category_id`, `status` (`active`, `draft`, `archived`), `stock` (`low` = low or out, `out`) |
| GET | `/products/{id}` | adds `stock: [{ warehouse: { id, name }, quantity }]` |
| POST | `/products` | see fields below. `sku` unique; `sale_price` ≥ `cost_price` |
| PUT | `/products/{id}` | same |
| DELETE | `/products/{id}` | 409 with a message when the product still has stock |

```json
{ "id": 1, "sku": "MSK-01001", "barcode": "622…", "name": "…",
  "category": { "id": 1, "name": "كابلات وأسلاك" }, "category_id": 1,
  "unit": "لفة", "cost_price": 1850, "sale_price": 2430, "reorder_level": 12,
  "stock_qty": 21, "stock_level": "ok|low|out", "status": "active", "updated_at": "…" }
```

`stock_qty` is the sum across warehouses; `stock_level` is `out` at 0, `low` at or below `reorder_level`.

## Inventory

| Method | Path | Notes |
|---|---|---|
| GET | `/warehouses` | `{ data: [{ id, code, name, city, manager: {id,name}, capacity, units, sku_count, stock_value, utilization }] }` — `utilization` is 0–1 |
| GET | `/stock` | one row per product. filters: `search`, `warehouse_id`, `level` (`low`, `out`). Row: `{ id, sku, name, unit, category, reorder_level, quantity, by_warehouse: { "1": 6, "2": 4 }, level, value }` |
| GET | `/stock-movements` | filters: `search`, `type`, `warehouse_id`. Newest first |
| POST | `/stock-movements` | `type` (`in`, `out`, `transfer`, `adjustment`), `product_id`, `quantity`, `from_warehouse_id` (out/transfer/adjustment), `to_warehouse_id` (in/transfer), `note?`. Not enough stock → 422 on `quantity` |

Movement:

```json
{ "id": 97, "reference": "STK-2026-0497", "type": "out",
  "product": { "id": 2, "name": "…", "sku": "…", "unit": "لفة" }, "quantity": 1,
  "from_warehouse": { "id": 1, "name": "المخزن الرئيسي" }, "to_warehouse": null,
  "user": { "id": 1, "name": "…" }, "note": "…", "created_at": "…" }
```

Adjustments carry a signed `quantity` (e.g. `-2`).

## Accounting

| Method | Path | Notes |
|---|---|---|
| GET | `/customers` | `{ data: [{ id, name, phone, city }] }` |
| GET | `/invoices` | filters: `search` (number, customer), `status` |
| GET | `/invoices/summary` | `{ data: { receivables, open_count, overdue, aging: [{ key, label, amount, count }], issued_this_month, issued_this_month_count } }` — aging keys: `current`, `1_30`, `31_60`, `60_plus` |
| GET | `/invoices/{id}` | adds `items` |
| POST | `/invoices` | `customer_id`, `issue_date`, `due_date`, `items: [{ product_id, quantity, unit_price }]`, `draft` (bool). 14% VAT computed server-side. Issuing (not drafting) takes stock out |
| POST | `/invoices/{id}/payments` | `{ amount }`. More than the balance → 422 on `amount` |
| GET | `/journal-entries` | filters: `search`, `status` (`posted`, `draft`) |
| POST | `/journal-entries` | `date`, `description`, `lines: [{ account_id, debit, credit }]`, `post` (bool). Unbalanced → 422 on `lines` |
| GET | `/accounts` | flat chart of accounts, not paginated: `{ id, code, name, type, parent_id, balance, is_group }`. Group balances are the sum of their children |

Invoice:

```json
{ "id": 84, "number": "INV-2026-01264", "customer": { "id": 8, "name": "…" },
  "issue_date": "2026-12-14", "due_date": "2026-12-29",
  "subtotal": 6875, "tax": 963, "total": 7838, "paid": 0, "balance": 7838,
  "status": "paid|partial|unpaid|overdue|draft", "days_overdue": 0 }
```

Account `type`: `asset`, `liability`, `equity`, `revenue`, `expense`.

## HR

| Method | Path | Notes |
|---|---|---|
| GET | `/departments` | `{ data: [{ id, name, head: {id,name}, employees_count, monthly_payroll }] }` |
| GET | `/employees` | filters: `search` (name, code, job title, email), `department_id`, `status` (`active`, `on_leave`, `terminated`) |
| POST | `/employees` | `name`, `email` (unique), `phone?`, `department_id`, `job_title`, `hire_date` (not in the future), `salary`. `code` is generated (`EMP-1053`) |
| PUT | `/employees/{id}` | same + `status` |
| DELETE | `/employees/{id}` | 204 |
| GET | `/leave-requests` | filter: `status` (`pending`, `approved`, `rejected`) |
| PATCH | `/leave-requests/{id}` | `{ status: "approved" | "rejected" }`. Already decided → 422 |
| GET | `/attendance/today` | `{ data: { date, summary: { present, late, absent, leave, total }, records: [{ employee_id, state, check_in, employee: { id, name, job_title, department } }] } }` |

Leave request:

```json
{ "id": 18, "employee": { "id": 7, "name": "…", "job_title": "…", "department": "المبيعات" },
  "type": "annual|sick|casual|unpaid", "start_date": "…", "end_date": "…", "days": 3,
  "reason": "…", "status": "pending", "created_at": "…" }
```

## Laravel starting points

```php
// routes/api.php
Route::post('/login', [AuthController::class, 'login']);

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/user', fn (Request $r) => new MeResource($r->user()));

    Route::get('/dashboard/summary', DashboardController::class);

    Route::apiResource('users', UserController::class)->except('show');
    Route::get('/roles', [RoleController::class, 'index']);
    Route::put('/roles/{role}', [RoleController::class, 'update']);

    Route::get('/categories', [CategoryController::class, 'index']);
    Route::apiResource('products', ProductController::class);

    Route::get('/warehouses', [WarehouseController::class, 'index']);
    Route::get('/stock', [StockController::class, 'index']);
    Route::get('/stock-movements', [StockMovementController::class, 'index']);
    Route::post('/stock-movements', [StockMovementController::class, 'store']);

    Route::get('/customers', [CustomerController::class, 'index']);
    Route::get('/invoices/summary', [InvoiceController::class, 'summary']);
    Route::apiResource('invoices', InvoiceController::class)->only(['index', 'show', 'store']);
    Route::post('/invoices/{invoice}/payments', [InvoicePaymentController::class, 'store']);
    Route::get('/journal-entries', [JournalEntryController::class, 'index']);
    Route::post('/journal-entries', [JournalEntryController::class, 'store']);
    Route::get('/accounts', [AccountController::class, 'index']);

    Route::get('/departments', [DepartmentController::class, 'index']);
    Route::apiResource('employees', EmployeeController::class)->except('show');
    Route::get('/leave-requests', [LeaveRequestController::class, 'index']);
    Route::patch('/leave-requests/{leaveRequest}', [LeaveRequestController::class, 'update']);
    Route::get('/attendance/today', [AttendanceController::class, 'today']);
});
```

```php
// AuthController@login (token mode)
$data = $request->validate(['email' => 'required|email', 'password' => 'required']);
$user = User::where('email', $data['email'])->first();

if (! $user || ! Hash::check($data['password'], $user->password)) {
    throw ValidationException::withMessages(['email' => 'البريد الإلكتروني أو كلمة المرور غير صحيحة.']);
}

return ['data' => ['token' => $user->createToken('web')->plainTextToken, 'user' => new MeResource($user)]];
```

```php
// ProductController@index
$products = Product::query()
    ->with('category')
    ->withSum('stocks as stock_qty', 'quantity')
    ->when($request->search, fn ($q, $s) => $q->where(fn ($q) => $q
        ->where('name', 'like', "%{$s}%")->orWhere('sku', 'like', "%{$s}%")->orWhere('barcode', $s)))
    ->when($request->category_id, fn ($q, $id) => $q->where('category_id', $id))
    ->when($request->status, fn ($q, $s) => $q->where('status', $s))
    ->orderBy('sku')
    ->paginate($request->integer('per_page', 15));

return ProductResource::collection($products);
```

For cookie mode set `SANCTUM_STATEFUL_DOMAINS=localhost:5173` and keep `supports_credentials => true`
in `config/cors.php`. In development the Vite proxy makes the API same-origin, so CORS only matters in production
when the SPA and the API live on different domains.
