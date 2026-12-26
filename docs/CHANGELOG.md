# Implementation log

## Retail continuation · baseline 1d28bce

The previous pass was already committed on arrival. Both ZIP checkpoints were present or created before editing. This change remains in the working tree because the Git reference directory is read-only.

### Implemented

- The home page now prioritises a single campaign, live categories, eight new arrivals, a guide and shop details. The previous static testimonial block and repeated showcase grids no longer appear. Existing components remain available in source. The fallback campaign uses an existing photo without embedded third-party branding. Footer and desktop navigation use API categories.
- Mobile navigation is anchored to the viewport. Closed menus are inert. Product pages suppress the floating assistant so it cannot cover buying controls. Account, policy and editorial screens share contextual navigation. Login and registration use catalogue photography in place of promotional claims. Search has one heading. Cart, checkout and orders separate load errors from empty results.
- Category and subcategory pages support pagination, empty states and active subcategory links. The API now returns active subcategories on slug lookup and restricts inactive results. The product gallery includes keyboard-operable enlargement and image navigation. Saving and adding use the existing cart and wishlist flows.
- The office adds parent navigation, register access, linked dashboard figures and bounded tables with sticky headers. The order ID now links to the existing highlight filter. Login, empty states and the error presentation were revised. Several modules use the shared shell and header only. Their internal forms and dialogs still need individual review.
- The checkout counter now separates view components, state, calculations and printing. Estimates keep the current basket. Printed estimates are marked unpaid. Server-side pricing, discount limits, GST, tender validation, atomic stock updates and role checks are exercised by tests. Staff receipts use configured merchant data. Reprints use stored amounts and recognise split tender.
- The same-origin API relay preserves the exact loopback host and port. Regression checks cover valid matching origins, other hosts and other ports for staff and shopper applications.
- Product forms now initialise by product identity. Category order derives from server data until edited. Typed responses corrected member contact, payment and transaction fields. The membership edit and product save flows still need mutation checks against a representative dataset.
- No deployment, external message, charge, migration against a real store or new dependency. See [verification](TEST_REPORT.md), [route matrix](PAGE_VERIFICATION.md), [design system](REDESIGN_PLAN.md) and [configuration](ARCHITECTURE.md).


### Modified files (81)

