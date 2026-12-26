# Implementation roadmap and progress

## Retail continuation · 13 December 2026

Working from commit 1d28bce. Use the [page inventory](PAGE_VERIFICATION.md) and [latest evidence](TEST_REPORT.md) for current status. Older sections below describe the first implementation pass.

| Work | Status | Evidence |
|---|---|---|
| Preserve earlier implementation | Passed | Clean tree on arrival. Original archive and 1d28bce archive present. Git refs remain read-only. |
| Retail counter split | Implemented | Page composition, register hook, pure calculations, receipt and dialog components |
| Database checks | Passed locally | Separate PostgreSQL instance and 28 backend tests |
| Design and accessibility | In progress | Product, help, account, office, counter and responsive navigation changes |
| Browser and live API coverage | In progress | 329 width checks passed. Local Next, tRPC and PostgreSQL verified selected flows. Five routes have dependency failures. |
| Payment and messaging sandbox | Blocked | Provider sandbox and isolated Redis required |
| Release | Blocked | See verification report. No deployment requested. |

**Approved for implementation.** See [the change log](CHANGELOG.md) and [verification results](TEST_REPORT.md) for current scope. No release is authorized.

## Decisions before work

- Approval received for the plan. Restock outreach, returns policy and autonomous transactions remain outside this change.
- Admin pricing and backend checkout both treat netPrice as the amount before discount. No historical prices were rewritten.
- Proposed operational default is to hold paid stock exceptions for manual resolution. Automatic refunds and changes to returns policy require separate business approval.

## Delivery tracker

Stages 1–6 are partially implemented. Stage 7 includes browser-local saved items only. Stages 8–9 are in progress. Audit references point to [the technical audit](TECHNICAL_AUDIT.md). Each stage should include its own tests before merging. Stage 8 verifies the integrated result.

### 1 · Critical fixes and security controls

**Scope** — audit 01–08 and 10. Start a separate Git branch at the approved baseline. Reproduce the schema gap on disposable PostgreSQL and Redis. Establish clean builds, add forward migrations, lock down role and session expectations, reconcile prices and unify purchase transitions.

**Dependencies and risk** — needs price semantics, synthetic stock, gateway fixtures and an existing-schema comparison. Preserve pending transactions, old API fields and previous session compatibility. Do not reset a live database.

**Accept when** — fresh and upgrade paths match the intended schema. Discounted checkout agrees with the invoice. Ten competing purchases for three units allocate at most three. Duplicate and out-of-order signals produce one fulfillment per captured order. Failed payment is recoverable. Paid exceptions are visible and never dispatched. Auth tests cover all roles.

### 2 · Code quality and architecture

**Scope** — audit 03, 05, 13, 16 and 18. Extract typed quote, stock, payment, POS and notification services. Introduce consistent domain errors and correlation IDs. Preserve tRPC names and reshape responses through compatibility adapters.

**Dependencies and risk** — stage 1 regression fixtures. Moving transaction boundaries can duplicate side effects. Move one command at a time with replay tests.

**Accept when** — both clients type-check, old request fixtures still work, direct and webhook paths share transitions, and worker replay produces no duplicate receipt or dispatch.

### 3 · Design system

**Scope** — both global styles, layouts, shared controls, typography, table patterns, form messages, notifications, dialogs and loaders. Document tokens and interaction examples from [the design plan](REDESIGN_PLAN.md).

**Dependencies and risk** — capture existing layouts before edits and read installed Next guides. Avoid broad CSS overrides that change POS density or third-party controls.

**Accept when** — representative product card, checkout form, admin table and POS tender work at mobile, tablet and desktop widths with visible focus, contrast checks and reduced motion.

### 4 · Storefront and operations redesign

**Scope** — migrate all routes in [the inventory](SOURCE_INVENTORY.md). Work in slices covering discovery and product, checkout and orders, identity and content, admin operations, then POS. Include error boundaries, loading routes, navigation and empty states.

**Dependencies and risk** — stages 1–3. Risks include broken deep links, SEO changes, interrupted checkout and lost scanner focus. Preserve URLs and compare against baseline journeys.

**Accept when** — all 46 page entries are accounted for, key flows work by keyboard and touch, metadata remains correct, denied destinations are handled and cashier estimates, split tender and reprints remain functional.

### 5 · Backend and database optimization

**Scope** — audit 14, 15 and 17. Batch lookup work, paginate orders and payments, bound analytics reads, reduce duplicate home calls, measure cache invalidation and review SQL plans.

**Dependencies and risk** — use realistic synthetic data and baseline metrics. Watch stale reads, missing results, index write cost and replica lag. Keep authoritative stock checks on primary.

**Accept when** — stock prefetch no longer scales one round trip per item, staff pages have stable limits and sorting, search recall matches direct queries and before/after timings and payloads are reported.

### 6 · Existing feature improvements

**Scope** — audit 09, 12 and 13. Align menu permissions, wire contact to a verified support destination, show payment recovery and delivery exceptions, verify chat transport and improve invoice clarity.

**Dependencies and risk** — confirm support ownership, duplicate submission handling and privacy expectations. Preserve anonymous contact where supported. Avoid showing a success state for an unconfirmed write.

**Accept when** — staff see permitted destinations, one contact request reaches the intended queue, failure preserves input, widget and full chat handle valid and failed replies, and order totals reconcile with receipts.

### 7 · Individually approved features

**Scope** — A. persistent saved items, B. opt-in variant restock alerts, C. returns and replacement queue, D. assisted support summaries. Recommended first addition is A, given existing heart controls. None is assumed approved.

**Dependencies and risk** — define guest merge and deletion rules for A, consent and unsubscribe for B, inventory and financial policy for C, and redaction and review for D.

**Accept when** — each selected feature has fixtures and a rollback switch. Saved items persist across sessions, alerts deduplicate, return quantities reconcile and AI drafts require human review, as applicable.

### 8 · Integrated testing and QA

**Scope** — all packages, GitHub Actions, Docker and browser tests. Run builds, lint, types, Jest, integration and browser suites in isolated environments. Cover COD, captured and failed Razorpay, membership expiry, counter races, dispatch retry, invoices, uploads, search, support, logout and provider outages.

**Dependencies and risk** — require disposable infrastructure and sandbox providers or explicit test doubles. Label simulated results. Avoid external sends and production data. Distinguish skipped tests from passes.

**Accept when** — report commands, versions, fixtures, failures, responsive screenshots, accessibility findings and measured performance. No unresolved critical defects. Explicitly record remaining unverified integrations.

### 9 · Documentation and release preparation

**Scope** — update README, package setup guides and architecture. Add docs/CHANGELOG.md and docs/TEST_REPORT.md covering only actual changes and executions. Include environment variable names, service ports, migrations, monitoring, backup and rollback steps.

**Dependencies and risk** — requires stage 8 evidence. Check instructions from a clean checkout and redact all secrets. Keep previous app and schema compatibility until rollback has been rehearsed.

**Accept when** — a clean setup succeeds from the written instructions, owner can trace payment exceptions, release notes identify residual risk and rollback has been tested in isolation. Production deployment remains separately gated.
