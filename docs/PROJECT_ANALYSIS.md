# Anmol Vastralay · project analysis

13 December 2026 · main at d6470f4 · pre-implementation review

This snapshot describes the original code. See [the implementation log](CHANGELOG.md) and [test report](TEST_REPORT.md) for subsequent changes.

Anmol Vastralay connects online shopping with a physical clothing counter. The October project document locates the store in Gopalganj, Bihar. The home metadata emphasizes bridal and ethnic wear. The catalog also supports standard garments. A shared stock count is the central business constraint. A shopper and a cashier can both be interested in the last unit of the same colour and size.

**Recommendation** — establish reliable prices, inventory and payment recovery before refreshing the purchase screens. Keep the current stack. Make one vertical slice from a discounted product to an invoice the initial acceptance test.

## Review map

| Area | Analysis | Next evidence needed |
|---|---|---|
| [Source inventory](SOURCE_INVENTORY.md) | 25 storefront and 21 admin page entries, 16 tRPC routers, 106 procedures and 25 Prisma models | Exercise routes with guest, customer, staff and admin sessions |
| [Architecture](ARCHITECTURE.md) | Application boundaries, transaction paths and proposed services | Verify isolated database, Redis and worker behaviour |
| [Technical audit](TECHNICAL_AUDIT.md) | Priorities, evidence, remedies and expected effects | Reproduce failure cases in test fixtures |
| [Redesign](REDESIGN_PLAN.md) | Screen groups, interactions and acceptance standards | Review with real inventory and responsive screenshots |
| [Roadmap](IMPLEMENTATION_ROADMAP.md) | Nine work stages and approval gate | Approval before implementation |

## Workspace and ownership

Four independently installed npm packages have separate lockfiles. TypeScript is used across the applications. The frontend and admin import the backend router type directly. Their builds also generate Prisma from the sibling backend schema. Treat backend changes as potentially affecting both clients.

| Location | Responsibility and main dependencies |
|---|---|
| anmol-frontend | Next.js 16 App Router, React 19, Tailwind, tRPC React Query, Zustand, Google OAuth, Vercel Analytics, Lucide, Sonner and AI SDK. Components hold navigation, product cards, promotional sections, chat and themed loaders. lib contains SEO, location, auth and server fetch helpers. |
| anmol-admin | Next.js 16, React 19, Tailwind, tRPC, Zustand, Recharts, dnd-kit, QR rendering and Framer Motion. Shared shell, page header, UI controls, image uploads, product form sections, formatting and debounce helpers. Includes legacy Pages Router support files. |
| anmol-backend | NestJS 11 and Express, tRPC 11, Zod, Prisma 7 with PostgreSQL, ioredis, BullMQ, Nest scheduling and events. src/models holds request schemas. Prisma defines storage. Routers use services or Prisma directly. Controllers handle external HTTP integrations. |
| ai-service | Separate Node HTTP service using AI SDK, Google and a backend API adapter. Git tracks lowercase ai-service. Local directory is displayed as AI-service on Windows. |
| Operations | Root Compose, backend Compose, Dockerfiles, Nginx, PM2 configuration, Vercel settings and GitHub Actions. Backend docs discuss caching, replication, scalability, observability and product APIs. Configuration files establish intent only. |
| Documentation and tooling | Root README, package guides, October project overview and three images, Prisma migrations and seeds, Bloom benchmark and verification scripts. Generated output and installed dependencies are excluded from source counts. |

The latest commits added Docker setup, error handling, seeds, auth and webhook work. Earlier commits include POS, search indexing, SEO, email and chatbot work. Several generations of documentation coexist. For example, the README describes five-second dispatch delay, while notification-queue.service.ts configures a 15-second initial delay and exponential backoff starting at ten seconds. The October readiness claim needs fresh evidence.

## Customer journey

1. Home requests hero banners, categories and two product lists. It groups a sample into category sections. Collections include category and subcategory routes. Search combines suggestions and product results. Product detail separates gallery, product information, reviews and recommendations. Guides, city pages, metadata, sitemap and robots support discovery.
2. Password sign-in compares a bcrypt hash then initiates email OTP. Registration also uses OTP. Redis holds short-lived codes and attempt counters. Google sign-in verifies an ID token separately. JWT identity enters tRPC through the bearer header. Profile tabs cover personal details, addresses and account security.
3. Signed-in customers add a product and optional variant to Redis. CartService hydrates product details from PostgreSQL. Checkout combines address, coupon, membership, delivery fee and COD or Razorpay. Orders expose history, details, status events and invoices. Membership has its own plan, payment verification and expiry path.
4. The storefront includes About, contact, FAQ, policy pages, chat, reviews and wishlist. The contact submit handler stops at preventDefault. Wishlist shows a coming-soon page and card hearts only change local state. These are incomplete flows.
5. The web chat widget and chat page target /api/chat. The Next handler forwards messages to Nest /chat/message, where the chatbot uses Gemini and can look up an owned order or create a support ticket. The standalone assistant defines additional tools including COD creation. Its availability to storefront customers was not established.

## Operations and permissions

- Public procedures cover login and registration, category and product discovery, reviews, active banners, plan lookup and coupon validation.
- Protected procedures require a signed-in identity. Customer profile, addresses, cart, order history, billing, membership and review writes fall here. Ownership still depends on each handler.
- Staff and admins share catalog editing, stock adjustment, dashboard and forecast, customer lookup, orders, payments, tickets and POS. The counter supports barcode lookup, estimates, customer lookup, cash, offline UPI, cards, split tender, receipts and register totals.
- Admin-only procedures include user creation, campaign sending and polishing, banner management, delivery personnel, membership administration and WhatsApp session management. The navigation and procedure matrix should agree.
- DeliveryPerson is an operational record with availability and assigned orders. UserRole contains CUSTOMER, STAFF and ADMIN. There is no separate driver login role in that enum.

## Data and integration boundaries

| Domain | Relationships and lifecycle |
|---|---|
| Customer | User links to Address, orders, payments, reviews, interactions, tickets and UserMembership. OtpCode and SQL Cart/CartItem exist in the schema alongside active Redis login and cart logic. Check all consumers before retiring tables. |
| Catalog | Category has subcategories and products. Product holds kind, prices, metadata and extra saya settings. ProductImage is ordered. ProductVariant stores SKU and stock with a product, colour and size key constraint. Review is unique per product and user. |
| Commerce | Order has a source, status, address snapshot, item prices, payments, status history, invoice references and optional delivery person. ReturnRequest links original and replacement lines. Its presence alone does not establish a usable returns workflow. |
| Engagement | Banner, SiteVisit and ProductInteraction support merchandising and measurement. SupportTicket has messages. WhatsappSession stores session state. MembershipPlan sets price, duration and delivery charge. UserMembership and user expiry fields both represent entitlement. |

Razorpay handles online payments. PDFKit and Cloudinary support invoices. Resend webhook handling exists in Next and Nest. WhatsApp has webhook and web-session code. Scheduled jobs cover abandoned carts and retargeting. Admin AI code uses Gemini and Groq for tasks including catalog copy, campaign text and forecasting. Provider credentials, successful delivery, live model availability, traffic and revenue are unverified.

## Scope and confidence

This is a static review of tracked code, configuration, documentation and history. Page and procedure counts are source inventories. Critical paths were traced selectively. No claim is made that every branch, third-party dependency, UI state or deployed environment was verified. No private environment values were needed. README revisions, implementation changelog and executed test report belong to the approved delivery stage.
