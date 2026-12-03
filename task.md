# Beimma — implementation and release checklist

## Product direction

Beimma is a Kenya-focused household and business grocery e-commerce platform with integrated procurement, wholesale, distribution and local fulfilment. It buys from approved suppliers, controls stock and serves individual households, market traders, retailers, shops, food-service operators and institutions. Suppliers remain internal procurement records; this is not a farmer-facing marketplace.

### Brand consistency
- [x] Restore one authoritative Beimma palette: teal #38A3A5, deep teal #23676A, soft teal #E6F2EF, cream #F5F5DC and warm yellow #FFDA63.
- [x] Remove legacy green primary tokens from the design guide and align key mobile browsing, price-filter, comparison and promotional controls to the brand palette.
- [ ] Complete visual QA of all web and native screens, including product details, cart, checkout, order tracking, account, meal planner and staff workspace.

## Merged foundation on main

- [x] Procurement and inventory foundation merged in PR #1.
- [x] Customer registration foundation merged in PR #2.
- [x] Expo workspace dependency/CI correction merged in PR #3.
- [x] Main branch protected from the current feature work; current customer and fulfilment changes remain in PR #4.

## Implemented on feature branch — PR #4

### Customer identity and pricing
- [x] Top-level Individual / Household and Business / Organisation accounts.
- [x] Organisation categories include market trader/Mama Mboga, grocery and retail shop, hotel, restaurant, school, hospital, caterer, NGO/office and other.
- [x] Legal-form capture and optional relevant external identifier capture.
- [x] Server-generated Beimma Business ID.
- [x] Existing Mama Mboga records migrate to market-trader organisations.
- [x] External business identifiers stored separately from Beimma's ID.
- [x] Encrypt submitted external identifiers at rest with AES-256-GCM; refuse plaintext storage when the encryption key is not configured.
- [x] Re-encrypt legacy plaintext business identifiers during startup when the deployment encryption key is available.
- [x] Mask identifiers by default in staff account lists; owner/admin reveal is explicit and audited.
- [x] Organisation owner membership record created.
- [x] Staff can mark submitted BRS/KRA/TRA/institutional identifiers verified or rejected.
- [x] Organisations with submitted identifiers cannot be approved until each submitted identifier is verified.
- [x] Organisation approval workflow in staff dashboard.
- [x] Wholesale access is a separate staff-controlled entitlement.
- [x] Server applies trade pricing only to approved organisations whose wholesale entitlement is enabled.
- [x] Bulk quotation access is available to organisation accounts rather than only the old Mama Mboga category.

### Authentication, ownership and staff protection
- [x] Customer registration, login, current-user and logout API.
- [x] PBKDF2 password hashing and hashed session token storage.
- [x] SecureStore persistence for native customer sessions.
- [x] Native app restores customer session before opening authenticated screens.
- [x] Customer login has an initial in-memory rate limit (5 attempts/email and 25/IP per 15 minutes).
- [x] Orders are created against the authenticated customer; body-supplied customer IDs are not trusted.
- [x] Order lists and order details are scoped to the authenticated customer.
- [x] Saved addresses are scoped to the authenticated customer.
- [x] Native API sends customer Bearer tokens and uses a persisted per-install cart session.
- [x] Mobile logout attempts server-side session revocation before clearing local secure storage.
- [x] Add staff account, 12-hour staff session and staff audit-log tables.
- [x] Add one-time environment bootstrap for the first owner; no default password or public staff registration.
- [x] Add named staff email/password sign-in, rate limiting, session validation and server-side logout revocation.
- [x] Enforce owner, admin, procurement, fulfilment and viewer roles across staff API groups.
- [x] Add owner-only staff account creation, role assignment, activation/deactivation and recent audit-log UI.
- [x] Record staff sign-ins/logouts, staff account changes, identifier verification, organisation approvals, wholesale entitlement changes, product changes, pickup-point changes and order status/collection handovers.
- [x] Record supplier creation, purchase-order creation, goods-receipt quantities and rider availability changes in the audit log.
- [x] Validate rider location updates for latitude/longitude/heading bounds; the Rider View shares actual browser coordinates only after explicit user permission.
- [x] Restrict the staff order list to owner/admin/fulfilment roles; business quote contacts remain owner/admin/procurement only.
- [x] Demo seed API requires both staff auth and explicit demo-seed environment flag.
- [x] New database startup creates category scaffolding only; it no longer seeds fake products, prices, sample riders or sample addresses.

