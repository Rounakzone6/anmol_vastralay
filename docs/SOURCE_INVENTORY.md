# Source inventory

Snapshot of d6470f4. Paths use Git casing. Calls are direct static references in each page file, excluding nested components, aliases and dynamic references. A dash means no direct match. Route groups are omitted from URLs.

## anmol-frontend

| Route | Rendering entry | Direct data references |
|---|---|---|
| /about | Server | — |
| /cart | Client | cart.getCart, membership.getMyMembership, membership.getPlan, cart.updateQuantity, cart.removeFromCart |
| /chatbot | Client | — |
| /checkout | Client | cart.getCart, customer.getAddresses, membership.getMyMembership, membership.getPlan, payment.verifyRazorpayPayment, order.createOrder |
| /collections/[categorySlug]/[subcategorySlug] | Server | category.getBySlug, product.list |
| /collections/[categorySlug] | Server | category.getBySlug, product.list |
| /collections | Server | product.list, category.list |
| /contact | Client | — |
| /faq | Client | — |
| /guides/[slug] | Server | — |
| /guides | Server | — |
| /locations/[city] | Server | — |
| /login | Client | auth.login, auth.verifyOtp, auth.googleAuth |
| /membership | Client | membership.getPlan, membership.getMyMembership, membership.verifyPayment, membership.createOrder |
| /orders/[id] | Client | order.getOrderDetails, order.generateInvoice |
| /orders | Client | order.getOrderHistory, order.generateInvoice |
| / | Server | banner.getBanners, product.list, category.list |
| /privacy | Server | — |
| /product/[slug] | Server | product.getBySlug, review.stats, product.getRecommendations |
| /profile | Client | customer.getProfile |
| /register | Client | auth.register, auth.verifyOtp, auth.googleAuth |
| /search | Server | — |
| /shipping | Server | — |
| /terms | Server | — |
| /wishlist | Server | — |

## anmol-admin

| Route | Rendering entry | Direct data references |
|---|---|---|
| /banners | Client | banner.adminGetBanners, banner.adminSeedBanners, banner.adminUpdateBanner |
| /categories/[id] | Client | category.getById, category.createSubcategory, category.deleteSubcategory |
| /categories | Client | category.list, category.create, category.update, category.delete, category.seedDefaults, category.reorder, category.generateAiDetails |
| /customers/[id] | Client | user.getCustomerDetails |
| /customers | Client | user.sendMarketingCampaign, user.polishMessage, user.getCustomers |
| /dashboard | Client | dashboard.getStats, dashboard.getCategoryInventory, payment.adminGetPayments, order.adminGetOrders |
| /delivery-persons | Client | auth.me, deliveryPerson.getAll, deliveryPerson.create, deliveryPerson.update, deliveryPerson.delete |
| /forecast | Client | dashboard.generateDemandForecast |
| /membership | Client | membership.getPlan, membership.adminGetMembers, membership.adminUpdatePlan |
| /orders | Client | order.adminGetOrders, order.adminUpdateOrderStatus, order.adminGenerateInvoice |
| /payments | Client | payment.adminGetPayments |
| /pos | Client | product.list, category.list, pos.getRegisterSummary, pos.getRecentBills, pos.barcodeLookup, pos.createOrder, pos.customerLookup |
| /products/[id] | Client | product.setActive, product.getById |
| /products/new | Server | — |
| /products | Client | category.list, product.list |
| /settings/whatsapp | Client | whatsapp.adminGetStatus, whatsapp.adminLogout |
| /staff | Client | auth.me, user.getUsers, user.createUser |
| /support | Client | ticket.getTickets, ticket.getTicketDetails, ticket.replyToTicket |
| /updates | Client | dashboard.getUpdates |
| /login | Client | auth.login, auth.verifyOtp |
| / | Server | — |

## Backend procedures

Minimum middleware at declaration. Protected includes any signed-in role. Staff includes admin. Additional ownership and validation rules apply inside handlers.

