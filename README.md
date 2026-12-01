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
7. Distribution staff prepare, dispatch and deliver orders; eligible cancellations restore stock with a reversal movement.

## Applications and stack

This is a Bun workspaces + Turborepo monorepo.

- `packages/web`: React + Vite storefront and Hono API, with Drizzle ORM and LibSQL/Turso.
- `packages/mobile`: Expo SDK 54 + React Native + Expo Router customer application.
- `packages/desktop`: Electron shell that loads the web application.

## Operations routes

- `/admin`: existing administration overview, order and product management.
- `/admin/procurement`: internal supplier directory, purchase orders, goods receiving, inventory summary, reorder attention and stock movement history.

## Inventory rules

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
