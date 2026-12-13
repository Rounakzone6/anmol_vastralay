# Implementation log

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
