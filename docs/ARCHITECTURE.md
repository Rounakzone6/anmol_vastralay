# Current and proposed architecture

## Counter and catalogue changes after 1d28bce

The POS page composes Catalog, Basket, Tender, CounterHeader, Variants, ParkedBills, BillHistory, ShiftReport, ReceiptPreview and ThermalReceipt. RegisterDialog wraps browser-native modal focus and dismissal. useRegister owns search, barcode lookup, queueing a sale, customer selection, held bills, shortcuts and the receipt snapshot. billing.ts contains pure display totals and tender validation. The server computes authoritative pricing and performs the stock decrement in the sale transaction. Reprints reconstruct the pre-discount subtotal from stored line prices and quantities. GST is the residual of the recorded total after subtracting the discounted subtotal. Historical cash tendered and change are unavailable on reprints. An estimate preserves the active basket.

Both relays compare POST origins before forwarding. A loopback request must match the actual loopback host and port even if Next normalises its internal URL. Staff authorization remains in the backend. Public category calls exclude inactive records. The slug response now carries active subcategories. Category cache keys were versioned for this change.

### Merchant configuration

Only publish a confirmed merchant VPA in NEXT_PUBLIC_STORE_UPI. Without it the cashier uses an external terminal and verifies settlement manually. Configure NEXT_PUBLIC_STORE_ADDRESS and NEXT_PUBLIC_STORE_GSTIN in the admin build. Mirror receipt details in backend STORE_ADDRESS, STORE_GSTIN, STORE_PHONE and STORE_HSN as applicable. Public variables contain no secrets. Build the web apps again after changing public variables. Validate the final invoice with the shop before use. Provider secrets belong only in service environment configuration.

### Known constraints

Held carts still use local browser storage. Use a managed register profile, clear abandoned bills, and define data retention and shift handoff before sharing devices. Printed receipts are not an accounting export. A disconnected Redis client in QA exercised the existing invoice-number fallback. Sequence continuity after a Redis outage remains a release concern. Card, UPI and split entries record cashier confirmation and do not prove external settlement.

## Implemented changes since the baseline

Browser requests now use the same-origin Next /api/trpc/[procedure] handlers. Each relay checks mutation origins, reads an app-specific HttpOnly cookie and supplies the Nest bearer header. The relay strips tokens from login responses. Public server rendering still uses the configured public tRPC base. The /api/chat handler forwards the shopper session and emits typed UI stream parts.

Order creation now stores the unique attempt key, discount and delivery amounts. COD writes a pending-fulfillment flag in the order transaction. Razorpay callbacks converge in PaymentService.capture. It records the provider identity and amount, locks the order and selected variants, and either allocates the entire basket or records an exception for staff. Successful allocation sets the same fulfillment flag. FulfillmentService retries pending records every 30 seconds and publishes jobs with stable identifiers. This is an order-level retry mechanism. A separate event ledger and automatic refunds are not implemented.

Staff order and payment screens use 25 rows plus one lookahead row. Inventory reporting aggregates in PostgreSQL. The legacy unpaged response is still used for dashboard compatibility. Guest contact requests use ticket.contact with a unique request ID and an optional user relation. Saved items are device-local.

## Baseline runtime at d6470f4

```mermaid
flowchart TD
  Shop["Next storefront · 3000"] -->|tRPC| API["Nest API · 3001"]
  Admin["Next admin and POS · 3002"] -->|tRPC| API
  Shop -->|"/api/chat"| Chat["Nest chat controller"]
  Chat --> Bot["Chatbot service"]
  AI["Separate assistant · 3010"] -->|Backend adapter| API
  API --> DB["Prisma and PostgreSQL"]
  API --> Redis["Redis carts, OTP and jobs"]
  Redis --> Worker["BullMQ notification processor"]
  API --> RP["Razorpay"]
  RP -->|Webhook| API
  Worker --> Notify["Email and WhatsApp"]
```

Ports are local defaults. Root Compose leaves the storefront commented out. The Prisma service accepts replica URLs and otherwise can open another pool against the primary. A second pool does not establish replication. Health, live, ready and metrics handlers are registered in main.ts. CI provisions PostgreSQL and Redis for the backend job. Separate web jobs install backend dependencies for type generation.

## Baseline write paths

| Path | Current behaviour |
|---|---|
| COD | Redis cart → primary stock precheck → transaction creates order, lines, history and pending payment with guarded stock decrements → cart clear → processing event and notification queue. A failed guarded decrement throws. |
| Razorpay | Creates pending records → gateway order outside transaction → stores gateway reference → clears cart. Client verification and payment webhook can each complete payment and attempt inventory changes. The webhook also dispatches delivery work. |
| Counter | Staff procedure → database price lookup and tender checks → estimate response or customer resolution and transaction → delivered POS order, payment rows and guarded decrement → receipt. |
| Delivery | Processing event invokes conditional driver and order claims. Unavailable assignments can enter the notifications queue. Terminal events release assignments. |
| Reads | Server fetch helper revalidates after 300 seconds. Browser queries use tRPC batching. Product listing uses offset pagination and count. Bloom checks can avoid some searches. Inventory and payment decisions need current authoritative data. |

## Original proposed incremental changes

Keep Nest, tRPC, Next, PostgreSQL and Redis. Preserve procedure names and translate existing payloads at the router boundary. Start with services inside the current backend.

1. **Pricing** — a quote service reads current products and variants in bulk. Return explicit list price, discount, unit selling price, coupon, delivery and payable total in paise. Confirm business meaning of netPrice before migrating stored data. Persist the breakdown for receipts. POS overrides remain explicit and auditable.
2. **Order commands** — move POS writes and payment transitions behind typed services. Validate product and variant pairing, quantity, availability and delivery data. Use a durable unique checkout attempt per user. Replayed requests return the original outcome.
3. **Payment reconciliation** — retain separate gateway order and payment references. Record authorization and capture independently. Route client and webhook signals through the same transition logic. A signature alone is insufficient evidence of capture. Reserve stock with an expiry or record a paid exception when allocation fails. Never discard a captured payment. Route exceptions to staff for reconciliation.
4. **Reliable effects** — persist one event per committed transition in the same transaction. A worker publishes to BullMQ with deterministic job IDs and retry tracking. Issue invoices, send messages and assign delivery after commit. Release only the purchased cart lines, preserving later edits.
5. **Read models** — separate dashboard summaries from detailed lists. Require pagination, bounded date windows and deterministic sorting. Keep browse caching separate from stock validation. Measure query plans before adding indexes. Avoid sharding until measured load warrants it.
6. **Web clients** — keep independent UI shells. Reuse typed response adapters, formatters and visual tokens. Use server components for stable public content and client components for interactions. Establish one tested chat response contract before routing additional tools.

## Release controls

Use additive migrations, backfill checks and compatibility reads before any removal. Test upgrades against a disposable prior schema. Keep the prior application version compatible during rollout. Track payment mismatches, paid orders awaiting stock, queue age, duplicate effects and checkout errors by correlation ID. Exclude tokens, contact details and message content from logs. No deployment is included in this proposal.
