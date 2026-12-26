# Retail verification · 13 December 2026

**Release decision — hold.** Tests used local builds and a disposable database. The suite covered the real catalogue and in-store transactions. External customer authentication and online settlement still need an authorised test environment. The [route matrix](PAGE_VERIFICATION.md) distinguishes the width check from each workflow.

## Environment and method

The earlier offline build intentionally pointed to a port with no upstream. A later Next launch on 53703 returned EACCES. Browser and server sessions could not reliably reach one another. The successful harness started the QA cluster, API, Next servers and headless Edge together on loopback. The frontend used port 3147, the office used 3148 and the API used 55888. The initial connection problem in the in-app browser itself remains unexplained.

The local integration harness mounted the compiled project tRPC router on Express with actual Prisma, auth, product, category, order, customer and payment services. It used a temporary signing key and test users, bypassing OTP issuance. PostgreSQL 18 ran on 55766. The harness deliberately disconnected Redis, excluded delivery, messaging and payment provider calls, and did not start the full Nest worker graph. It did not validate deployed CORS, rate limits, external sign-in or worker configuration. The single QA product, variant, buyer, sales and category rows were isolated fixtures. The image came from existing shop assets. Production code contains no substitute API or seeded catalogue. Do not publish these QA builds or caches.

## Evidence

| Check | Status | Observed result |
|---|---|---|
| Builds | Passed | Both Next.js apps with webpack and TypeScript, backend Nest with alias resolution and AI TypeScript. |
| Backend Jest | Passed | Eight suites, 28 tests. PostgreSQL enabled, no skipped tests. Redis and selected delivery dependencies simulated by the unit tests. |
| Node tests | Passed | Four tests across scripts/session-contract.cjs and scripts/register.test.cjs. The session tests use a simulated upstream. |
| HTTP catalogue | Passed | A seeded product was returned for the matching category and query. An unmatched query returned zero. Product, subcategory and category pages rendered. |
| Access control | Passed for tested paths | Anonymous bill history returned 401. A customer session returned 403. Staff could read and submit. A local origin mismatch initially blocked legitimate writes and was fixed. |
| HTTP counter | Passed | SKU lookup, estimate, sale, payment records, stock, recent bills and receipt details passed through Next and tRPC. Excess discount, wrong variant, short cash and empty split returned 400. A stale displayed amount returned 409. |
| Totals | Passed | Two ₹2,000 items with a 20% catalogue discount cost ₹3,200. A ₹200 bill discount and 5% GST produced ₹3,150. The database contained ₹2,000 cash and ₹1,150 offline UPI entries. Line prices were recalculated despite a client price of ₹1. These are test records. |
| Browser | Passed for width checks | 46 route templates and the storefront 404 at seven widths, 329 distinct route and width pairs. Edge checked document overflow and body content. The signed-in buyer saw order history and details. Saving a product changed its wishlist state. Staff added a product, increased quantity, generated an estimate, resumed the bill and completed a cash sale. After hydration the mobile menu opened at 375px. The revised estimate displayed UNPAID before the sale. |
| Lint | No known errors | Full admin check returned zero errors and 27 warnings. Storefront and backend files with errors passed targeted rechecks after the full scans. Warnings remain. |
| Redis and providers | Blocked | Cart badge requests returned 500 on signed-in pages without a cart service. Forecast and WhatsApp status returned 500 without their dependencies. A guest 401 on auth.me was expected. The missing-page test intentionally returned 404. |
| Checkout and payments | Partial | Guest view, isolated COD and capture tests ran. No successful real OTP, Redis basket, Razorpay sandbox, callback replay through live endpoints or reconciliation drill. |
| Performance | Partial | Home server request size reduced from 40 to 8 products. Removed several always-rendered promotional sections and the redundant search wrapper. Build timings vary with machine load. No field or controlled before-and-after LCP, CLS, INP or load benchmark. |

The width results combine several runs. The final Edge recheck timed out during Runtime.evaluate after the membership route. Twelve office routes rely on earlier builds as indicated in the matrix. The register, mobile home and membership page completed before the timeout. The disposable PostgreSQL instance was stopped.

## Design review and evidence

The first 375px capture exposed a closed mobile menu over the hero, the chat prompt covering the headline and clipped counter shortcuts. The second review found the assistant above Buy Now, an embedded campaign label, low information density on the dashboard, a broken order link and an estimate rejected for an optional size. Changes address those defects in source. The office tables intentionally scroll within a keyboard-focusable region. There is no claim of a full WCAG audit. Fonts, remote maps and external scripts were unavailable or blocked during isolated visual tests. The widths use desktop Edge emulation, without device touch or screen-reader verification.

The images show local test data. The broken thumbnail in the register baseline came from the temporary fixture. The later runs used a local photo for the same product.

| View | Before | After |
|---|---|---|
| Home, 375px | [Original](images/retail/home-before-375.jpg) | [Revised](images/retail/home-375.jpg) |
| Home, 1440px | [Original](images/retail/home-before-1440.jpg) | [Revised](images/retail/home-1440.jpg) |
| Register, 375px | [Original](images/retail/register-before-375.jpg) | [Revised](images/retail/register-375.jpg) |

Additional views include the [product](images/retail/product-375.jpg), [dashboard](images/retail/dashboard-375.jpg), [orders](images/retail/orders-375.jpg), [desktop register](images/retail/register-1440.jpg) and [estimate](images/retail/estimate.jpg).

## Implementation status

