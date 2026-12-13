# Anmol Vastralay

A clothing store with an online storefront and in-store billing that share product variants, inventory, orders and payments. The applications use separate npm installs. Keep the sibling folder layout because the web builds import the tRPC router types from the backend.

## Local setup

Use Node 22 or newer, npm, PostgreSQL 16 or newer and Redis 7. Use a disposable development database and non-production integrations. Install all four packages before building. The AI service is optional for the storefront chat path.

```powershell
foreach ($app in 'anmol-backend','anmol-frontend','anmol-admin','ai-service') {
  Push-Location $app
  npm.cmd ci
  Pop-Location
}
```

Use the backend and AI example environment files as a list of settings. Create local .env files without overwriting existing values. Keep credentials out of version control. Confirm both database URLs point to the same intended development database before migration. DIRECT_DATABASE_URL takes precedence in the Prisma CLI.

| Package | Local settings and responsibilities |
|---|---|
| anmol-backend · 3001 | DATABASE_URL, DIRECT_DATABASE_URL, REDIS_URL, JWT_SECRET, FRONTEND_URL and ADMIN_URL. Optional ADMIN_EMAIL and ADMIN_PASSWORD bootstrap an administrator. Configure email for OTP. Use sandbox keys for Razorpay, cloud media, Google sign-in, Resend and WhatsApp as needed. |
| anmol-frontend · 3000 | NEXT_PUBLIC_API_URL=http://localhost:3001/trpc, NEXT_PUBLIC_BACKEND_URL=http://localhost:3001, NEXT_PUBLIC_SITE_URL=http://localhost:3000. Set NEXT_PUBLIC_RAZORPAY_KEY_ID and NEXT_PUBLIC_GOOGLE_CLIENT_ID for the corresponding flows. |
| anmol-admin · 3002 | NEXT_PUBLIC_API_URL=http://localhost:3001/trpc. INTERNAL_TRPC_URL can override the server target in either web app. |
| ai-service · 3010 | BACKEND_API_URL and GEMINI_API_KEY. Its /chat endpoint is separate from the Nest chat controller. |

```powershell
Set-Location anmol-backend
npm.cmd run prisma:generate
npx.cmd prisma migrate deploy
npm.cmd run start:dev
```

Start each web application with npm.cmd run dev from its directory in separate terminals. Run the same command in ai-service if needed. Check /health/ready on the backend. Seed scripts are optional and write records. Inspect them before use. Root Compose omits the storefront. The admin Dockerfile expects the repository root as build context.

## How the store works

The storefront supports product discovery, variant selection, saved items on the current browser, delivery addresses, membership, checkout, invoices, order history and help requests. Admin includes catalog, billing, orders, payments, customers, delivery, support and reporting. Staff permissions are enforced on the backend. See [architecture](docs/ARCHITECTURE.md) and the [change log](docs/CHANGELOG.md).

- Prices are in INR. netPrice is the amount before the catalog discount. Apply discountPercent once per unit. Compare expected and payable totals in paise.
- Browser calls use same-origin /api/trpc routes. A server-side relay uses separate HttpOnly cookies for staff and shoppers. Existing browser sessions require a new login. Preserve the public origin, protocol and host at the reverse proxy. Use HTTPS in deployment.
- COD and POS decrement stock transactionally. Online payment capture can leave a paid order pending manual review if all stock cannot be allocated. Check Orders → Needs payment review. Reconcile with the provider before refunding or fulfilling. There is no automatic refund.
- Configure payment.captured and payment.failed events at /api/webhooks/razorpay with the matching webhook secret. Never use an order-only notification as proof of payment. The worker retries pending fulfillment every 30 seconds. Monitor failed BullMQ jobs separately.
- Contact requests are stored as tickets. Email replies use the staff member's configured mail application. Web chat uses /api/chat → /chat/message. Enable AI integrations only when their credentials are configured.

## Verification

Run npm.cmd run type-check and npm.cmd run build in each package. Run node --test scripts/session-contract.cjs at the root. In anmol-backend set TEST_DATABASE_URL explicitly to a disposable migrated database for PostgreSQL tests, then run npm.cmd test -- --runInBand. Without TEST_DATABASE_URL the database suites skip. See [test report](docs/TEST_REPORT.md) for the scope and limits of local checks.

## Deployment checklist

1. Back up the database and rehearse the upgrade on an isolated clone. Compare the actual schema with migration history. Environments previously updated with db push may already have tables added in the new migrations. Resolve drift before applying them. The legacy ItemType table and its Product link were retained intentionally.
2. Set production origins, TLS, secret management and trusted proxy configuration. Restrict operational dashboards and metrics to internal users. Check per-client throttling behind the relay. Use separate provider environments and verify webhook delivery.
3. Deploy migrations first, then the API and workers, then both web clients. Validate login, duplicate capture handling, stock allocation, payment review, POS receipts and queue draining. Verify successful builds for the exact release environment.
4. Keep a compatible application rollback and a tested restore path. Preserve captured payment references and outstanding fulfillment flags across rollback. Never reset a populated database.

The [project review](docs/PROJECT_ANALYSIS.md), [audit](docs/TECHNICAL_AUDIT.md), [inventory](docs/SOURCE_INVENTORY.md), [design proposal](docs/REDESIGN_PLAN.md) and [roadmap](docs/IMPLEMENTATION_ROADMAP.md) record the baseline and intended work. Consult the change log for implemented scope.

## License

This project is licensed under the MIT License.
