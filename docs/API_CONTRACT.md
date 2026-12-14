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
| Permissions | Every write checks the caller's role and answers 403 when the role lacks the action, e.g. `دورك «مبيعات» لا يسمح بإضافة في الحسابات.` (wording: `دورك «<role label>» لا يسمح ب<action> في <module>.`). The UI hides what a role can't do, but the server is the gate |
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
    "dashboard": ["view"], "sales": ["view", "create", "update"],
    "accounting": ["view", "create", "approve"], "products": ["view"], "hr": []
  }
}
```

Modules (sidebar order): `dashboard`; selling: `sales`, `customers`, `store`;
operations: `production`, `projects`, `purchasing`, `products`, `inventory`;
finance: `accounting`, `reports`; admin: `hr`, `users`, `settings`.
Actions: `view`, `create`, `update`, `delete`, `approve`. A module without `view` is hidden from the
sidebar and its pages show "not available for your role". `approve` is the second signature:
posting a journal entry, deciding a leave request.

Demo accounts (password `password` for all): `admin@`, `accountant@`, `sales@`, `production@`,
`store@`, `hr@`, `marketing@mercado.test`.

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
  "by_category": [{ "id": 1, "name": "مطبوعات ورقية", "amount": 325300 }],
  "by_line": [{ "id": "print", "name": "طباعة", "amount": 1120400 }, { "id": "ads", "name": "دعاية وتسويق", "amount": 608606 }],
  "recent_invoices": [ /* invoice, see below */ ],
  "attention": {
    "leave_requests": [ /* leave request, status = pending */ ],
    "overdue_invoices": [ /* top 4 invoices by balance */ ],
    "low_stock": [ /* stock-kept products where stock_level != ok */ ]
  }
}}
```

Every figure comes from issued invoices: revenue is their subtotal (before VAT); `cash` is the part sold
to customers who pay on the day (due date = issue date), `credit` is the rest.

## Users & roles

| Method | Path | Notes |
|---|---|---|
| GET | `/users` | filters: `search` (name, email, phone), `role`, `status` (`active`, `invited`, `suspended`) |
| POST | `/users` | `name`, `email` (unique), `phone?`, `role`. New users start as `invited` |
| PUT | `/users/{id}` | same fields + `status`. Suspending yourself → 422 on `status` |
| DELETE | `/users/{id}` | deleting yourself → 403 |
| GET | `/roles` | `{ data: [{ id, name, label, description, permissions, users_count }] }` (not paginated) |
| PUT | `/roles/{id}` | `{ permissions }`. The `admin` role is fixed → 403. Unknown modules or actions are dropped |

## Products

| Method | Path | Notes |
|---|---|---|
| GET | `/categories` | `{ data: [{ id, name, line, products_count }] }` |
| GET | `/products` | filters: `search` (name, sku, barcode), `type`, `line`, `category_id`, `status` (`active`, `draft`, `archived`), `stock` (`low` = low or out, `out`). Default order: printed, services, stocked, materials, then `sku` |
| GET | `/products/{id}` | adds `stock: [{ warehouse: { id, name }, quantity }]`, only for stock-kept items and only the warehouses that hold their kind |
| POST | `/products` | see fields below. Required: `type`, `line`, `name`, `sku` (unique), `unit`. `sale_price` ≥ `cost_price`, `b2b_price` ≤ `sale_price` (422 on `b2b_price`: `سعر الشركات أعلى من سعر الأفراد.`), `min_qty` ≥ 1. Materials need no selling price |
| PUT | `/products/{id}` | same. `type` can't change while the item has stock on hand. A new `cost_price` on an item with stock posts a revaluation: the stock account (1106/1107) moves by quantity × the change, against 5208 stock differences |
| DELETE | `/products/{id}` | 409 with a message when the product still has stock |