The [change log and file list](CHANGELOG.md) cover this pass. The [design system](REDESIGN_PLAN.md) explains the shared styling. Several admin pages received shared navigation and table improvements only. Product editing, category changes, membership updates, payment recovery, remote assets and physical printing require separate verification.

## Test configuration needed from the shop

Use the backend development environment or a private secret manager. Keep credentials out of messages, Git and browser bundles.

| Dependency | Required values |
|---|---|
| Redis | Set `REDIS_URL` to an empty development instance isolated from real carts and jobs. |
| OTP | Provide a controlled recipient and an isolated mail sink. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_EMAIL` and `SMTP_SECURE` to its settings. Keep `RESEND_API_KEY` unset when testing SMTP. |
| Razorpay | Use test-mode `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` for the test endpoint. No live keys. |
| Shop | Confirm the VPA, invoice address, phone, GSTIN and HSN before rebuilding. See [merchant settings](ARCHITECTURE.md). |

## Reproduction and release gates

1. Use Node 24 with installed dependencies. From the repository root run `node --test scripts/session-contract.cjs scripts/register.test.cjs`. In the backend configure TEST_DATABASE_URL, DATABASE_URL and DIRECT_DATABASE_URL to the same disposable local PostgreSQL database. Apply the project migrations in that database only, then run `npm test -- --runInBand --testTimeout=45000`. Do not point tests at store records.
2. Build the backend and AI service with `npm run build` in their respective directories. Run `npx next build --webpack` in each web app after generating Prisma Client and setting NEXT_PUBLIC_API_URL and INTERNAL_TRPC_URL to the authorised test API including /trpc. Run ESLint in both web apps and `npm run lint:check` in the backend. The temporary browser harness was specific to this machine. The automated tests in the repository are repeatable separately.
3. Configure development-only Redis, a test email sink and Razorpay test credentials and webhook secret. Check OTP registration and expiry, bag quantity and persistence, COD and sandbox authorisation, duplicate callbacks, stock failure, support notifications and queue retry. Use a dedicated WhatsApp test account only if testing delivery. Verify merchant details as described in [architecture](ARCHITECTURE.md).
4. Check a representative multi-category catalogue, large tables, mobile and keyboard navigation, real scanner input, a thermal printer, staff shift handoff, failed payment recovery, privacy and policy copy. Resolve remaining lint findings, review production settings and validate migrations on a sanitised staging copy before considering release.

---


## Historical verification report · 13 December 2026

Local Windows working tree based on d6470f4. Node 24.21.0, PostgreSQL 18.6. No live payment, customer message, external deployment or production database change.

| Check | Result | Scope |
|---|---|---|
| Backend | Passed | Prisma Client generation, TypeScript no-emit, Nest compilation and tsc-alias |
| Storefront | Passed with offline catalog warnings | Next production webpack build with TypeScript enabled. 28 static pages generated. The isolated API URL had no catalog server. Sitemap and catalog reads fell back. Do not deploy this locally generated output. |
| Admin | Passed | Next production webpack build including TypeScript and proxy. 22 static pages generated. |
| AI service | Passed | TypeScript no-emit and npm build |
| PostgreSQL migration replay | Passed | Applied the original 13 migrations in isolation, compared with schema, then applied all 15 to a clean cluster. Prisma migrate status reported up to date. Legacy ItemType data structures intentionally retained. No staging upgrade tested. |
| Backend Jest | Passed on final isolated run | 7 suites, 26 tests, no skips. TEST_DATABASE_URL pointed at disposable PostgreSQL. The combined build and test run previously returned a Prisma error instead of an expected stock conflict. The full rerun and separate two-test stock rerun passed unchanged. Resource contention is plausible but unconfirmed. |
| Browser session contract | Passed | 2 Node tests with real Next handlers and a simulated tRPC upstream. Checked origin, bearer forwarding, token stripping, separate HttpOnly cookies, logout and staff role restriction. |
| Storefront HTTP | Passed with offline catalog | 20 requests across 19 paths returned 200. A first run logged a null page error on Collections despite HTTP success. After correcting the initial data guard and rebuilding, plain and filtered collections rendered without that error. The isolated API was intentionally unreachable. |
| Browser preview | Blocked | The in-app browser timed out on both loopback addresses, including a retry after the successful HTTP checks. No visual or interaction pass is claimed. |
| Admin HTTP | Passed | Built login returned 200. Anonymous dashboard, orders and POS each redirected to /login with 307. |
| Static checks | Passed | git diff --check. No tracked credentials intentionally changed. |

## Coverage

- PostgreSQL tests exercise guarded concurrent inventory updates, duplicate capture, wrong amount, failed event ordering, multi-line shortages, discounted COD with coupon, stale totals, checkout retry, guest ticket deduplication and guest denial at the staff inbox.
- Redis cart reads, worker publication, health ping and provider interactions were simulated or excluded. The database concurrency test exercises the decrement pattern. It does not simulate ten live browser checkouts.
- Earlier failures included an unavailable build-time font host, type errors in the cart and list options, and test framework module loading. The fixes are included. The browser preview initially timed out.

## Release gates

Repeat migrations on a sanitized copy of the deployed schema. Run Redis OTP and cart scripts, callback verification using sandbox credentials, queue retry and manual reconciliation, SMTP and WhatsApp delivery, signed-in browser flows and real catalog sitemap generation. Verify mobile, tablet and desktop layouts, keyboard access and POS scanning. Docker builds, live provider credentials, dependency advisories, full lint, load benchmarks and production monitoring are unverified. Do not infer production readiness from the local test suite.