### Household meal planner
- [x] Kenyan recipe catalogue and ingredient quantities per person.
- [x] Seven-day lunch and dinner calendar on web and native mobile.
- [x] Skip meals and set household servings.
- [x] Save meal plans by customer and week.
- [x] Combine duplicate ingredients across selected recipes.
- [x] Match ingredients to Beimma catalogue products and current stock.
- [x] Show unavailable/low-stock/not-listed ingredients and possible alternatives.
- [x] Web planner lets the customer select matched products/substitutes before adding eligible items to cart.
- [x] Native planner can add available matching products to cart.
- [x] Native planner lets households select an in-stock matching product or same-unit substitute per ingredient.
- [x] Convert known measured pack sizes between ingredient quantities and catalogue sale units (e.g. recipe kg to 500 g packs; recipe litres to 500 ml packs).
- [x] Add Bun regression tests for measured pack conversion and delivery/pickup order-state transitions.
- [ ] Add explicit catalogue conversion metadata for non-standard packs and operational units (e.g. tray-to-piece, bunch weights); no guessed conversions are applied.
- [ ] Allow customers to mark pantry items they already have.
- [ ] Review recipes, portion assumptions and household preferences with Beimma.

### AI cooking and shopping assistant — web/mobile implementation complete; provider and release verification pending
- [x] Restore the legacy **recipe suggestions from cart** API: authenticated request, 1–3 validated recipes, numeric ingredient quantities and server-derived in-basket/additional status.
- [x] Restore the **smart shopping-list generator** API: 1–30 days, servings, preferences, dietary restrictions, customer-supplied allergies, optional KES budget and pantry items.
- [x] Add **Suggest my week** API using only the existing Kenyan recipe IDs; the returned plan is not saved automatically.
- [x] Keep Gemini calls on the server through authenticated Hono endpoints; add server-only GEMINI_API_KEY and configurable GEMINI_MODEL.
- [x] Validate AI JSON against Zod schemas, apply per-customer in-memory rate limits, timeouts and graceful provider-error responses.
- [x] Match generated ingredients against the live catalogue, current stock, published customer price, supported sale units and deterministic measured-pack conversions; flag missing or incompatible matches.
- [x] Build the customer-facing AI Kitchen screens for web and Expo mobile, including editable week suggestions and clear product-selection controls.
- [x] Let customers review and explicitly select matched products before adding them to the cart; AI never silently creates products, claims stock or submits orders.
- [x] Accept dietary preferences and customer-supplied allergy/avoidance notes, apply a conservative common-ingredient name check, and clearly state this is not an allergen-safety guarantee.
- [x] Add unit tests for catalogue-name matching, common avoidance checks and false-positive protection for maize flour versus gluten.
- [ ] Add API integration tests for cart payload validation, recipe output validation, provider failure and cart-add revalidation.
- [ ] Replace in-memory AI rate limits with durable per-customer controls before public launch.
- [x] Use the earlier Beimma PWA archive as the functional reference for the two legacy AI flows. Its /ai page was a placeholder, so the current experience is being rebuilt in this app rather than copied from the old UI.

### Local pickup and order fulfilment
- [x] Pickup point schema and staff create/edit/activate/deactivate API.
- [x] Staff pickup-point management tab.
- [x] Public active pickup-point directory and collection-slot availability endpoint.
- [x] Slot availability uses Kenya local date validation and per-slot capacity.
- [x] Checkout supports home delivery or local pickup on web and mobile.
- [x] Pickup checkout requires a selected active location, future date and available slot.
- [x] Pickup capacity rechecked during order creation.
- [x] Database trigger is the final guard against concurrent pickup-slot overbooking.
- [x] Staff cannot reduce future slot capacity below the busiest already-booked slot.
- [x] Collection code generated for pickup orders.
- [x] Staff order status transitions include Ready for collection.
- [x] Staff confirm collection with the customer's code.
- [x] Customer tracking shows real order status, pickup address/date/slot and collection code only when ready.
- [x] Removed demo "simulate next status", fictional rider and simulated map from customer tracking.
- [ ] Add real pickup point addresses, contacts, operating hours and capacity; none have been invented or preloaded.
- [ ] Add dedicated slot reservation/locking records for robust concurrent booking.
- [ ] Add collection-ready SMS/push/email and staff handover audit record.
- [ ] Configure real delivery zones, scheduling and pricing (current delivery fee is a fixed KES 50).

