# Redesign proposal · Anmol Vastralay

## Brand and interaction

Preserve the burgundy and ivory identity. Let garment photographs show colour, weave and drape. The storefront should feel like browsing a carefully arranged textile shop. Staff screens should make stock, payment and next actions readable at a glance. This proposal is based on source structure and styles. A visual baseline is still required.

| Element | Proposed standard |
|---|---|
| Colour | Ivory #FAF8F5 canvas, white surfaces, ink #21191C, burgundy #85142B actions, #5E0B1D hover. Gold #C59B27 for decorative rules only. Slate #F8FAFC for staff work areas. Use text and icons alongside status colours. |
| Type | Existing Cormorant Garamond for storefront display headings at 36–64px. Plus Jakarta Sans for controls and body at 16px with 24px leading. Admin 14–16px with tabular figures. Verify rupee and multilingual glyphs. |
| Layout | 4px base, 8/12/16/24/32/48/64 spacing. 16px mobile gutters, 24px tablet and 40px desktop. 1280px storefront content width, wider operational tables. Two, three and four product columns as space allows. |
| Controls | 44px minimum primary touch targets, 6–10px corners, visible labels, 2px focus ring, primary burgundy and outlined secondary actions. Lucide icons with accessible names. Use existing image assets and factual product copy. |
| Feedback | Reserve image space with 3:4 product frames. Use matching skeletons, inline field errors, actionable empty states and retryable page errors. Persist order confirmations on screen. Reserve toasts for secondary feedback. |
| Motion | 150–200ms interaction feedback, no automatic motion required for shopping. Respect reduced motion. Dialogs trap focus, close with Escape and restore focus. Keep forms intact on retry. |

## Screen coverage

| Journey | Layout and behaviour |
|---|---|
| Home and navigation | One compact announcement, searchable header, category navigation and a single shoppable hero. Follow with occasion edits, real collections and store details. Keep existing promotional and heritage sections accessible. Prioritize available merchandise. |
| Collections, subcategories and search | Breadcrumb, title, result count, applied filters and sort. Desktop rail and mobile filter drawer. Preserve URL, scroll and selection on back. Show the matched colour, actual selling price and honest availability. Offer spelling recovery and clear filters. |
| Product | Desktop gallery beside title, price, fabric information where available, variant selection and purchase controls. On mobile put a sticky purchase action below selected size and colour. Clearly explain unavailable options. Keep reviews, recommendations and delivery terms reachable. |
| Cart and checkout | Editable line items, address selection, coupon feedback, membership savings and itemized server quote. One primary payment button. Pending, cancelled and failed payment screens offer resume or reconciliation without charging again. |
| Login, registration, profile and membership | Persistent labels, OTP paste and resend timer, Google sign-in, clear account recovery guidance. Organize address book, personal details and security around current tasks. Show membership price, term, expiry and actual savings before purchase. |
| Orders, details and wishlist | Status timeline, receipt, item breakdown and contextual support. Show returns only when operational. Saved items need durable confirmation and out-of-stock behaviour. |
| About, FAQ, contact, guides, city and policy pages | Shared reading layout and breadcrumbs. Verify store claims and policy text. Contact submission must show a confirmed reference or an explicit failure. Preserve metadata and canonical URLs. |
| Chat, 404, loading and errors | Same conversation states on widget and full page. Keep chat clear of checkout controls. Provide human handoff, retry, route recovery and accessible announcements. |
| Admin entry, login and shell | Group Overview, Sales, Catalog, Customers and Settings by permission. Use a collapsible rail and mobile drawer. Keep POS one action away. Explain session expiry. |
| Dashboard, updates and forecast | Date range, sales by channel, stock exceptions and outstanding dispatch work. Link each metric to its filtered records. Explain forecast period, source volume and insufficient history. |
| Product list, new/edit, categories, category detail and banners | Searchable inventory, low-stock filters, bulk-friendly variant grid, image ordering, validation summary and unsaved-change protection. Provide keyboard alternatives to drag actions. |
| Orders, payments, delivery and support | Searchable queues, status history, assigned staff, payment references, outstanding exceptions and next permitted action. Detail panel on wide screens, full page on narrow screens. Confirm consequential actions. |
| Customers, customer detail, staff, membership and WhatsApp | Order and support history, campaign preview and recipient count, explicit staff roles, plan version and session status. Protect personal data in shared counter views. |
| POS | Keep barcode focus, product search and basket visible. Dock tender summary on desktop. Use basket then payment steps on tablets and phones. Offer keyboard workflows, split balance, estimate, clear conflict recovery, reprint and register totals. |

## Product sequence

First restore trust in prices, payment recovery, support and accurate stock. Then improve search-to-product navigation and counter speed. Next consider saved items and opt-in restock alerts for a specific size and colour. A later returns queue depends on approved store policy. AI should draft descriptions from supplied facts, summarize tickets for staff review and suggest in-stock alternatives. Require staff approval for publishing or sending. Defer autonomous purchasing.

Track checkout completion, quoted versus paid amount, payment recovery, search exits, successful support submissions and median counter transaction time. Establish baselines before promising gains. Test 360, 390, 768, 1024 and 1440px, keyboard-only navigation, 200% zoom, screen-reader labels, reduced motion, slow connections and long product names. Aim for WCAG AA contrast and no obscured controls.
