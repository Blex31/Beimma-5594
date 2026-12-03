# Beimma

Beimma is a Kenya-focused produce procurement, wholesale, distribution and household grocery platform. Beimma buys from approved suppliers, controls its own inventory and supplies households, traders, businesses and institutions.

The platform is designed around local Kenyan buying and fulfilment. Supplier records are managed internally by Beimma staff; there is no farmer self-service marketplace in this product.

## Customer journeys

### Individual and household customers
- Browse the Beimma grocery catalogue and buy for the household.
- Save delivery addresses and view only their own order history.
- Plan seven days of lunch and dinner using local Kenyan meal ideas.
- Open AI Kitchen to suggest recipes from the basket, create a smart shopping list and generate an editable lunch/dinner week draft.
- Save the meal plan for a selected week and household serving count.
- Generate combined grocery quantities from selected recipes.
- Match ingredients against Beimma catalogue products and current stock.
- Review available alternatives and add selected products to the cart.
- Choose home delivery or collection from an active Beimma pickup point.

### Business and organisation customers
One organisation account supports market traders and Mama Mboga, grocery shops, supermarkets, hotels, restaurants, schools, hospitals, caterers, offices, NGOs and other institutions.

Registration captures the organisation category, legal form, location and an optional relevant external identifier. Beimma generates an internal Business ID. External identifiers are stored separately and are not automatically verified. Informal traders can be reviewed manually.

Business registration identifiers are encrypted at rest using AES-256-GCM. Set `BEIMMA_IDENTIFIER_ENCRYPTION_KEY` to a base64-encoded 32-byte key generated with `openssl rand -base64 32`. Keep the key in the server's secret environment only; use the same key across all API instances and back it up securely. Without this key, registration still works when the optional external identifier is left blank, but Beimma will refuse to store a supplied identifier in plaintext. On startup with the key configured, legacy plaintext identifier rows are re-encrypted. Staff see masked values by default; revealing an identifier requires an owner/admin session and creates an audit entry. Configure and back up the key before deploying the migration; losing or changing it without a planned key-rotation process will make encrypted identifiers unreadable.

Business approval and wholesale pricing are separate decisions:
- New organisation accounts start pending review.
- Staff must verify any registration/licence identifiers the organisation submitted before approving it.
- Staff must approve the organisation before it is eligible for trade pricing.
- Staff must separately enable wholesale pricing.
- Eligible product, cart and order prices are calculated on the server. Customer responses do not expose the internal wholesale-price field.

Multiple authorised users can be represented in the organisation membership schema, but invitation and member-management screens are not yet implemented.

## Procurement and inventory

- Internal supplier directory.
- Purchase orders with product lines and expected delivery information.
- Goods receiving with accepted/rejected quantities, quality notes and batch references.
- Rejected quantities are not added to available stock.
- Inventory summary, reorder attention and stock movement history.
- New products start with zero stock.
- Checkout validates stock and deducts it in the order transaction.
- Eligible pre-dispatch cancellations restore stock with a reversal movement.

Warehouse transfers, expiry/spoilage management, full returns, landed-cost allocation and advanced batch traceability remain future operational work.

## Local fulfilment

Customers can choose home delivery or a Beimma pickup point.

Pickup points are managed by staff and include county, town, local area, address, contact details, instructions and capacity per collection slot. The customer-facing API lists active points and their available slots. Checkout rechecks pickup-point status and slot capacity at order creation, then creates a collection code. The order can be moved to "Ready for collection"; staff confirm handover by entering the customer's code.

No real pickup addresses are preloaded. Beimma staff must add verified collection locations and set capacity before customers can place collection orders.

The current collection slots are 09:00–11:00, 11:00–13:00, 13:00–15:00 and 15:00–17:00. The current order API checks the selected slot again at checkout, but a dedicated reservation/locking table is still recommended before high-concurrency production use.

## Payments and notifications

Cash on delivery is always available. An environment-gated M-Pesa/Daraja STK Push flow is implemented on web and mobile, including STK Query status checks and customer-visible receipt/status screens. M-Pesa is advertised only when the server has a complete Daraja configuration; it remains unavailable in this repository environment because real credentials and a public callback URL have not been supplied.

