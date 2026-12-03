import { drizzle } from "drizzle-orm/libsql";
import { and, eq } from "drizzle-orm";
import { encryptIdentifier, isEncryptedIdentifier, isIdentifierEncryptionConfigured } from "../lib/data-protection";
import { createClient } from "@libsql/client";
import * as schema from "./schema";

export const client = createClient({
  url: process.env.DATABASE_URL || "file:local.db",
  authToken: process.env.DATABASE_AUTH_TOKEN,
});

export const db = drizzle(client, { schema });

const TABLE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT '🛒',
    color TEXT NOT NULL DEFAULT '#16a34a',
    created_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL,
    original_price REAL,
    image TEXT NOT NULL DEFAULT '',
    category_id INTEGER REFERENCES categories(id),
    unit TEXT NOT NULL DEFAULT 'kg',
    stock REAL NOT NULL DEFAULT 0,
    wholesale_price REAL,
    retail_price REAL,
    reorder_level REAL NOT NULL DEFAULT 0,
    is_featured INTEGER DEFAULT 0,
    is_flash_sale INTEGER DEFAULT 0,
    is_best_seller INTEGER DEFAULT 0,
    rating REAL DEFAULT 4.5,
    review_count INTEGER DEFAULT 0,
    created_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS addresses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL DEFAULT 'guest',
    label TEXT NOT NULL DEFAULT 'Home',
    street TEXT NOT NULL,
    city TEXT NOT NULL,
    area TEXT,
    instructions TEXT,
    lat REAL DEFAULT -1.2921,
    lng REAL DEFAULT 36.8219,
    is_default INTEGER DEFAULT 0,
    created_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS promo_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    discount_type TEXT NOT NULL DEFAULT 'percent',
    discount_value REAL NOT NULL,
    min_order REAL DEFAULT 0,
    max_uses INTEGER DEFAULT 100,
    used_count INTEGER DEFAULT 0,
    expires_at INTEGER,
    is_active INTEGER DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS riders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    avatar TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'offline',
    vehicle_type TEXT DEFAULT 'bike',
    vehicle_plate TEXT,
    rating REAL DEFAULT 4.8,
    total_deliveries INTEGER DEFAULT 0,
    created_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS pickup_points (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, county TEXT NOT NULL, town TEXT NOT NULL,
    area TEXT, address TEXT NOT NULL, phone TEXT, instructions TEXT,
    capacity_per_slot INTEGER NOT NULL DEFAULT 20, is_active INTEGER NOT NULL DEFAULT 1, created_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL DEFAULT 'guest',
    status TEXT NOT NULL DEFAULT 'pending',
    fulfilment_type TEXT NOT NULL DEFAULT 'delivery', pickup_point_id INTEGER REFERENCES pickup_points(id),
    pickup_date TEXT, pickup_slot TEXT, collection_code TEXT,
    payment_method TEXT NOT NULL DEFAULT 'cash_on_delivery', payment_status TEXT NOT NULL DEFAULT 'pending',
    total REAL NOT NULL,
    subtotal REAL NOT NULL,
    delivery_fee REAL NOT NULL DEFAULT 50,
    discount REAL DEFAULT 0,
    promo_code TEXT,
    address_id INTEGER REFERENCES addresses(id),
    address_snapshot TEXT,
    scheduled_for INTEGER,
    estimated_delivery INTEGER,
    notes TEXT,
    rider_id INTEGER REFERENCES riders(id),
    created_at INTEGER,
    updated_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS payment_transactions (
    id TEXT PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    provider TEXT NOT NULL DEFAULT 'mpesa',
    amount INTEGER NOT NULL,
    phone_number TEXT NOT NULL,
    merchant_request_id TEXT,
    checkout_request_id TEXT UNIQUE,
    status TEXT NOT NULL DEFAULT 'initiating',
    mpesa_receipt_number TEXT,
    result_code TEXT,
    result_description TEXT,
    created_at INTEGER,
    updated_at INTEGER,
    paid_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER REFERENCES orders(id),
    product_id INTEGER REFERENCES products(id),
    product_snapshot TEXT,
    quantity REAL NOT NULL,
    price REAL NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS cart_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    product_id INTEGER REFERENCES products(id),
    quantity REAL NOT NULL DEFAULT 1,
    created_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS rider_locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rider_id INTEGER REFERENCES riders(id),
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    heading REAL DEFAULT 0,
    updated_at INTEGER
  )`,

  `CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, contact_person TEXT,
    phone TEXT NOT NULL, email TEXT, location TEXT, supplier_type TEXT NOT NULL DEFAULT 'producer',
    payment_terms TEXT DEFAULT 'cash_on_delivery', notes TEXT, status TEXT NOT NULL DEFAULT 'active', created_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS purchase_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT, po_number TEXT NOT NULL UNIQUE,
    supplier_id INTEGER NOT NULL REFERENCES suppliers(id), status TEXT NOT NULL DEFAULT 'ordered',
    expected_delivery INTEGER, subtotal REAL NOT NULL DEFAULT 0, transport_cost REAL NOT NULL DEFAULT 0,
    other_costs REAL NOT NULL DEFAULT 0, total_cost REAL NOT NULL DEFAULT 0, notes TEXT, created_at INTEGER, updated_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS purchase_order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT, purchase_order_id INTEGER NOT NULL REFERENCES purchase_orders(id),
    product_id INTEGER NOT NULL REFERENCES products(id), product_name_snapshot TEXT NOT NULL, unit TEXT NOT NULL DEFAULT 'kg',
    quantity_ordered REAL NOT NULL, quantity_received REAL NOT NULL DEFAULT 0, unit_cost REAL NOT NULL, line_total REAL NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS goods_receipts (
    id INTEGER PRIMARY KEY AUTOINCREMENT, grn_number TEXT NOT NULL UNIQUE,
    purchase_order_id INTEGER NOT NULL REFERENCES purchase_orders(id), received_by TEXT NOT NULL,
    quality_status TEXT NOT NULL DEFAULT 'accepted', notes TEXT, received_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS goods_receipt_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT, goods_receipt_id INTEGER NOT NULL REFERENCES goods_receipts(id),
    purchase_order_item_id INTEGER NOT NULL REFERENCES purchase_order_items(id), product_id INTEGER NOT NULL REFERENCES products(id),
    quantity_accepted REAL NOT NULL DEFAULT 0, quantity_rejected REAL NOT NULL DEFAULT 0, batch_code TEXT, rejection_reason TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS wishlist_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    product_id INTEGER NOT NULL REFERENCES products(id),
    created_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id),
    user_id TEXT NOT NULL DEFAULT 'guest',
    reviewer_name TEXT NOT NULL DEFAULT 'Customer',
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL,
    created_at INTEGER,
    updated_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS order_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    status TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    created_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS customer_accounts (
    id TEXT PRIMARY KEY, full_name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL, password_hash TEXT NOT NULL,
    account_type TEXT NOT NULL DEFAULT 'individual',
    business_name TEXT, business_type TEXT, business_location TEXT,
    organisation_type TEXT, legal_form TEXT, beimma_business_id TEXT UNIQUE,
    approval_status TEXT NOT NULL DEFAULT 'not_required', wholesale_enabled INTEGER NOT NULL DEFAULT 0, created_at INTEGER, updated_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS staff_accounts (
    id TEXT PRIMARY KEY, full_name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'viewer',
    is_active INTEGER NOT NULL DEFAULT 1, last_login_at INTEGER, created_at INTEGER, updated_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS staff_sessions (
    id TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES staff_accounts(id),
    token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, created_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS staff_audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, staff_id TEXT REFERENCES staff_accounts(id),
    staff_email TEXT NOT NULL, action TEXT NOT NULL, entity_type TEXT NOT NULL,
    entity_id TEXT, metadata_json TEXT, created_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS customer_sessions (
    id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customer_accounts(id),
    token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, created_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS business_identifiers (
    id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customer_accounts(id),
    identifier_type TEXT NOT NULL, issuer TEXT, identifier_value TEXT NOT NULL,
    expires_at INTEGER, verification_status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS organisation_members (
    id TEXT PRIMARY KEY, organisation_id TEXT NOT NULL REFERENCES customer_accounts(id),
    customer_id TEXT NOT NULL REFERENCES customer_accounts(id), member_role TEXT NOT NULL DEFAULT 'owner',
    member_status TEXT NOT NULL DEFAULT 'active', created_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS meal_plans (
    id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customer_accounts(id),
    week_start TEXT NOT NULL, servings INTEGER NOT NULL DEFAULT 1, plan_json TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER, updated_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS business_quote_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT, reference TEXT NOT NULL UNIQUE,
    customer_id TEXT REFERENCES customer_accounts(id), business_name TEXT NOT NULL, contact_name TEXT NOT NULL, phone TEXT NOT NULL,
    location TEXT NOT NULL, fulfilment TEXT NOT NULL DEFAULT 'delivery', notes TEXT,
    status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS business_quote_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT, quote_request_id INTEGER NOT NULL REFERENCES business_quote_requests(id),
    product_id INTEGER REFERENCES products(id), product_name_snapshot TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT 'kg', quantity_requested REAL NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS stock_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT, product_id INTEGER NOT NULL REFERENCES products(id),
    movement_type TEXT NOT NULL, quantity_change REAL NOT NULL, unit_cost REAL, reference_type TEXT,
    reference_id INTEGER, batch_code TEXT, notes TEXT, created_at INTEGER
  )`,
];

export async function ensureTables() {
  for (const sql of TABLE_STATEMENTS) {
    await client.execute(sql);
  }

  // Upgrade organisation accounts with review metadata and a separate trade-pricing entitlement.
  const accountInfo = await client.execute("PRAGMA table_info(customer_accounts)");
  const accountColumns = new Set(accountInfo.rows.map((row) => String(row.name)));
  const accountAdditions: Array<[string, string]> = [
    ["organisation_type", "TEXT"],
    ["legal_form", "TEXT"],
    ["beimma_business_id", "TEXT"],
    ["wholesale_enabled", "INTEGER NOT NULL DEFAULT 0"],
  ];
  for (const [name, definition] of accountAdditions) {
    if (!accountColumns.has(name)) await client.execute("ALTER TABLE customer_accounts ADD COLUMN " + name + " " + definition);
  }

  // Add columns safely to databases created before the Beimma procurement model.
  const productInfo = await client.execute("PRAGMA table_info(products)");
  const existing = new Set(productInfo.rows.map((row) => String(row.name)));
  const additions: Array<[string, string]> = [
    ["wholesale_price", "REAL"],
    ["retail_price", "REAL"],
    ["reorder_level", "REAL NOT NULL DEFAULT 0"],
  ];
  for (const [name, definition] of additions) {
    if (!existing.has(name)) await client.execute("ALTER TABLE products ADD COLUMN " + name + " " + definition);
  }

  // Add local fulfilment and payment metadata without disturbing existing orders.
  const orderInfo = await client.execute("PRAGMA table_info(orders)");
  const orderColumns = new Set(orderInfo.rows.map((row) => String(row.name)));
  const orderAdditions: Array<[string, string]> = [
    ["fulfilment_type", "TEXT NOT NULL DEFAULT 'delivery'"],
    ["pickup_point_id", "INTEGER REFERENCES pickup_points(id)"],
    ["pickup_date", "TEXT"],
    ["pickup_slot", "TEXT"],
    ["collection_code", "TEXT"],
    ["payment_method", "TEXT NOT NULL DEFAULT 'cash_on_delivery'"],
    ["payment_status", "TEXT NOT NULL DEFAULT 'pending'"],
  ];
  for (const [name, definition] of orderAdditions) {
    if (!orderColumns.has(name)) await client.execute("ALTER TABLE orders ADD COLUMN " + name + " " + definition);
  }

  // Index and enforce collection-slot capacity only after legacy order tables have
  // gained the new fulfilment columns. The trigger is the final guard for concurrent orders.
  await client.execute(`CREATE INDEX IF NOT EXISTS orders_pickup_capacity_idx
    ON orders (pickup_point_id, pickup_date, pickup_slot, status)`);
  await client.execute(`CREATE TRIGGER IF NOT EXISTS orders_pickup_capacity_guard
    BEFORE INSERT ON orders
    WHEN NEW.fulfilment_type = 'pickup'
      AND (
        SELECT COUNT(*) FROM orders
        WHERE pickup_point_id = NEW.pickup_point_id
          AND pickup_date = NEW.pickup_date
          AND pickup_slot = NEW.pickup_slot
          AND status <> 'cancelled'
      ) >= (
        SELECT capacity_per_slot FROM pickup_points WHERE id = NEW.pickup_point_id
      )
    BEGIN
      SELECT RAISE(ABORT, 'PICKUP_SLOT_FULL');
    END`);

  // Extend legacy Mama Mboga records as market-trader organisations.
  await client.execute("UPDATE customer_accounts SET account_type = 'individual' WHERE account_type = 'retail'");
  await client.execute("UPDATE customer_accounts SET account_type = 'organisation', organisation_type = COALESCE(organisation_type, 'market_trader'), legal_form = COALESCE(legal_form, 'informal'), beimma_business_id = COALESCE(beimma_business_id, 'BM-BIZ-' || upper(substr(replace(id, '-', ''), 1, 8))) WHERE account_type = 'mama_mboga'");
  await client.execute("CREATE UNIQUE INDEX IF NOT EXISTS customer_accounts_beimma_business_id_idx ON customer_accounts(beimma_business_id)");

  // Attach new business enquiries to an authenticated customer where available.
  const quoteInfo = await client.execute("PRAGMA table_info(business_quote_requests)");
  const quoteColumns = new Set(quoteInfo.rows.map((row) => String(row.name)));
  if (!quoteColumns.has("customer_id")) {
    await client.execute("ALTER TABLE business_quote_requests ADD COLUMN customer_id TEXT REFERENCES customer_accounts(id)");
  }

  // Re-encrypt any legacy plaintext business identifiers once the deployment key
  // is configured. Until then, staff responses remain masked by the admin API.
  if (isIdentifierEncryptionConfigured()) {
    await db.transaction(async (tx) => {
      const identifiers = await tx.select({
        id: schema.businessIdentifiers.id,
        identifierValue: schema.businessIdentifiers.identifierValue,
      }).from(schema.businessIdentifiers);
      for (const identifier of identifiers) {
        if (isEncryptedIdentifier(identifier.identifierValue)) continue;
        const encryptedValue = encryptIdentifier(identifier.identifierValue);
        await tx.update(schema.businessIdentifiers)
          .set({ identifierValue: encryptedValue })
          .where(and(
            eq(schema.businessIdentifiers.id, identifier.id),
            eq(schema.businessIdentifiers.identifierValue, identifier.identifierValue),
          ));
      }
    });
  }
}