```json
{ "id": 1, "sku": "PR-101", "barcode": "622…", "name": "كروت شخصية",
  "type": "printed", "type_label": "مطبوع حسب الطلب",
  "line": "print", "line_label": "طباعة",
  "category": { "id": 1, "name": "مطبوعات ورقية" }, "category_id": 1,
  "unit": "كارت", "cost_price": 0.9, "sale_price": 1.5, "b2b_price": 1.35, "min_qty": 500,
  "on_website": true, "vendor": null, "reorder_level": null,
  "stock_qty": null, "stock_level": null, "status": "active", "updated_at": "…" }
```

| `type` | What it is | Stock |
|---|---|---|
| `printed` | made to order (cards, flyers, stickers) | none: `stock_qty` and `stock_level` are `null` |
| `service` | design, campaigns, social media | none |
| `stocked` | ready promotional goods (pens, mugs) | kept in finished-goods warehouses |
| `material` | paper, ink, plates | kept in material warehouses; never sold on an invoice, `on_website` is always false |

`line` is `print` or `ads`. `b2b_price` is what companies pay; individuals pay `sale_price`.
`stock_qty` is the sum across warehouses; `stock_level` is `out` at 0, `low` at or below `reorder_level`.

## Inventory

| Method | Path | Notes |
|---|---|---|
| GET | `/warehouses` | `{ data: [{ id, code, name, city, holds, manager: {id,name}, capacity, units, sku_count, stock_value, utilization }] }`. `holds` is `material` or `stocked`; `utilization` is 0–1 |
| GET | `/stock` | one row per stock-kept product (`stocked` and `material` only). filters: `search`, `warehouse_id`, `level` (`low`, `out`). Row: `{ id, sku, name, unit, category, type, type_label, reorder_level, quantity, by_warehouse: { "1": null, "3": 640 }, level, value }`. `by_warehouse` is `null` for a warehouse that doesn't hold that kind of item |
| GET | `/stock-movements` | filters: `search`, `type`, `warehouse_id`. Newest first |
| POST | `/stock-movements` | `type` (`in`, `out`, `transfer`, `adjustment`), `product_id`, `quantity`, `from_warehouse_id` (out/transfer/adjustment), `to_warehouse_id` (in/transfer), `note?`. 422 on `product_id` for printed items and services; 422 on the warehouse field when it doesn't hold that kind (`«مخزن الخامات» لا يحفظ المنتجات الجاهزة.`); not enough stock → 422 on `quantity` |

Movement:

```json
{ "id": 97, "reference": "STK-2026-0497", "type": "out",
  "product": { "id": 2, "name": "…", "sku": "…", "unit": "لفة" }, "quantity": 1,
  "from_warehouse": { "id": 1, "name": "المخزن الرئيسي" }, "to_warehouse": null,
  "user": { "id": 1, "name": "…" }, "note": "…", "created_at": "…" }
```

Adjustments carry a signed `quantity` (e.g. `-2`).

Each movement also posts to the journal at cost: receiving is Dr stock (1106 materials, 1107 goods) /
Cr 2105 goods received not invoiced; issuing is Dr usage (5101 materials, 5102 cost of goods sold) /
Cr stock; an adjustment goes against 5208 stock differences; a transfer posts nothing.

## Accounting

