# Technical audit · pre-implementation

For remediation status, see [the change log](CHANGELOG.md). The evidence below refers to the original commit d6470f4.

Critical means a release blocker involving money or fulfillment. High indicates a material operational or customer risk. Medium covers reliability, maintainability and experience. Low covers cleanup. Effort is relative, from S for a localized change to L for coordinated work across services or data. Evidence is static. Effects describe expected outcomes, not measured gains.

## Release blockers

| ID and priority | Evidence and consequence | Recommendation and expected impact | Effort |
|---|---|---|---|
| 01 Critical | services/payment.service.ts 88–145 and controllers/webhook.controller.ts 128–245 progress orders even when a guarded stock update affects zero rows. Both paths can log and continue. A paid order can lack inventory. | Reserve stock with expiry and add a paid exception state for late capture. Allocate all lines together. Block dispatch until allocated. Prevent unfulfillable confirmations. | L |
| 02 Critical | ProductCard.tsx 33–38, cart/page.tsx 72, checkout/page.tsx 164–184 use netPrice. order.service.ts 18–22 and 83–87 apply discountPercent. pos.router.ts 215 uses netPrice with separate discounts. Customer and cashier totals can differ. | Confirm whether netPrice already includes the discount. Serve one quote, persist line adjustments and document counter exceptions. Make the displayed and charged totals match. | L |
| 03 Critical | payment.service.ts and webhook.controller.ts separately complete orders. Client verification sends invoice email. Webhook processing depends on a pending order and emits assignment inside its transaction. Client-first processing can skip dispatch. Duplicate calls can repeat mail. | Record gateway events durably, reconcile capture once, emit after commit and deduplicate effects. Test both arrival orders and delayed authorization. | L |

**Example for 02** — with netPrice ₹2,000, discountPercent 20, no coupon and free delivery, the current checkout subtotal formula yields ₹2,000 and the order service yields ₹1,600. This is a calculation from source. No actual transaction was performed.

## Reliability and access controls

| ID and priority | Evidence and consequence | Recommendation and expected impact | Effort |
|---|---|---|---|
| 04 High | prisma/schema.prisma vs 13 tracked migration SQL files. Seven current models lack matching CREATE TABLE statements. The query-index migration also references itemTypeId, absent from the current Product model. Fresh environments cannot be assumed equivalent. | Compare a clean migration replay against the schema and sanitized existing schema. Add forward migrations after review. Verify both paths without resetting existing databases. | L |
| 05 High | order.service.ts 45–60 and 240–253 caches optional idempotency results for five minutes after work and clears the cart before online payment is confirmed. checkout/page.tsx 176–180 omits the key. A retry can lose the basket or duplicate work. | Persist an attempt ID before gateway calls, resume pending payment, and reconcile only purchased quantities. Recover abandoned payment without duplicate orders. | L |
| 06 High | docker-compose.yml sets admin build context to anmol-admin. Its Dockerfile builds inside that context while package.json needs ../anmol-backend/prisma/schema.prisma. CI web jobs pass a bare API origin where providers expect /trpc. | Build from repository context with explicit copies and secret exclusions. Normalize the API URL and smoke-test both clients against a clean backend. Make builds reproducible. | M |
| 07 High | security-and-pricing.spec.ts 50–78 reimplements a price formula and compares it with a helper. It does not render the actual checkout. Five backend specs are tracked. CI omits standalone AI and has no browser journey job. | Exercise production pricing, real router calls and browser totals. Add sandbox payment sequences, POS races, AI contract checks and web lint. Catch cross-layer regressions. | L |
| 08 High | app/providers.tsx and admin lib/auth.ts use browser-readable token storage. Admin also copies the token to a JS cookie and persisted state. proxy.ts checks cookie presence for navigation. Multiple copies complicate expiry and logout. | Consolidate session management. Plan same-origin HttpOnly secure cookies with origin and CSRF checks for mutations, coordinated logout and server role enforcement. Test old clients during transition. | L |
| 09 Medium | admin-shell.tsx exposes Banners to staff while banner.router.ts management is admin-only. A visible destination can lead to denied calls. | Reuse a role-aware navigation map. Keep API enforcement and test deep links. Reduce dead ends. | S |
| 10 Medium | auth.service.ts 168–170 and 296–303 maintains both purpose-specific and legacy OTP keys. Parallel formats complicate expiry and verification. | Measure legacy use, retire fallback after a compatibility window and test atomic single use, expiry and lockout. Simplify verification. | M |
| 11 Medium | OrderStatus includes RETURNED and REPLACED. UpdateOrderStatusSchema omits both and no returns router is mounted. ReturnRequest exists only as partial workflow evidence. | Agree eligibility and stock, refund and replacement rules before exposing a return action. Preserve historical states. | L |

## Product quality and efficiency

| ID and priority | Evidence and consequence | Recommendation and expected impact | Effort |
|---|---|---|---|
| 12 High | contact/page.tsx 82 prevents submission without sending. ProductCard.tsx 54–57 toggles local state while wishlist/page.tsx says coming soon. Users can believe work has been saved. | Connect contact to a confirmed support write with retry and receipt. Persist favourites with approval. Until then label availability honestly. | M |
| 13 Medium | ChatbotWidget uses DefaultChatTransport. app/api/chat/route.ts manually writes a v1 text stream while ai-service returns a UI message stream. Compatibility needs runtime proof. | Test the installed client against the actual route, including failure and signed-in context. Choose one adapter and keep order actions disabled pending approval. | M |
| 14 Medium | order.service.ts 68–80 awaits one primary lookup per variant. adminGetOrders and adminGetPayments return unbounded lists. dashboard.router.ts loads nested inventory. | Batch selected IDs, paginate staff views and aggregate counts in SQL. Measure query count and p95 latency with realistic fixtures. Reduce round trips and payload growth. | M |
| 15 Medium | app/page.tsx 26–29 fetches overlapping product samples. lib/server-data.ts maps failed reads to null and caches public data for 300 seconds. An outage can resemble an empty catalog. | Derive the smaller list if ordering agrees. Distinguish empty, stale and unavailable. Invalidate on catalog writes and recheck stock at purchase. | M |
| 16 Medium | Admin POS page spans about 1,560 lines and pos.router.ts about 670. Tender calculations, UI state and persistence are difficult to test independently. | Extract scanner, basket, tender, receipt and reconciliation logic behind existing APIs. Reduce regression scope. | M |
| 17 Medium | product.queries.ts uses case-insensitive contains, counts and offsets. Existing category and status indexes do not prove substring query efficiency. | Benchmark common searches and compare Bloom results with direct queries after edits. Consider trigram indexes only if plans warrant them. Preserve search recall. | M |
| 18 Low | README retry timing differs from notification-queue.service.ts. Two knowledgeBase.json files, multiple AI paths and several loaders need ownership checks. | Trace consumers before consolidating. Publish one configuration matrix and review bundle reports. Prevent stale operational advice and accidental deletions. | S |

## Validation still required

Helmet, rate limiting, Zod, role middleware, bcrypt, JWT checks and signed payment handling are present. Their presence is not a security certification. Verify input bounds, resource ownership, session expiry, safe HTML rendering, cookie protections, webhook validation, log redaction and access to operational dashboards in an isolated environment. Review all four lockfiles against current advisory data before release. No dependency advisory scan, active security testing, bundle measurements, live database inspection, accessibility testing or performance benchmark was conducted. No specific dependency or exploit claim is made.
