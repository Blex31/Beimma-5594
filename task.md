# Beimma App Build Progress

## Product direction

Beimma is an agricultural procurement, wholesale, distribution and retail business. Beimma purchases produce from suppliers, owns/controls stock and sells to business buyers and consumers.

There is no farmer-facing platform or supplier self-service portal. Supplier records are internal procurement data managed by Beimma staff.

## Implemented on feature branch

- [x] Existing web storefront and Expo mobile customer app retained.
- [x] Beimma name and brand direction applied across the web storefront/delivery screens and the full Expo customer ordering flow.
- [x] Internal supplier directory.
- [x] Purchase orders with product lines, quantity, purchase cost, expected delivery and transport cost.
- [x] Goods receipts with receiver, accepted/rejected quantity, batch reference and rejection reason.
- [x] Rejected quantities are recorded but are not added to available inventory.
- [x] Inventory summary, low-stock attention and recent movement history.
- [x] Web admin product form captures retail price, wholesale price and reorder level.
- [x] Newly created catalogue products explicitly start with zero stock.
- [x] Cart validates available stock.
- [x] Checkout deducts stock in the order transaction and records a sale movement.
- [x] Eligible pre-dispatch cancellation restores stock and records a reversal.
- [x] Public product and cart payloads omit internal wholesale prices.
- [x] Purchase order screen supports multiple product lines.
- [x] Expo app config uses available image assets and valid iOS bundle identifier.
- [x] Expo dependencies aligned to SDK 54 and native peer dependencies added.
- [x] CI added for web typecheck/build and Expo TypeScript/Expo Doctor.
- [x] Retail and Mama Mboga shopping-mode selector on web and Expo customer home.
- [x] Web shopping preference saved in browser storage; Expo selection shared across screens for the current app session.
- [x] Customer catalogue and cart messaging change by shopping mode.
- [x] Weight-based products use 0.5 kg/litre quantity steps; piece-based products use whole units.
- [x] Mama Mboga restock basket can be submitted as a bulk pricing enquiry with business name, contact, phone, market/town, fulfilment preference and notes.
- [x] Enquiries are stored with product/quantity snapshots and a reference number; submitting an enquiry does not reserve stock or lock a price.
- [x] Procurement dashboard includes a business-enquiry inbox with pending/contacted/quoted/closed statuses.
- [x] Generic hard-coded promo banners replaced with distinct household retail and Mama Mboga entry cards.

## Verified checks

- [x] Web workspace typecheck and production build passed in GitHub Actions.
- [x] Expo TypeScript check passed in GitHub Actions.
- [x] Expo Doctor passed in GitHub Actions after dependency, config and workspace install corrections.
- [x] Previous full CI after procurement, customer quote API, retail/Mama Mboga home and cart changes passed (run 46760130185, commit 063d810).
- [ ] Android/iOS EAS preview builds.
- [ ] Real-device testing.

## Priority work remaining

1. **Security and access:** sign-in, sessions and role-based authorization for admin and procurement APIs. These endpoints are not safe to expose publicly until secured.
2. **Warehouse operations:** locations, stock by warehouse, transfers, dispatch allocation and returns.
3. **Quality and costing:** grading, expiry, spoilage/wastage, batch traceability and landed-cost allocation.
4. **Wholesale customer accounts:** approval workflow, minimum order quantities, customer-specific price lists, quotations and credit/invoice handling.
5. **Distribution:** delivery zones, route planning, proof of delivery and delivery-cost tracking.
6. **Payments:** Kenya payment integration and verified payment state.
7. **USSD ordering:** a separate low-bandwidth customer channel using the same catalogue, pricing and stock rules.
8. **Mobile experience:** apply the full Beimma design system to all Expo screens, test on Android/iOS devices and configure EAS project ownership.
9. **Release:** staging migrations, environment variables, domains, production deployment and store submission.

## Release safeguards

- Keep the default `main` branch and production database untouched during development.
- Do not deploy admin/procurement routes or the business-enquiry inbox to a public environment before adding authentication and authorization; quote requests contain customer contact details.
- Do not claim the mobile app is store-ready until EAS builds and device checks pass.
- Replace the current preview API URL in the Expo config before any public release.\n- A Mama Mboga quote enquiry is not an accepted order: stock is not reserved, wholesale rates are not exposed, and prices/fulfilment remain subject to staff confirmation.


## Customer account registration milestone

- [x] Add distinct Retail and Mama Mboga / Business account types.
- [x] Capture customer name, email, phone and password at registration.
- [x] Capture shop name, business type and market/town for Mama Mboga sign-up.
- [x] Store account type and business review status in the database.
- [x] Add password hashing, token-based sign-in, current-user and sign-out endpoints.
- [x] Connect web sign-up, sign-in, account profile and account-type-aware home navigation.
- [x] Connect mobile sign-up/sign-in and show the account type in the customer profile.
- [x] Require a signed-in Mama Mboga account before submitting a business quote request.
- [ ] Add secure native session persistence for Android/iOS.
- [ ] Add email/phone verification, password reset and authentication rate limiting.
- [ ] Add staff-authenticated business account review and approval controls.
- [ ] Associate checkout orders and saved addresses with authenticated customer IDs.
- [ ] Add tests for registration, login, role enforcement and expired sessions.
- [ ] Verify Android/iOS builds and test registration on real devices.

Customer account sign-up is not a public-release-ready auth system until the remaining security, staff approval, device persistence and end-to-end checks above are complete.
