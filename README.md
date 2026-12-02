# Beimma

Beimma is a procurement-led agricultural commerce business. Beimma buys produce from approved suppliers, controls its own inventory, and sells to wholesale buyers, distribution customers and retail consumers.

There is no farmer-facing marketplace or supplier self-service portal in this product. Suppliers are managed internally by Beimma staff.

## Business workflow

1. Procurement staff register suppliers and create purchase orders.
2. Produce is delivered to a Beimma receiving point.
3. Staff record goods received, accepted and rejected quantities, quality notes and batch references.
4. Accepted quantities enter Beimma inventory. Rejected quantities are recorded but never become sellable stock.
5. Beimma sets retail and wholesale prices and monitors reorder thresholds.
6. Buyers place orders through the customer storefront. Checkout validates and deducts available stock.
7. Household customers shop through the retail journey and complete normal checkout.\n8. Mama Mboga and small-shop buyers can build a restock basket and send Beimma a bulk-pricing enquiry with shop/contact details, market, requested quantities and fulfilment preference.\n9. Procurement staff review business enquiries in the internal dashboard, update their status and follow up to confirm rates and availability. An enquiry is not an order and does not reserve stock.\n10. Distribution staff prepare, dispatch and deliver confirmed orders; eligible cancellations restore stock with a reversal movement.

## Applications and stack

This is a Bun workspaces + Turborepo monorepo.

- `packages/web`: React + Vite storefront and Hono API, with Drizzle ORM and LibSQL/Turso.
- `packages/mobile`: Expo SDK 54 + React Native + Expo Router customer application.
- `packages/desktop`: Electron shell that loads the web application.

## Operations routes

- `/admin`: existing administration overview, order and product management.
- `/admin/procurement`: internal supplier directory, purchase orders, goods receiving, inventory summary, reorder attention, stock movement history and the Mama Mboga/business enquiry inbox.\n- `/business-quote`: customer-facing form for bulk pricing enquiries from Mama Mboga and small shops.

## Customer journeys\n\n- **Retail / home:** browse produce, add household quantities, review the retail catalogue price and use the standard checkout flow.\n- **Mama Mboga / shop:** switch to business supply mode, build a restock basket and request bulk pricing. Weight-based units allow half-unit increments; piece-based products use whole units.\n- The public catalogue and cart continue to show only published catalogue prices. Internal wholesale purchase costs are never sent to the customer.\n- Bulk enquiries capture the business name, contact, phone, market/town, delivery or collection preference, notes and requested product quantities. The customer receives a reference number.\n- Enquiries are follow-up requests only. They do not reserve stock, confirm a wholesale price, or create an order. Staff must review availability and agree terms before an order is placed.\n- The web shopping-mode preference is saved in browser storage. The Expo app shares the selection between screens for the current app session; persistence across app restarts still needs customer storage/accounts.\n\n## Inventory rules

- New catalogue products start with zero stock.
- Only a verified goods receipt (or a future approved adjustment/return process) increases stock.
- Accepted receipt quantity increases stock; rejected quantity is tracked but excluded.
- Checkout deducts stock inside the order transaction and writes a sale movement.
- Cancellation restores stock only before dispatch. Delivered or out-for-delivery orders require a return workflow.
- Wholesale purchase prices are internal and are excluded from public catalogue and cart responses.

## Local development

Install workspace dependencies at the repository root:

```sh
bun install
```

Run the web workspace:

```sh
cd packages/web
bun run dev
```

Run the Expo app:

```sh
cd packages/mobile
bun run dev
```

## Environment

Application secrets belong in the ignored root `.env` file. The mobile `extra.apiUrl` currently points to an existing preview API and must be replaced with the correct environment URL before a public release.

## Release gates

The branch has CI for web typecheck/build and Expo TypeScript/Expo Doctor. A green CI result is not a substitute for device testing.

Before public deployment:
- Add authenticated sign-in and role-based authorization to admin and procurement endpoints.
- Set up a proper staging database and apply tested migrations there.
- Configure business accounts and approved wholesale pricing rules.
- Add warehouse/location stock, stock transfers, expiry/spoilage and landed-cost allocation.
- Configure and test payments, delivery workflows and production API URLs.
- Validate Android and iOS builds on devices and complete store compliance checks.

Production database settings and the default `main` branch must remain untouched during feature development.


## Customer accounts and registration

The customer sign-up journey asks each new customer to choose one account type:

- **Retail customer:** for household shopping. This account receives the regular retail shopping experience.
- **Mama Mboga / Business:** for market stalls, grocery shops, restaurants, produce retailers and other small businesses. Sign-up captures the business name, business type and market/town.

Customer accounts are stored in the application database. Passwords are hashed with PBKDF2 and session tokens are stored as SHA-256 digests. Business accounts are created with `pending_review` status; this does not grant an approved wholesale price list. The customer's selected account type controls the customer shopping journey, and business quotation requests require a signed-in Mama Mboga account.

The current web sign-in session is stored in browser local storage. The Expo app holds the session in memory for the current app run; native secure persistence must be completed before release. Email verification, password reset, rate limiting, staff review/approval controls and full customer order-history ownership are still release work. Do not expose customer or staff data through public admin/procurement endpoints.