The payment flow creates a transaction record before sending the STK prompt. A request acceptance does not mean the order is paid. A successful result must be corroborated by an authenticated server-to-server STK Query response matching the stored checkout and merchant request IDs. Callback metadata is additionally checked against the stored amount, phone number and receipt number before the order is marked paid. The callback endpoint uses a high-entropy secret path and is independently queried with Daraja; the callback itself is not treated as cryptographically signed.

If the provider result cannot be reconciled automatically, the payment enters a manual-review queue for owner/admin staff. Manual confirmation requires a receipt number and a reconciliation note and is recorded atomically in the staff audit log. If an STK request times out after it may have reached Safaricom, the order is not silently returned to COD; it is held for review to reduce the risk of a duplicate customer payment. If the request IDs were captured, the customer or a later callback can still reconcile it through STK Query. Customers can check a pending payment with STK Query and retry a failed prompt. Phone numbers are masked in customer status responses and raw callback payloads are not stored.

To configure Daraja, set MPESA_ENVIRONMENT to sandbox or production and provide MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, MPESA_SHORTCODE, MPESA_PASSKEY, MPESA_TRANSACTION_TYPE, MPESA_CALLBACK_URL and a random MPESA_CALLBACK_SECRET of at least 32 characters. MPESA_CALLBACK_URL must be a public HTTPS API callback base ending in /api/payments/callback; the server appends the secret path segment. Keep credentials server-side only. Start with Safaricom sandbox credentials and a reachable HTTPS callback endpoint before considering production credentials.

No Daraja credentials are included in the repository and no live STK Push, STK Query or callback has been tested against Safaricom yet. Refunds, reversals, COD handover reconciliation, settlement reports and formal customer payment receipts remain release work.

Email/phone verification, password reset, OTPs and customer notifications (including pickup-ready SMS/push) require configured delivery providers and are not implemented yet.

## Applications and stack

This is a Bun workspaces + Turborepo monorepo.

- packages/web: React + Vite storefront and Hono API, Drizzle ORM and LibSQL/Turso.
- packages/mobile: Expo SDK 54 + React Native + Expo Router customer application.
- packages/desktop: Electron shell that loads the web application.

Important customer/API routes include:
- /signup and /login: customer registration and login.
- /meal-planner: weekly lunch/dinner planner.
- /ai-kitchen: AI Kitchen on web and Expo mobile.
- /ai-kitchen: AI cooking assistant (cart-based recipe suggestions, smart grocery lists and editable weekly meal suggestions) when Gemini is configured.
- /business-quote: business bulk-pricing enquiry.
- /admin: staff email/password sign-in and role-aware operations dashboard.
- /admin/procurement: internal supplier, purchase order and inventory workflow.

API feature groups include /api/auth, /api/orders, /api/addresses, /api/meal-planner, /api/ai-cooking, /api/pickup-points, /api/admin, /api/procurement, /api/riders and /api/seed.

## Local development

Install dependencies from the repository root with bun install.

Run the web workspace with bun run dev from packages/web.

Run the Expo app with bun run dev from packages/mobile.

## Environment configuration

Copy .env.example to .env for local development and configure values for the environment you are actually using.

Required operational values:
- DATABASE_URL: LibSQL/Turso URL (or file:local.db for a local database).
- DATABASE_AUTH_TOKEN: database token when required by the database provider.
- BEIMMA_BOOTSTRAP_ADMIN_NAME, BEIMMA_BOOTSTRAP_ADMIN_EMAIL and BEIMMA_BOOTSTRAP_ADMIN_PASSWORD: one-time initial owner provisioning values. The password must be at least 14 characters.
- EXPO_PUBLIC_API_URL: base URL of the API environment the Expo app should call.
- WEBSITE_URL: deployed website origin where applicable.
- GEMINI_API_KEY: server-only Google Gemini API key; never expose it to browser or Expo public environment variables.
- GEMINI_MODEL: optional server-side model override (defaults to gemini-3.8-flash).