- `anmol-admin/app/(admin)/banners/page.tsx`
- `anmol-admin/app/(admin)/categories/[id]/page.tsx`
- `anmol-admin/app/(admin)/categories/components/sortable-category-row.tsx`
- `anmol-admin/app/(admin)/categories/page.tsx`
- `anmol-admin/app/(admin)/customers/page.tsx`
- `anmol-admin/app/(admin)/dashboard/components/DashboardStats.tsx`
- `anmol-admin/app/(admin)/dashboard/components/RecentPaymentsList.tsx`
- `anmol-admin/app/(admin)/dashboard/components/RecentProductsList.tsx`
- `anmol-admin/app/(admin)/dashboard/page.tsx`
- `anmol-admin/app/(admin)/delivery-persons/page.tsx`
- `anmol-admin/app/(admin)/forecast/page.tsx`
- `anmol-admin/app/(admin)/membership/page.tsx`
- `anmol-admin/app/(admin)/orders/page.tsx`
- `anmol-admin/app/(admin)/payments/page.tsx`
- `anmol-admin/app/(admin)/pos/page.tsx`
- `anmol-admin/app/(admin)/products/page.tsx`
- `anmol-admin/app/(admin)/staff/page.tsx`
- `anmol-admin/app/(admin)/support/page.tsx`
- `anmol-admin/app/(admin)/updates/page.tsx`
- `anmol-admin/app/api/trpc/[procedure]/route.ts`
- `anmol-admin/app/globals.css`
- `anmol-admin/app/login/page.tsx`
- `anmol-admin/components/admin-shell.tsx`
- `anmol-admin/components/dashboard/dashboard-charts.tsx`
- `anmol-admin/components/global-notification-toasts.tsx`
- `anmol-admin/components/page-header.tsx`
- `anmol-admin/components/product-form-sections/organization/SubcategorySelector.tsx`
- `anmol-admin/components/product-form-sections/product-basic-info.tsx`
- `anmol-admin/components/product-form-sections/product-organization.tsx`
- `anmol-admin/components/product-form.tsx`
- `anmol-admin/lib/trpc.ts`
- `anmol-backend/src/routers/category.router.ts`
- `anmol-backend/src/routers/pos.router.ts`
- `anmol-backend/src/services/auth.service.ts`
- `anmol-backend/src/services/category.service.ts`
- `anmol-backend/src/services/checkout.spec.ts`
- `anmol-frontend/app/about/page.tsx`
- `anmol-frontend/app/api/trpc/[procedure]/route.ts`
- `anmol-frontend/app/cart/page.tsx`
- `anmol-frontend/app/chatbot/page.tsx`
- `anmol-frontend/app/checkout/page.tsx`
- `anmol-frontend/app/collections/CollectionsClient.tsx`
- `anmol-frontend/app/collections/[categorySlug]/[subcategorySlug]/page.tsx`
- `anmol-frontend/app/collections/[categorySlug]/page.tsx`
- `anmol-frontend/app/contact/page.tsx`
- `anmol-frontend/app/error.tsx`
- `anmol-frontend/app/faq/page.tsx`
- `anmol-frontend/app/global-error.tsx`
- `anmol-frontend/app/globals.css`
- `anmol-frontend/app/guides/[slug]/page.tsx`
- `anmol-frontend/app/guides/page.tsx`
- `anmol-frontend/app/layout.tsx`
- `anmol-frontend/app/locations/[city]/page.tsx`
- `anmol-frontend/app/login/page.tsx`
- `anmol-frontend/app/membership/page.tsx`
- `anmol-frontend/app/not-found.tsx`
- `anmol-frontend/app/orders/[id]/page.tsx`
- `anmol-frontend/app/orders/page.tsx`
- `anmol-frontend/app/page.tsx`
- `anmol-frontend/app/privacy/page.tsx`
- `anmol-frontend/app/product/[slug]/ProductDetailsClient.tsx`
- `anmol-frontend/app/product/[slug]/components/ProductGallery.tsx`
- `anmol-frontend/app/product/[slug]/components/ProductInfo.tsx`
- `anmol-frontend/app/product/[slug]/components/ProductReviews.tsx`
- `anmol-frontend/app/profile/page.tsx`
- `anmol-frontend/app/register/page.tsx`
- `anmol-frontend/app/search/page.tsx`
- `anmol-frontend/app/shipping/page.tsx`
- `anmol-frontend/app/terms/page.tsx`
- `anmol-frontend/app/wishlist/page.tsx`
- `anmol-frontend/components/ChatbotWidget.tsx`
- `anmol-frontend/components/ChatbotWidgetWrapper.tsx`
- `anmol-frontend/components/Footer.tsx`
- `anmol-frontend/components/HeroSlider.tsx`
- `anmol-frontend/components/Navbar.tsx`
- `docs/ARCHITECTURE.md`
- `docs/CHANGELOG.md`
- `docs/IMPLEMENTATION_ROADMAP.md`
- `docs/REDESIGN_PLAN.md`
- `docs/TEST_REPORT.md`
- `scripts/session-contract.cjs`

### New files (28)

- `anmol-admin/app/(admin)/pos/Basket.tsx`
- `anmol-admin/app/(admin)/pos/BillHistory.tsx`
- `anmol-admin/app/(admin)/pos/Catalog.tsx`
- `anmol-admin/app/(admin)/pos/CounterHeader.tsx`
- `anmol-admin/app/(admin)/pos/ParkedBills.tsx`
- `anmol-admin/app/(admin)/pos/ReceiptPreview.tsx`
- `anmol-admin/app/(admin)/pos/RegisterDialog.tsx`
- `anmol-admin/app/(admin)/pos/ShiftReport.tsx`
- `anmol-admin/app/(admin)/pos/Tender.tsx`
- `anmol-admin/app/(admin)/pos/ThermalReceipt.tsx`
- `anmol-admin/app/(admin)/pos/Variants.tsx`
- `anmol-admin/app/(admin)/pos/billing.ts`
- `anmol-admin/app/(admin)/pos/useRegister.ts`
- `anmol-backend/src/routers/pos.spec.ts`
- `anmol-frontend/components/ShopSections.tsx`
- `docs/PAGE_VERIFICATION.md`
- `docs/images/retail/dashboard-375.jpg`
- `docs/images/retail/estimate.jpg`
- `docs/images/retail/home-1440.jpg`
- `docs/images/retail/home-375.jpg`
- `docs/images/retail/home-before-1440.jpg`
- `docs/images/retail/home-before-375.jpg`
- `docs/images/retail/orders-375.jpg`
- `docs/images/retail/product-375.jpg`
- `docs/images/retail/register-1440.jpg`
- `docs/images/retail/register-375.jpg`
- `docs/images/retail/register-before-375.jpg`
- `scripts/register.test.cjs`

