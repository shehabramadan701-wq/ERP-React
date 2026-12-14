# Phase 1 decisions

Calls made while building Phase 1 (plan: `2026-12-14-mercado-phase-1-foundation.md`), each with what it costs if it was the wrong call, and the small issues left for later. The final review was a self-review: no second reviewer read the branch.

## Decisions

- T3↔T5: seed/org.js created in T3 with role names; T5 fills permissions with domain/permissions.js — Ruling: T3 imports grant helpers from domain/permissions.js early (create the module in T3 with MODULES/ACTIONS, T5 adds can() + tests) — avoids rewriting org.js twice — low cost.
- Ruling: work on branch mercado-erp, push branch, and refresh the demo links (gh-pages + Claude page) from it — user asked for a link to show the client; main stays untouched until they say merge — cost if wrong: demo shows unmerged work (intended).
- Task 4: Ruling: hr.js left unchanged — its fields (department_id, salary, head_id, attendance.state) still match the Task 3 seed — none if wrong; the smoke run showed HR screens loading.
- Task 4: Ruling: runtime posting lives in src/api/mock/operations.js (moveStock, postMovement, postInvoice, recordPayment) so later phases (orders, POS, purchasing) reuse it — small extra file.
- Task 4: Ruling: added guards the brief implies but does not list: materials cannot be sold on an invoice; a warehouse only takes the product kind it holds; a product with stock cannot change type; manual journal lines must be leaf accounts — each returns 422 in Arabic.
- Task 4: Ruling: LoginPage/README default email changed to admin@mercado.test now (Task 3 changed seed emails; login was otherwise broken until Task 6).
- Task 4: Ruling: dashboard "cash" = invoices due on the issue date (walk-in/online), "credit" = the rest.
- Task 5: Ruling: 403 copy joins the preposition («لا يسمح بإضافة») instead of the brief's «بـ<action>» placeholder notation — correct Arabic; cost none.
- Task 5: Ruling: POST /invoices authorizes sales.create (invoices belong to sales per the spec), payments and journal entries accounting.create, posting a journal entry also accounting.approve, leave decisions hr.approve, role edits users.update.
- Task 5: Ruling: GET routes are not guarded yet (dashboard aggregates many modules); the UI route guard in Task 6 covers viewing — cost: a direct API read by a role without view still answers in the mock.
- Task 5: Ruling: role updates pass through sanitize() — unknown modules/actions dropped, canonical order kept.
- Task 6: Ruling: invoices moved from الحسابات to a new «المبيعات» page (/sales, module sales) — the spec puts invoices under sales and the sales role has no accounting view; Phase 2 grows this page. Payment action needs accounting.create. Cost if wrong: one route to move back.
- Task 6: Ruling: Forbidden copy in the app's formal voice («هذه الصفحة غير متاحة لدور «…»») instead of the plan's colloquial line — Global Constraints say Arabic follows the existing voice.
- Task 6: Ruling: API reset happens in LoginPage.signIn (before login) and on logout (Topbar, existing), not inside authApi — resetting inside the login mutation would drop its own result.
- Task 6: Ruling: MODULE_GROUPS (sidebar groups) live in domain/permissions.js so RolesTab and the Task 7 nav share one order.
- Task 6: Ruling: dashboard widgets are not yet filtered per module (HR still sees revenue tiles) — deferred to Phase 6 dashboard rework; cost: a role sees summary numbers of sections it cannot open.
- Task 7: Ruling: brand teal #1496A2 with pink #EC2987 sits at CVD ΔE 7.1 (WARN), so the data teal is stepped per mode — dark #1fb0bd + ads #e0247f, light #0f8a96 + ads #ec2987 — both PASS all checks; teal ramps dark #a3e0e5,#4cc3cd,#1a9aa6,#0e6f78 and light #6cc2ca,#2ea2ad,#0f8a96,#0a5c64 PASS (ordinal). Cost: data teal is a shade off the logo teal.
- Task 7: Ruling: localStorage keys keep the mishkah: prefix (brief: theme key unchanged) so saved sessions and themes survive.
- Task 7: Ruling: login side panel shows Mercado's six-step process (a real sequence from their site) instead of hard-coded stats that would be wrong against a real backend.
- Task 8: Ruling: money now always shows two decimals (amount()/money()) so piaster totals and columns line up; integer summaries keep number()/compact(). Cost: «.00» on every document amount.
- Task 8: Ruling: LinesEditor is a responsive row grid, not a table — rows stack on phones (checked at 390px). Choosing a product sets quantity to its min_qty and price to B2B for companies; changing the customer re-prices picked lines; due date follows the customer's payment terms.
- Task 8: Ruling: CASH_ACCOUNTS moved to src/domain/accounts.js (UI must not import the mock seed); domain files import './money.js' with an extension so plain Node scripts can load them.
- Task 9: Ruling: added src/api/mock/handlers/products.test.js (B2B > retail → 422, printed product has no stock, material has no sale price and stock rows only in material warehouses) — the brief's check was a browser flow only; TDD needs the API rule pinned.
- Task 9: Ruling: default product order is printed, service, stocked, material (then code) — what Mercado sells first; materials show «للإنتاج فقط» instead of «متاح للبيع».
- Task 10: Ruling: the walkthrough showed the movement form offering printed items and every warehouse, which the API now refuses — fixed in this task (form lists stocked goods and materials only, warehouses filtered by holds; warehouses expose holds) with a test, rather than deferring — costs one extra commit in a verification task if wrong.
- Task 10: Ruling: /stock by_warehouse is null (not 0) for a warehouse that cannot hold the item, and the grid shows a dash — a zero there read as "out of stock" in a place the item can never be — costs Laravel one more rule to mirror; documented in API_CONTRACT.
- Task 10: Ruling: screenshots replaced as a new 12-file set (01-login … 12-mobile) instead of keeping the old 9 names — the old names (accounting-invoices) no longer match the screens and nothing links to them — costs any external link to an old filename.
- Task 10: Ruling: published the Claude page with mode replace and renamed it «ميركادو — إدارة الشركة» — stale hashed assets would otherwise stay served and the old Mishkah title would show to the client — costs the old title if the user wanted it kept.
- Final: Ruling: API_CONTRACT claimed role updates add `view` to any granted action; sanitize doesn't — corrected the document rather than the code, since RolesTab and the sidebar already treat view separately — costs a role with create-without-view if Laravel copies the old wording.

## Fixed in the final review

- two invoice lines of one stocked item passing on-hand together (stock-out stopped short while COGS posted in full, so 1107 drifted) — 'two lines of one stocked item that together pass what is on hand are refused' RED→GREEN, suite 64/64
- changing an empty stocked item to a material (or back) kept the old warehouses, so the next receipt made stock NaN — 'an empty stocked item changed to a material is stored in material warehouses' RED→GREEN, suite 64/64
- a new cost price on an item with stock left 1106/1107 off stock × cost — now posts a revaluation against 5208 — 'a new cost on an item with stock revalues the stock account' RED→GREEN, suite 64/64

## Deferred minors

- POST /stock-movements accepts a non-numeric adjustment quantity (NaN stock); the form's number input prevents it, Laravel validation will too
- stocked items accept fractional quantities on invoices and movements (2.5 pens)
- a toast from the previous user can still show for a few seconds after signing in as another role
- GET routes are not permission-checked in the mock (already ruled in Task 5; Laravel must check them)