| Method | Path | Notes |
|---|---|---|
| GET | `/customers` | `{ data: [{ id, code, name, type, phone, city, payment_terms, credit_limit }] }`. `type` is `company` or `individual`; companies get `b2b_price` and pay within `payment_terms` days, individuals pay on the day |
| GET | `/invoices` | filters: `search` (number, customer), `status` |
| GET | `/invoices/summary` | `{ data: { receivables, open_count, overdue, aging: [{ key, label, amount, count }], issued_this_month, issued_this_month_count } }` — aging keys: `current`, `1_30`, `31_60`, `60_plus` |
| GET | `/invoices/{id}` | adds `items` |
| POST | `/invoices` | `customer_id`, `issue_date`, `due_date`, `items: [{ product_id, quantity, unit_price, discount_pct? }]`, `draft` (bool). 14% VAT on the discounted subtotal, computed server-side and rounded to the piaster. Materials can't be invoiced (422 on `items.N.product_id`); only `stocked` items check stock, and lines of the same item are checked together (422 on the line that passes what is on hand). Issuing (not drafting) posts the entry below and takes stocked items out |
| POST | `/invoices/{id}/payments` | `{ amount, account }`. `account` is the code of the cash or bank account that received it: `1101` main cash, `1102` National Bank of Egypt, `1103` Banque Misr, `1104` Paymob. Defaults to `1102`; any other code → 422 on `account`. More than the balance → 422 on `amount` |
| GET | `/journal-entries` | filters: `search`, `status` (`posted`, `draft`). Newest first. Entry: `{ id, number, date, description, status, source, total, created_by, lines: [{ account: { id, code, name }, debit, credit }] }`. `source` names the document behind the entry (`{ type: "invoice" | "cogs" | "payment" | "movement", id }`) or is `null` for a manual entry |
| POST | `/journal-entries` | `date`, `description`, `lines: [{ account_id, debit, credit }]`, `post` (bool). Unbalanced → 422 on `lines`. Lines must use leaf accounts and be either debit or credit. Saving needs `accounting.create`; `post: true` also needs `accounting.approve` |
| GET | `/accounts` | flat chart of accounts, not paginated: `{ id, code, name, type, parent_id, parent_code, balance, is_group }`. Every balance is computed from posted journal lines; group balances are the sum of their children |

Invoice:

```json
{ "id": 84, "number": "INV-2026-01264", "customer": { "id": 8, "name": "…" },
  "issue_date": "2026-12-14", "due_date": "2026-12-29",
  "subtotal": 6875, "tax": 963, "total": 7838, "paid": 0, "balance": 7838,
  "status": "paid|partial|unpaid|overdue|draft", "days_overdue": 0 }
```

Account `type`: `asset`, `liability`, `equity`, `revenue`, `expense`.

The books are double-entry: nothing writes a balance directly. What each document posts:

| Document | Debit | Credit |
|---|---|---|
| Issued invoice | 1105 customers (total) | 4101 print revenue / 4102 ads revenue (by line), 2103 VAT payable |
| …for stocked items, at cost | 5102 cost of goods sold | 1107 finished goods |
| Payment | the receiving account (1101–1104) | 1105 customers |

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
    ->when($request->type, fn ($q, $t) => $q->where('type', $t))
    ->when($request->line, fn ($q, $l) => $q->where('line', $l))
    ->when($request->category_id, fn ($q, $id) => $q->where('category_id', $id))
    ->when($request->status, fn ($q, $s) => $q->where('status', $s))
    ->orderByRaw("FIELD(type, 'printed', 'service', 'stocked', 'material')")
    ->orderBy('sku')
    ->paginate($request->integer('per_page', 15));

return ProductResource::collection($products);
```

```php
// One gate for every write. Role permissions are stored as JSON: { "sales": ["view", "create"], … }
Gate::define('erp', fn (User $user, string $module, string $action) =>
    in_array($action, $user->role->permissions[$module] ?? [], true)
        ? Response::allow()
        : Response::deny("دورك «{$user->role->label}» لا يسمح ب".__("actions.$action")." في ".__("modules.$module")."."));

// InvoiceController@store
Gate::authorize('erp', ['sales', 'create']);
// JournalEntryController@store
Gate::authorize('erp', ['accounting', 'create']);
if ($request->boolean('post')) Gate::authorize('erp', ['accounting', 'approve']);
```

For cookie mode set `SANCTUM_STATEFUL_DOMAINS=localhost:5173` and keep `supports_credentials => true`
in `config/cors.php`. In development the Vite proxy makes the API same-origin, so CORS only matters in production
when the SPA and the API live on different domains.