| Router file | Public | Protected | Staff | Admin |
|---|---|---|---|---|
| auth.router.ts | login, register, verifyOtp, googleAuth | me | — | — |
| banner.router.ts | getBanners | — | — | adminGetBanners, adminSeedBanners, adminCreateBanner, adminUpdateBanner, adminDeleteBanner |
| cart.router.ts | — | getCart, addToCart, updateQuantity, removeFromCart, clearCart | — | — |
| category.router.ts | list, getById, getBySlug | — | create, update, delete, reorder, seedDefaults, createSubcategory, updateSubcategory, deleteSubcategory, generateAiDetails | — |
| customer.router.ts | — | getProfile, updateProfile, uploadProfileImage, removeProfileImage, getAddresses, addAddress, updateAddress, deleteAddress, setDefaultAddress, sendOtp, verifyOtp, changePassword, deleteAccount | — | — |
| dashboard.router.ts | — | — | getUpdates, getCategoryInventory, getStats, generateDemandForecast | — |
| delivery-person.router.ts | — | — | — | create, update, delete, getAll, getAvailable |
| membership.router.ts | getPlan | getMyMembership, createOrder, verifyPayment | — | adminUpdatePlan, adminGetMembers |
| order.router.ts | validateCoupon | createOrder, getOrderHistory, getOrderDetails, generateInvoice | adminGenerateInvoice, adminGetOrders, adminUpdateOrderStatus | — |
| payment.router.ts | — | getPaymentHistory, verifyRazorpayPayment | adminGetPayments | — |
| pos.router.ts | — | — | barcodeLookup, customerLookup, createOrder, getRecentBills, getReceiptDetails, getRegisterSummary | — |
| product.router.ts | list, getSitemapProducts, searchSuggestions, getById, getBySlug, getRecommendations | — | getOutOfStockVariants, create, update, delete, setActive, upsertVariant, deleteVariant, adjustStock, uploadImage, addImage, removeImage, generateAiDetails | — |
| review.router.ts | listByProduct, stats | add | — | — |
| ticket.router.ts | — | — | getTickets, getTicketDetails, replyToTicket | — |
| user.router.ts | — | — | getUsers, getCustomers, getUserById, getCustomerDetails | createUser, sendMarketingCampaign, polishMessage |
| whatsapp.router.ts | — | — | — | adminGetStatus, adminLogout |

106 procedure declarations. See anmol-backend/src/routers/index.ts for mounted names.

## Schema cross-check

Literal table creation in the tracked Prisma migration chain. This comparison does not validate column types, subsequent renames, constraints or any deployed database.

| Prisma model | CREATE TABLE found | Declared secondary indexes |
|---|---|
| DeliveryPerson | Missing | status, updatedAt |
| User | Yes | role, createdAt |
| OtpCode | Yes | userId, type, verified, createdAt · target, code, verified |
| Category | Yes | isActive, sortOrder |
| Subcategory | Yes | categoryId, isActive |
| Product | Yes | isActive, updatedAt · categoryId, isActive, updatedAt · subcategoryId, isActive, updatedAt · kind, isActive, updatedAt |
| ProductImage | Yes | productId, sortOrder |
| ProductVariant | Yes | stockQty, updatedAt |
| Address | Yes | userId, isDefault, createdAt |
| Cart | Yes | — |
| CartItem | Yes | — |
| Order | Yes | userId, createdAt · status, createdAt |
| OrderStatusHistory | Yes | orderId, createdAt |
| OrderItem | Yes | orderId · productId |
| ReturnRequest | Missing | orderId · status, createdAt |
| Payment | Yes | userId, createdAt · orderId · status, createdAt |
| Banner | Yes | isActive, placement, createdAt |
| SiteVisit | Yes | — |
| ProductInteraction | Yes | productId, action · userId, createdAt · sessionId, createdAt |
| Review | Yes | productId, createdAt |
| WhatsappSession | Missing | — |
| SupportTicket | Missing | userId, status, createdAt |
| TicketMessage | Missing | ticketId, createdAt |
| MembershipPlan | Missing | — |
| UserMembership | Missing | userId, status, endDate |