### Checkout and payments
- [x] Authenticated order creation and saved-address ownership check.
- [x] Web checkout loads and creates only the signed-in customer’s saved addresses.
- [x] Native checkout passes its persisted cart-session ID and uses account-owned delivery addresses.
- [x] Web and native meal planners use calculated sale-unit quantities when adding measured packs to the cart.
- [x] Server-side stock validation and conditional stock decrement are performed in the order transaction to prevent overselling.
- [x] Promo-code usage is claimed atomically with the order so concurrent checkouts cannot exceed the configured use limit.
- [x] Order status transitions use a conditional update to prevent duplicate cancellation/restocking from simultaneous staff actions.
- [x] Promo-code use limits are claimed atomically with the order transaction to prevent concurrent checkouts exceeding the limit.
- [x] Delivery vs pickup fulfilment persisted on the order.
- [x] Pickup orders do not incur the delivery fee or rider assignment.
- [x] Cash on delivery remains available as a fallback on web and mobile.
- [x] Add an environment-gated M-Pesa/Daraja STK Push API and checkout option for web and Expo.
- [x] Create payment transaction records before requesting an STK prompt; request acceptance alone does not mark an order paid.
- [x] Add a customer-initiated STK Query endpoint with throttling and matching stored checkout/merchant request IDs.
- [x] Keep ambiguous STK request timeouts in manual review rather than reverting to COD and risking a second payment.
- [x] Allow STK Query and a verified late callback to reconcile review-state transactions when provider request IDs were saved.
- [x] Corroborate callback results through authenticated STK Query before applying them; verify amount, phone number and receipt metadata.
- [x] Secure the callback endpoint with a high-entropy secret path segment and do not store raw callback payloads.
- [x] Mask M-Pesa phone numbers in customer-facing payment status responses.
- [x] Add payment status/receipt display and a check-status action to web and mobile order tracking.
- [x] Allow customers to retry failed STK prompts while preventing concurrent active requests for the same order.
- [x] Add owner/admin payment review queue; manual resolution requires a verified receipt for paid decisions and a reconciliation note.
- [x] Make manual payment resolution and its staff audit log atomic.
- [x] Audit manual payment reconciliation actions.
- [ ] Configure real Daraja sandbox credentials, shortcode, passkey and a public HTTPS callback URL.
- [ ] Run end-to-end sandbox tests for successful payment, cancellation, timeout, duplicate callbacks, STK Query, mismatched amount/phone and manual review.
- [ ] Configure production Daraja credentials and perform production readiness review.
- [ ] Implement COD handover/collection payment marking and reconciliation.
- [ ] Implement refunds, reversals and dispute workflows.
- [ ] Implement settlement reports and formal downloadable payment receipts.

### Environment and release safety
- [x] Remove the hard-coded mobile preview API URL; use EXPO_PUBLIC_API_URL.
- [x] Add environment placeholders to .env.example.
- [x] Add one-time bootstrap owner environment placeholders and demo-seed safety flag.
- [x] Disable automatic insertion of fake demo products/prices/riders/addresses on new database startup.
- [ ] Set and securely back up BEIMMA_IDENTIFIER_ENCRYPTION_KEY in each staging/production environment before migrating legacy identifier values.
- [ ] Verify legacy identifier encryption on a disposable staging database copy before production rollout.
- [ ] Configure staging database, deploy-time secrets and production API URL.
- [ ] Run database initialisation/migrations on a disposable staging copy and verify legacy data migration.
- [ ] Add staff MFA, password reset and email invitation flow; staff users are currently created by an owner using a temporary password.
- [ ] Add email/phone verification, password reset and abuse-resistant durable rate limiting.
- [ ] Add staff member invites and business organisation multi-user management.
- [x] Add Bun regression tests for M-Pesa phone normalization, Nairobi timestamp formatting, amount validation, environment selection, masked phones and STK Query identity/result matching.
- [ ] Extend tests to customer/staff auth, role enforcement, ownership, pricing, inventory, purchase-receipt concurrency, pickup capacity and payment reconciliation.
- [ ] Build Android and iOS previews and test on physical devices.
- [ ] Configure production domain, monitoring, backups and production deployment.

## CI verification

The latest CI result must be confirmed against the current PR #4 head before merging. Required jobs:
- Web typecheck and production build.
- Expo TypeScript and Expo Doctor.

A green CI result does not substitute for staging migration, secret configuration or real-device testing.

## Later operational/product phases

- [ ] Warehouse/collection locations and stock-by-location.
- [ ] Stock transfers and dispatch allocation.
- [ ] Expiry, batch/lot traceability, quality grading and spoilage.
- [ ] Returns, write-offs and replacement workflows.
- [ ] Landed-cost allocation and supplier performance reporting.
- [ ] Recurring wholesale procurement and customer-specific price lists.
- [ ] Credit terms, invoicing and organisation member roles.
- [ ] USSD ordering using the same prices, stock and order lifecycle (**deferred; excluded from the current product and release milestone**).
- [ ] Nutrition/allergen data, dietary preferences and verified recipe content.
- [ ] Pantry check and reusable household meal plans.

## Release rule

PR #4 is a feature branch, not production. Do not merge or deploy until the staging DB migration, secrets, verified real catalogue/pickup data, payment design and device validation are complete. Keep production database credentials and main unchanged during this feature development.
