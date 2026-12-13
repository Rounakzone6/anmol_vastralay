# Verification report · 13 December 2026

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