## 13 December 2026 · working tree based on d6470f4

### Commerce and inventory

- The admin selling-price preview established that netPrice precedes the percentage discount. Product cards, details, cart hydration, checkout and POS now consume discounted prices. Order requests can carry the displayed total in paise. Stale totals trigger a conflict. Existing product records and historical invoices were not rewritten.
- Order creation reads cart products and variants from primary storage in bulk. COD and POS have conditional stock writes. Online checkout leaves items in Redis until payment and stock allocation succeed. Cart consumption removes purchased quantities and records a per-order marker.
- Razorpay client verification checks capture at the provider. Signed capture webhooks and client verification enter the same database transaction. The transaction locks variants in order, checks every line, records one status event and marks paid exceptions for manual review. A failed allocation leaves all variants untouched.
- Separate gateway references, unique checkout keys, coupon and delivery snapshots, and a pending-fulfillment flag support recovery. Scheduled retries publish invoice, WhatsApp and delivery work through BullMQ. Jobs carry stable IDs. This does not guarantee exactly-once delivery by external providers.
- Two forward migrations restore missing tables, columns, foreign keys and indexes, preserve legacy ItemType records, and support guest contact requests. Review drift on an existing database before deploying.

### Shopping and store operations

- Reworked the homepage hero, announcement, merchandising fetch, navigation, cards, product actions, bag, checkout totals, order exception messaging and contact form. The same form submit control follows the total at all widths. Local favourites share saved product IDs across product pages and listings. The wishlist is specific to one browser profile.
- Collections now initializes infinite scrolling only from a valid first page. Missing data allows a fresh client query with retry, and a keyboard control complements the scroll trigger.
- Removed static product-card ratings and the fixed ₹1 promotional banner. The plan amount is shown only when available. Web chat returns the AI SDK UI message format.
- New staff shell grouping, shared burgundy palette, dashboard shortcuts, completed Razorpay totals, review filter, accessible payment details dialog, server-side order and payment paging, and SQL inventory aggregation. Staff no longer see the admin-only Banners destination.
- Guest and signed-in contact forms create support tickets. Staff can open their email client to reply. Existing chat tickets retain the WhatsApp reply path.

### Identity and build

- Same-origin Next route handlers relay tRPC with separate HttpOnly shopper and staff cookies. Login responses omit the token in the browser. Legacy token storage is removed on client initialization or admin login. Existing users will need to sign in again. OTP verification checks purpose and consumes the code atomically in Redis.
- Next production builds enforce TypeScript checks. The storefront requests fonts at runtime with system fallbacks. The admin Dockerfile uses repository context with a restricted copy list. CI points both web apps at the /trpc path and opts into database tests via TEST_DATABASE_URL.

### Still open

- The shared visual system reaches all routes. Individual redesigns and responsive verification are incomplete for secondary content, account, membership, catalog administration, forecast, campaign and other operational screens. The POS component still needs decomposition.
- The dashboard still consumes full historical lists. List pagination is implemented for dedicated order and payment pages. Performance baselines, production replica lag, deep search profiling and full dependency review remain outstanding.
- Online allocation occurs on capture. There is no timed inventory reservation. Review and refund handling is manual. Checkout keys survive retries within a mounted form, not a full browser restart. Monitoring and reconciliation for long-delayed payments and failed worker jobs remain necessary.
- No new external outreach, live payment, automatic refund, production migration or deployment was performed. Restock campaigns and policy-dependent returns automation were left out.
