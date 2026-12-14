# مشكاة ERP — الواجهة الأمامية

واجهة نظام ERP بالعربي (RTL) مبنية بـ **React 19 + Redux Toolkit (RTK Query)**، شغالة دلوقتي على بيانات وهمية،
ومجهزة إنها تتربط بـ **Laravel + Sanctum** بتغيير سطر واحد في `.env`.

الأقسام الموجودة: الرئيسية، المنتجات، المخزون، الحسابات، الموارد البشرية، المستخدمون والصلاحيات.

**نسخة العرض:** https://shehabramadan701-wq.github.io/ERP-React/ (اضغط «دخول»، البيانات التجريبية مكتوبة جاهز)

## التشغيل

```bash
npm install
cp .env.example .env
npm run dev
```

افتح `http://localhost:5173` — الحساب التجريبي مكتوب جاهز في شاشة الدخول (`admin@mishkah.test` / `password`).

> البيانات الوهمية بتتولد في المتصفح. أي تعديل (إضافة منتج، فاتورة، إلخ) بيفضل طول ما الصفحة مفتوحة،
> وبيرجع للأصل لما تعمل Refresh.

## تحديث نسخة العرض (GitHub Pages)

نسخة العرض متخزنة في فرع `gh-pages`، وبتشتغل على البيانات الوهمية من غير أي سيرفر.
الروابط فيها شكلها `#/products` علشان GitHub Pages ما بيعرفش يرجّع أي رابط لـ `index.html`.
النسخة العادية (`npm run build`) روابطها نضيفة زي `/products`.

```bash
npm run build:demo
```

وبعدين ارفع محتوى فولدر `dist` على فرع `gh-pages`، ومعاه ملف فاضي اسمه `.nojekyll`.

## الربط بـ Laravel

1. في `.env`:

   ```env
   VITE_USE_MOCK=false
   VITE_API_URL=/api
   VITE_AUTH_MODE=token   # أو cookie لو هتستخدم Sanctum SPA
   ```

2. شغّل Laravel على `http://localhost:8000` — الـ dev server بيعمل proxy لـ `/api` و `/sanctum` تلقائيًا
   (شوف `vite.config.js`)، فمش محتاج CORS وأنت بتطوّر.

3. نفّذ الـ endpoints الموجودة في [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) بنفس شكل الـ JSON.
   أسهل طريقة: كل Model يبقى له `JsonResource` بيرجّع نفس الحقول، والقوائم ترجع بـ `->paginate()`.

مش محتاج تغيّر أي كومبوننت. كل الطلبات بتعدّي من مكان واحد:

| الملف | دوره |
|---|---|
| `src/api/config.js` | قراءة متغيرات `.env` |
| `src/api/laravelBaseQuery.js` | الهيدرز (`Accept: application/json`، Bearer token أو XSRF)، وتحويل أخطاء Laravel |
| `src/api/errors.js` | شكل موحّد للأخطاء: `{ status, message, errors }` — `errors` هو نفس validation bag بتاع Laravel |
| `src/api/baseApi.js` | RTK Query — بيختار الـ mock أو Laravel |
| `src/api/mock/` | الـ API الوهمي. بيرد بنفس شكل Laravel بالظبط (paginator، 422، 401، 409) |
| `src/features/*/…Api.js` | الـ endpoints لكل قسم |

- **422** → الرسالة بتظهر تحت الحقل نفسه في الفورم تلقائيًا.
- **401** → المستخدم بيخرج لصفحة الدخول ويتمسح التوكن.
- **أي خطأ تاني** → `message` بيظهر في Toast.

لما تشغّل `npm run build` و `VITE_USE_MOCK=false`، كود البيانات الوهمية **مش بيدخل في الـ build خالص**.

## هيكل المشروع

```
src/
  api/                 طبقة الاتصال (Laravel + mock)
  app/                 store + router
  components/
    layout/            Sidebar, Topbar, AppShell (حماية الصفحات)
    ui/                Modal, DataTable, Pagination, Field, Menu, Tabs, Toaster…
    charts/            LineChart, Sparkline, BarList, SegmentedBar, Meter (SVG يدوي، من غير مكتبات)
  features/
    auth/ dashboard/ products/ inventory/ accounting/ hr/ users/ ui/
  lib/                 format.js (أرقام، تواريخ، جمع عربي)، labels.js (الحالات)، hooks.js
  styles/index.css     الـ design tokens (داكن + فاتح)
```

## إضافة قسم جديد

1. `src/features/<section>/<section>Api.js` — `baseApi.injectEndpoints(...)`.
2. `src/features/<section>/<Section>Page.jsx` — استخدم `PageHeader` و `DataTable` و `Pagination` و `Modal` و `Field`.
3. سجّله في `src/components/layout/nav.js` (القائمة + الـ lazy loader) وفي `src/app/router.jsx`.
4. (اختياري) handler وهمي في `src/api/mock/handlers/` لحد ما الـ backend يخلص.
5. اقرأ [`docs/DESIGN.md`](docs/DESIGN.md) قبل ما تصمم — فيها القواعد اللي مخلية الشكل ما يبانش إنه معمول بالـ AI.

## ملاحظات

- الصلاحيات: `GET /api/user` بيرجّع `permissions` لكل قسم، والقائمة الجانبية بتخفي الأقسام اللي مالهاش `view`.
- الفلاتر والصفحة الحالية محفوظة في الرابط (`?search=…&status=…&page=2`)، فالـ Refresh أو مشاركة الرابط بيحافظوا على نفس العرض.
- الوضع الداكن هو الافتراضي، وفي زرار للفاتح فوق.
