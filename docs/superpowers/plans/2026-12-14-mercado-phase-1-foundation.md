# Mercado ERP — Phase 1: Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the Mishkah demo into Mercado's ERP base: Mercado data and brand, a double-entry ledger that every mock operation posts to, a shared line-items editor, and permissions that are enforced in the UI and the mock API.

**Architecture:** Pure domain functions in `src/domain/` (money, document totals, ledger) are shared by the UI and the mock backend and covered by Vitest. The mock seed is split per module under `src/api/mock/seed/` and builds history by posting every event to the ledger, so balances and reports derive from journal lines only. Permissions are data on roles; the UI reads them through one hook and one route guard, and mock handlers call `authorize()` the way Laravel policies would.

**Tech Stack:** React 19, Redux Toolkit / RTK Query, react-router 7, Tailwind v4, lucide-react, Vitest (new, dev only).

**Spec:** `docs/superpowers/specs/2026-12-14-mercado-erp-design.md`

## Global Constraints

- Brand: name «ميركادو», tagline «للدعاية والتسويق والطباعة»; pink `#EC2987` = دعاية وتسويق, teal `#1496A2` = طباعة. Mark = pink circle, white M stroke, white dot (from the site's `public/favicon.svg`).
- One data colour (`--data`, teal). Pink appears in data only where the two business lines are split. No gradients, no coloured icon tiles, shadows only on floating elements.
- VAT 14% on every taxable line. Money kept to 2 decimals; ledger balance checks compare in piasters (integers).
- Demo users all use password `password`; emails end in `@mercado.test`. Never the client's real domain.
- Every new endpoint answers in the existing Laravel shapes (`{data}`, paginator, 422 `{message, errors}`, Arabic messages). 403 `{message}` for a missing permission.
- No new runtime dependencies. `vitest` is the only new dev dependency.
- Arabic copy follows the existing voice; numbers in Latin digits; signed values and ranges wrapped in `.ltr`.

## Review Focus

1. Ledger drift after runtime actions: issuing an invoice, recording a payment, an inventory adjustment must leave the trial balance equal and AR = sum of open invoice balances, inventory accounts = stock × cost. → tests in Task 4.
2. Opening a section by URL without permission must show the "not for your role" page, and a forbidden mutation must return 403 with an Arabic message. → tests in Tasks 5 and 6.
3. Fractional prices (0.9 × 333, 1.5 × 333, 2.25 × 250) must give exact 2-decimal totals and a balanced entry. → test in Task 1 and Task 4.
4. Invoice lines for printed products and services must not be checked against stock or create stock movements. → test in Task 4.
5. Signing out and in as another demo role must not show the previous user's cached data or permissions. → flow in Task 10.

---

### Task 1: Vitest + money and document totals

**Files:**
- Modify: `package.json` (devDependency `vitest`, script `"test": "vitest run"`)
- Create: `src/domain/money.js`, `src/domain/documents.js`
- Test: `src/domain/documents.test.js`

**Interfaces:**
- Produces: `round2(n: number): number`, `toPiasters(n: number): number`, `VAT_RATE = 0.14`,
  `lineAmount({quantity, unit_price, discount_pct?}): number`,
  `documentTotals(lines, {vatRate = VAT_RATE, taxable = true} = {}): {subtotal, tax, total}` (each `round2`).

- [ ] **Step 1: Install and write failing tests**
  `documentTotals([{quantity: 333, unit_price: 0.9}])` → `{subtotal: 299.7, tax: 41.96, total: 341.66}`;
  `[{333, 1.5}, {250, 2.25}]` → `subtotal 1062`, `tax 148.68`, `total 1210.68`;
  `discount_pct: 10` on `{1000, 1.5}` → `subtotal 1350`; `taxable: false` → `tax 0`; empty lines → all `0`.
- [ ] **Step 2:** `npm test` → FAIL (module not found).
- [ ] **Step 3:** Implement; tax is `round2(subtotal * vatRate)`, computed once on the subtotal.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Add Vitest and document totals`.

### Task 2: Ledger domain

**Files:**
- Create: `src/domain/ledger.js`
- Test: `src/domain/ledger.test.js`

**Interfaces:**
- Consumes: `round2`, `toPiasters` (Task 1).
- Produces:
  - `NORMAL = {asset: 1, expense: 1, liability: -1, equity: -1, revenue: -1}`
  - `assertBalanced(lines: {account: string, debit?: number, credit?: number}[]): void` — throws `Error('unbalanced')` when piaster sums differ or both are 0, `Error('empty-line')` for a line with neither side.
  - `balances(entries, {from?, to?} = {}): Map<string /*account code*/, number /*debit − credit*/>` — only `status === 'posted'` entries; dates inclusive.
  - `signedBalance(type, net): number` = `net * NORMAL[type]`.
  - `trialBalance(entries, accounts): {rows: {code, name, debit, credit}[], debit, credit}` — leaf accounts with non-zero net.

- [ ] **Step 1: Failing tests** — balanced entry passes; 100 vs 99.99 throws `unbalanced`; `balances` ignores drafts and respects `to`; trial balance totals equal after three posted entries; revenue net −500 → `signedBalance('revenue', -500) === 500`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Add ledger domain functions`.

### Task 3: Mercado seed, split per module, posted to the ledger

**Files:**
- Create: `src/api/mock/seed/context.js` (shared `r`, `NOW`, date helpers re-exported), `seed/people.js`, `seed/org.js`, `seed/catalog.js`, `seed/parties.js`, `seed/sales.js`, `seed/chart.js`, `seed/post.js`
- Modify: `src/api/mock/seed/db.js` (assembles the modules, keeps `export const db` and `nextId`)
- Test: `src/api/mock/seed/invariants.test.js`

**Interfaces:**
- Consumes: `assertBalanced`, `balances` (Task 2), `documentTotals` (Task 1).
- Produces on `db`:
  - `lines: [{id:'ads', name:'دعاية وتسويق'}, {id:'print', name:'طباعة'}]`
  - `categories[{id, name, line}]`; `products[{id, sku, name, type: 'printed'|'service'|'material'|'stocked', line, category_id, unit, cost_price, sale_price, b2b_price, min_qty, reorder_level, on_website, vendor_id: null, status, updated_at}]`
  - `warehouses` (4: مخزن الخامات، مخزن المنتجات الجاهزة، المطبعة، معرض مدينة نصر), `stock[productId][warehouseId]` only for `material`/`stocked`, `movements`
  - `customers[{id, name, type: 'company'|'individual', phone, city, email}]`
  - `invoices[{…existing fields, items[{product_id, description, quantity, unit_price, line}]}]`, `payments[{id, invoice_id, date, amount, account: '1101'|'1102'|'1103'|'1104'}]`
  - `accounts[{id, code, name, type, parent_code}]` (chart in the spec's account list, codes below), `journal[{id, number, date, description, source: {type, id}|null, status, created_by, lines[{account: code, debit, credit}]}]`
  - `departments`, `employees`, `leaves`, `attendance`, `roles`, `users` (Task 5 fills permissions)
- `post(db, {date, description, source, lines, created_by?, status='posted'}): entry` in `seed/post.js` — calls `assertBalanced`, assigns `JV-YYYY-NNNN`, pushes to `db.journal`. Used by seed and handlers.

Account codes (leaf): 1101 الخزينة الرئيسية، 1102 البنك الأهلي المصري، 1103 بنك مصر، 1104 حساب Paymob، 1105 العملاء، 1106 مخزون الخامات، 1107 مخزون منتجات جاهزة، 1108 ضريبة مدخلات، 1109 سلف الموظفين، 1201 ماكينات الطباعة، 1202 سيارات التوصيل، 1203 أجهزة وأثاث، 2101 الموردون، 2102 مستحقات البائعين، 2103 ضريبة مخرجات، 2104 رواتب مستحقة، 2105 مشتريات تحت التسوية، 3101 رأس المال، 3102 أرباح محتجزة، 4101 مبيعات الطباعة، 4102 إيرادات الدعاية والتسويق، 4103 عمولات المتجر، 4104 مردودات المبيعات، 4201 إيرادات أخرى، 5101 تكلفة الإنتاج، 5102 تكلفة البضاعة المباعة، 5103 تكلفة حملات العملاء، 5201 رواتب وأجور، 5202 إيجارات، 5203 كهرباء ومياه، 5204 صيانة الماكينات، 5205 نقل وتوصيل، 5206 تسويق ميركادو، 5207 رسوم Paymob والبنوك، 5208 فروق جرد، 5209 مصروفات متنوعة. Groups: 1, 11, 12, 2, 3, 4, 5.

Catalogue (my call, prices from the site's calculator where it has them): print — كروت شخصية 1.5/كارت (min 100)، فلايرز A5 2.25 (min 250)، بروشور مطوي A4 7 (min 100)، ستيكرز ولابلز 0.9 (min 500)، شنط ورق مطبوعة 12 (min 100)، رول أب 85×200 1,350، بوستر A3 9، كتالوج 24 صفحة 38، علب منتجات 14، بانر فليكس للمتر 220، لافتة محل للمتر 1,600، دفتر مطبوع A5 45، ظرف رسمي 2.4، كارت مخصوص سبوت يو في 4.5; ads (services) — هوية بصرية كاملة 18,000، تصميم لوجو 6,500، باقة سوشيال ميديا شهرية 9,500، حملة إعلانية 360° 45,000، فيديو موشن جرافيك 30 ث 8,500، تصوير منتجات (يوم) 7,000، إدارة إعلانات ممولة (شهر) 5,500; stocked — مج مطبوع 85، قلم دعائي 12، ميدالية 18، تيشيرت مطبوع 160; materials — ورق كوشيه 150 جم (رزمة) 1,450، ورق كوشيه 300 جم (رزمة) 2,600، كرتون دوبلكس (رزمة) 3,100، حبر أوفست CMYK (كيلو) 780، فينيل لاصق (رول) 2,200، فليكس بانر (رول) 3,400، استاند رول أب (قطعة) 650، سلوفان مط (رول) 1,250، شنط ورق سادة (100 قطعة) 380.
History: 365 days back; ~5 invoices per working day, B2B (companies, 30-day terms) and individuals (cash); services ≈ 35% of revenue. Opening entry on day −365 (cash, banks, fixed assets, materials stock, capital); monthly rent, utilities, maintenance, delivery, marketing expenses; monthly payroll accrual + payment; material purchases (Dr 1106 + 1108 / Cr 2101) and supplier payments; material consumption tied to print invoices (Dr 5101 / Cr 1106) with matching `out` movements; stocked goods sold post COGS (Dr 5102 / Cr 1107).

- [ ] **Step 1: Failing invariant tests** — trial balance debit === credit; ledger 1105 (net) === sum of `total − paid` over non-draft invoices; ledger 1106 + 1107 === Σ stock qty × cost_price over material/stocked products; no stock row for printed/service products; every invoice item has a `line`; seed is deterministic (two imports in fresh module graphs produce the same first invoice number and total) — use `vi.resetModules()`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement the seed modules and `post`.
- [ ] **Step 4:** `npm test` → PASS; `npx vite build` succeeds.
- [ ] **Step 5:** Commit `Reseed mock data for Mercado on a double-entry ledger`.

### Task 4: Handlers on the new data

**Files:**
- Modify: `src/api/mock/resources.js`, `handlers/products.js`, `handlers/inventory.js`, `handlers/accounting.js`, `handlers/dashboard.js`, `handlers/hr.js`
- Create: `src/api/mock/testing.js` (`callApi(method, path, {query, body, as = 'admin@mercado.test'})` — logs in through `/login`, sets the token, calls `match()`; returns `{status, body}`)
- Test: `src/api/mock/handlers/accounting.test.js`

**Interfaces:**
- Consumes: `post` (Task 3), `documentTotals` (Task 1), `balances`, `signedBalance` (Task 2).
- Produces API changes:
  - `productResource` adds `type, type_label, line, line_label, b2b_price, min_qty, on_website, vendor`; `stock_qty`/`stock_level` are `null` for printed/service.
  - `GET /products` filters `type`, `line`; `POST/PUT /products` accept and validate the new fields (`type`, `line` required; `min_qty ≥ 1`).
  - `POST /invoices` validates stock only for `stocked` lines, posts the sale entry (Dr 1105 / Cr 4101 or 4102 per line + Cr 2103) and, for stocked lines, COGS (Dr 5102 / Cr 1107); `price` for a company customer defaults to `b2b_price` in the UI only.
  - `POST /invoices/:id/payments {amount, account}` — `account` ∈ 1101–1104, default 1102; posts Dr account / Cr 1105; stores into `db.payments`.
  - `GET /accounts` balances from `balances(db.journal)`, groups roll up; `GET /journal-entries` shows `source`.
  - `POST /stock-movements`: `in` posts Dr 1106|1107 / Cr 2105; `out` posts Dr 5101|5102 / Cr 1106|1107; `adjustment` posts against 5208; `transfer` posts nothing.
  - `GET /dashboard/summary`: revenue series, by_category and cash/credit derived from invoices (non-draft, `subtotal`), plus `by_line: [{id, name, amount}]`.

- [ ] **Step 1: Failing tests** — after `POST /invoices` (one stocked line + one service line) the trial balance is equal, 1105 rose by `total`, 2103 by `tax`, a movement exists only for the stocked line; a printed-only invoice with quantity above any stock passes; payment of 0.01 over balance → 422 on `amount`; payment to 1104 moves 1104 and 1105 by the amount; `adjustment −2` on a material moves 1106 down by 2 × cost and 5208 up; fractional invoice (333 × 0.9) posts a balanced entry.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Post mock operations to the ledger`.

### Task 5: Permissions in data and in the mock API

**Files:**
- Create: `src/domain/permissions.js`
- Modify: `seed/org.js` (roles, demo users), `handlers/auth.js` (export `authorize`), every mutating route in `handlers/*.js`, `handlers/users.js` (role update accepts new modules/actions)
- Test: `src/domain/permissions.test.js`, `src/api/mock/handlers/permissions.test.js`

**Interfaces:**
- Produces:
  - `MODULES = ['dashboard','sales','customers','store','production','projects','purchasing','products','inventory','accounting','reports','hr','users','settings']`
  - `ACTIONS = ['view','create','update','delete','approve']`
  - `can(permissions, module, action = 'view'): boolean`
  - `MODULE_LABEL`, `ACTION_LABEL` (moved here from `lib/labels.js`, re-exported there)
  - mock `authorize(module, action): void` — throws 403 `{message: 'دورك «<label>» لا يسمح بـ<action label> في <module label>.'}`
- Roles (name → label): admin مدير النظام (all), accountant محاسب, sales مبيعات, production مسؤول الإنتاج, designer مصمم, marketing التسويق الرقمي, storekeeper أمين مخزن, hr موارد بشرية, viewer مشاهد (view all except users, settings). Grants per the spec's role notes.
- Demo users (fixed ids 1–7): admin@, accountant@, sales@, production@, store@, hr@, marketing@ `mercado.test`.

- [ ] **Step 1: Failing tests** — `can` true/false cases; `sales@` POST `/journal-entries` → 403 with the Arabic message; `accountant@` POST `/journal-entries` → 201; `hr@` PUT `/roles/2` → 403; admin role update with `approve` keeps it.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement; call `authorize` first thing in each mutating handler.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Enforce role permissions in the mock API`.

### Task 6: Permissions in the UI and demo accounts

**Files:**
- Create: `src/features/auth/useCan.js`, `src/app/RequirePermission.jsx`, `src/app/Forbidden.jsx`
- Modify: `src/app/router.jsx`, `features/auth/LoginPage.jsx`, `features/auth/authApi.js` (reset API state on login/logout), `features/users/RolesTab.jsx` (14 modules × 5 actions, grouped like the sidebar), action buttons in `features/{products,inventory,accounting,hr,users}/*`, `components/ui/Menu.jsx` (items may be `hidden`)

**Interfaces:**
- Consumes: `can`, `MODULES`, `ACTIONS` (Task 5).
- Produces: `useCan(module, action = 'view'): boolean`; `<RequirePermission module>` (renders `Forbidden` when `!can(view)`); `Forbidden` shows the role label and links to sections the user can open.
- Login (mock mode only): a «جرّب بدور مختلف» list of the demo users (role label + one line of what they see); clicking signs in as that user.

- [ ] **Step 1:** Implement, then `npx vite build` → succeeds.
- [ ] **Step 2:** Browser check (Task 10 flow script): `sales@` → sidebar has no الحسابات/الموارد البشرية/المستخدمون; `/accounting` → Forbidden text «الصفحة دي مش متاحة لدور «مبيعات»»; no «قيد جديد» button anywhere for sales.
- [ ] **Step 3:** Commit `Apply permissions to routes, menus and buttons`.

### Task 7: Brand, tokens and navigation

**Files:**
- Modify: `src/styles/index.css` (teal `--data`, `--data-wash`, `--seq-1..4` teal ramp, `--ads`, `--print`), `public/mark.svg`, `index.html` (title «ميركادو — إدارة الشركة», theme key unchanged), `components/layout/Sidebar.jsx` (Mercado mark + name + tagline), `components/layout/nav.js` (all 14 modules described with group, label, icon, `built: boolean`; only built ones render), `README.md` (name, demo logins)
- Check: dataviz `validate_palette.js` on `--ads,--print` and on the seq ramp, dark and light → PASS.

- [ ] **Step 1:** Run the validator for candidate values; adjust until PASS in both modes.
- [ ] **Step 2:** Implement; `npx vite build` → succeeds.
- [ ] **Step 3:** Screenshot dashboard dark and light; check the sidebar mark, teal data colour, no layout breaks at 390px.
- [ ] **Step 4:** Commit `Rebrand as Mercado`.

### Task 8: Shared line-items editor

**Files:**
- Create: `src/components/documents/LinesEditor.jsx`, `src/components/documents/TotalsBlock.jsx`
- Modify: `src/features/accounting/InvoiceForm.jsx` (uses both), `features/accounting/PaymentForm.jsx` (account select 1101–1104)

**Interfaces:**
- Consumes: `documentTotals` (Task 1).
- Produces:
  - `<LinesEditor lines onChange products priceOf={(product) => number} errorFor={(key) => string?} />` — `lines: {key, product_id, quantity, unit_price}[]`; shows the unit after the quantity; warns inline when quantity < `min_qty`.
  - `<TotalsBlock lines vatRate />`.
- Invoice product list = active products of type printed, service, stocked; company customers get `b2b_price`.

- [ ] **Step 1:** Implement; `npx vite build` → succeeds.
- [ ] **Step 2:** Flow: invoice with كروت شخصية × 500 and هوية بصرية كاملة × 1 for a company → totals match `documentTotals`; issue → toast with number.
- [ ] **Step 3:** Commit `Extract shared line-items editor`.

### Task 9: Products screen for Mercado's catalogue

**Files:**
- Modify: `src/features/products/ProductsPage.jsx`, `ProductForm.jsx`, `productsApi.js`, `src/lib/labels.js` (`PRODUCT_TYPE`, `LINE`)

- [ ] **Step 1:** Filters for type and line; columns: الكود، المنتج (with type word under it), الخط (dot in `--ads`/`--print` + word), سعر الأفراد، سعر الشركات، المخزون («حسب الطلب» for printed/service), الحالة. Form: type, line, unit, min qty, cost, retail, B2B, reorder (materials/stocked only), on website.
- [ ] **Step 2:** `npx vite build` → succeeds; flow: create a printed product with B2B > retail → 422 «سعر الشركات أعلى من سعر الأفراد.»
- [ ] **Step 3:** Commit `Products screen for printing and services`.

### Task 10: Verify, publish, push

- [ ] **Step 1:** `npm test` → all PASS; `npm run build` and `npm run build:demo` succeed.
- [ ] **Step 2:** Update and run the flow script in the scratchpad (login per role, invoice, payment with account, movement, role switch shows no stale data, forbidden page, mobile overflow 390px) → no console errors.
- [ ] **Step 3:** Refresh `docs/screenshots/` and `docs/API_CONTRACT.md` sections touched (products fields, payments `account`, accounts from ledger, 403).
- [ ] **Step 4:** Commit, push `main`; rebuild and push `gh-pages`; republish the Claude page (memory router build).