The native app reads EXPO_PUBLIC_API_URL; the previous hard-coded preview URL has been removed. Set this variable in the Expo build/runtime environment before device builds.

Staff access uses named database accounts and 12-hour sessions. Roles are owner, admin, procurement, fulfilment and viewer. The owner can create staff accounts, assign roles, activate/deactivate users and inspect the latest 100 audit events. Admin, procurement, rider, pickup, seed and order-status APIs enforce role-specific access; sensitive changes write staff audit records. Procurement receiving rechecks outstanding quantities inside its transaction to prevent concurrent over-receipt. Rider View writes only browser-provided coordinates after explicit location permission; there is no simulated GPS feed.

On the first API start, the application creates an owner only when there are no staff accounts and all three BEIMMA_BOOTSTRAP_ADMIN_* values are configured. After confirming that owner can sign in, remove those bootstrap values from the deployment environment. Do not leave the bootstrap password configured for ongoing runtime use. Staff self-registration is disabled. Staff password reset, MFA and invitation email delivery still need implementation.

### Demo data

A new database receives category records only. Startup does not create fake product prices, demo stock, sample riders or placeholder customer addresses.

The explicit /api/seed endpoint creates demo data only when an owner or administrator is signed in and BEIMMA_ALLOW_DEMO_SEED=true. Set that flag only for a disposable development database. Keep it false in staging and production.

## Verification and release gates

GitHub Actions checks:
- Web TypeScript check and production build.
- Bun unit tests for pack-size conversion and order transition rules.
- Expo TypeScript check and Expo Doctor.

A passing CI run is not the same as a production release. Before launch:
1. Set up an isolated staging database and run the additive schema initialisation/migration checks against a backup or disposable copy.
2. Provision the initial owner through one-time bootstrap variables, remove those variables after first sign-in, and test the named staff roles and audit trail.
3. Add real Kenyan pickup locations, contact numbers, opening days and slot capacities.
4. Configure Daraja sandbox credentials and a public HTTPS callback, complete end-to-end STK Push/STK Query/callback tests, then separately obtain production credentials. Implement refunds, reversals and settlement reconciliation.
5. Configure SMS/email/push providers for verification, password reset and order notifications.
6. Verify catalogue items, prices, units, supplier availability and stock counts with Beimma's real operations data.
7. Build Android/iOS preview applications and test registration, shopping, checkout, collection and order tracking on real devices.
8. Configure production domains/API URLs, monitoring, backups and deployment secrets.

Do not merge or deploy the current feature branch to production until staging migrations, security setup, provider configuration and real-device checks have been completed.


## AI cooking assistant

Beimma's AI cooking endpoints are served by the same authenticated API used by web and mobile:
- `POST /api/ai-cooking/recipes-for-cart`: suggests up to three recipes from catalogue product IDs and quantities supplied by the signed-in customer.
- `POST /api/ai-cooking/smart-shopping-list`: generates a Kenyan-oriented grocery list for 1–30 days with household servings, preferences, pantry items, dietary restrictions, optional allergy notes and a KES budget guide.
- `POST /api/ai-cooking/suggest-week`: proposes lunch and dinner for each day of the week using only Beimma's existing Kenyan recipe catalogue. The API does not save the plan.

The API validates model responses and resolves suggested ingredients against Beimma's live product catalogue, sale units, stock and the signed-in customer's applicable retail or approved wholesale price. It does not invent catalogue products or stock. Unknown unit conversions are flagged rather than guessed. Customers must select product matches and confirm additions. Customer-supplied avoidance notes are checked against common ingredient names, but this is not a complete allergen database or an allergen-free guarantee. AI suggestions are estimates, not medical advice.

Configure `GEMINI_API_KEY` as a server secret. The default model is `gemini-3.8-flash`; use `GEMINI_MODEL` to override it server-side. Without the key, the AI endpoints return a clear unavailable response while the normal catalogue and meal planner continue to work. Rate limiting is currently in-memory per API process and must be replaced with durable shared rate limiting before a multi-instance public launch. The web and Expo AI Kitchen screens are implemented. Live-provider testing, endpoint integration tests and deployment of the server secret remain release work.
