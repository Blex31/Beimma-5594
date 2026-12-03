import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

export const categories = sqliteTable("categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  icon: text("icon").notNull().default("🛒"),
  color: text("color").notNull().default("#16a34a"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const products = sqliteTable("products", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  description: text("description"),
  price: real("price").notNull(),
  originalPrice: real("original_price"),
  image: text("image").notNull().default(""),
  categoryId: integer("category_id").references(() => categories.id),
  unit: text("unit").notNull().default("kg"),
  stock: real("stock").notNull().default(0),
  wholesalePrice: real("wholesale_price"),
  retailPrice: real("retail_price"),
  reorderLevel: real("reorder_level").notNull().default(0),
  isFeatured: integer("is_featured", { mode: "boolean" }).default(false),
  isFlashSale: integer("is_flash_sale", { mode: "boolean" }).default(false),
  isBestSeller: integer("is_best_seller", { mode: "boolean" }).default(false),
  rating: real("rating").default(4.5),
  reviewCount: integer("review_count").default(0),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const addresses = sqliteTable("addresses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull().default("guest"),
  label: text("label").notNull().default("Home"),
  street: text("street").notNull(),
  city: text("city").notNull(),
  area: text("area"),
  instructions: text("instructions"),
  lat: real("lat").default(-1.2921),
  lng: real("lng").default(36.8219),
  isDefault: integer("is_default", { mode: "boolean" }).default(false),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const promoCodes = sqliteTable("promo_codes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull().unique(),
  discountType: text("discount_type").notNull().default("percent"), // percent | fixed
  discountValue: real("discount_value").notNull(),
  minOrder: real("min_order").default(0),
  maxUses: integer("max_uses").default(100),
  usedCount: integer("used_count").default(0),
  expiresAt: integer("expires_at", { mode: "timestamp" }),
  isActive: integer("is_active", { mode: "boolean" }).default(true),
});

export const orders = sqliteTable("orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull().default("guest"),
  status: text("status").notNull().default("pending"), // pending | confirmed | preparing | out_for_delivery | delivered | cancelled
  fulfilmentType: text("fulfilment_type").notNull().default("delivery"),
  pickupPointId: integer("pickup_point_id").references(() => pickupPoints.id),
  pickupDate: text("pickup_date"),
  pickupSlot: text("pickup_slot"),
  collectionCode: text("collection_code"),
  paymentMethod: text("payment_method").notNull().default("cash_on_delivery"),
  paymentStatus: text("payment_status").notNull().default("pending"),
  total: real("total").notNull(),
  subtotal: real("subtotal").notNull(),
  deliveryFee: real("delivery_fee").notNull().default(50),
  discount: real("discount").default(0),
  promoCode: text("promo_code"),
  addressId: integer("address_id").references(() => addresses.id),
  addressSnapshot: text("address_snapshot"), // JSON snapshot
  scheduledFor: integer("scheduled_for", { mode: "timestamp" }),
  estimatedDelivery: integer("estimated_delivery", { mode: "timestamp" }),
  notes: text("notes"),
  riderId: integer("rider_id").references(() => riders.id),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const paymentTransactions = sqliteTable("payment_transactions", {
  id: text("id").primaryKey(),
  orderId: integer("order_id").notNull().references(() => orders.id),
  provider: text("provider").notNull().default("mpesa"),
  amount: integer("amount").notNull(),
  phoneNumber: text("phone_number").notNull(),
  merchantRequestId: text("merchant_request_id"),
  checkoutRequestId: text("checkout_request_id").unique(),
  status: text("status").notNull().default("initiating"), // initiating | pending | paid | failed | review_required
  mpesaReceiptNumber: text("mpesa_receipt_number"),
  resultCode: text("result_code"),
  resultDescription: text("result_description"),
  callbackJson: text("callback_json"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  paidAt: integer("paid_at", { mode: "timestamp" }),
});

export const orderItems = sqliteTable("order_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  orderId: integer("order_id").references(() => orders.id),
  productId: integer("product_id").references(() => products.id),
  productSnapshot: text("product_snapshot"), // JSON
  quantity: real("quantity").notNull(),
  price: real("price").notNull(),
});

export const cartItems = sqliteTable("cart_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sessionId: text("session_id").notNull(),
  productId: integer("product_id").references(() => products.id),
  quantity: real("quantity").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const riders = sqliteTable("riders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  avatar: text("avatar").default(""),
  status: text("status").notNull().default("offline"), // offline | available | busy
  vehicleType: text("vehicle_type").default("bike"),
  vehiclePlate: text("vehicle_plate"),
  rating: real("rating").default(4.8),
  totalDeliveries: integer("total_deliveries").default(0),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const riderLocations = sqliteTable("rider_locations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  riderId: integer("rider_id").references(() => riders.id),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  heading: real("heading").default(0),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});


// Internal Beimma procurement and stock-control records. Suppliers are managed by
// Beimma staff; this is not a supplier-facing marketplace.
export const suppliers = sqliteTable("suppliers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  contactPerson: text("contact_person"),
  phone: text("phone").notNull(),
  email: text("email"),
  location: text("location"),
  supplierType: text("supplier_type").notNull().default("producer"),
  paymentTerms: text("payment_terms").default("cash_on_delivery"),
  notes: text("notes"),
  status: text("status").notNull().default("active"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const purchaseOrders = sqliteTable("purchase_orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  poNumber: text("po_number").notNull().unique(),
  supplierId: integer("supplier_id").notNull().references(() => suppliers.id),
  status: text("status").notNull().default("ordered"),
  expectedDelivery: integer("expected_delivery", { mode: "timestamp" }),
  subtotal: real("subtotal").notNull().default(0),
  transportCost: real("transport_cost").notNull().default(0),
  otherCosts: real("other_costs").notNull().default(0),
  totalCost: real("total_cost").notNull().default(0),
  notes: text("notes"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const purchaseOrderItems = sqliteTable("purchase_order_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  purchaseOrderId: integer("purchase_order_id").notNull().references(() => purchaseOrders.id),
  productId: integer("product_id").notNull().references(() => products.id),
  productNameSnapshot: text("product_name_snapshot").notNull(),
  unit: text("unit").notNull().default("kg"),
  quantityOrdered: real("quantity_ordered").notNull(),
  quantityReceived: real("quantity_received").notNull().default(0),
  unitCost: real("unit_cost").notNull(),
  lineTotal: real("line_total").notNull(),
});

export const goodsReceipts = sqliteTable("goods_receipts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  grnNumber: text("grn_number").notNull().unique(),
  purchaseOrderId: integer("purchase_order_id").notNull().references(() => purchaseOrders.id),
  receivedBy: text("received_by").notNull(),
  qualityStatus: text("quality_status").notNull().default("accepted"),
  notes: text("notes"),
  receivedAt: integer("received_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const goodsReceiptItems = sqliteTable("goods_receipt_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  goodsReceiptId: integer("goods_receipt_id").notNull().references(() => goodsReceipts.id),
  purchaseOrderItemId: integer("purchase_order_item_id").notNull().references(() => purchaseOrderItems.id),
  productId: integer("product_id").notNull().references(() => products.id),
  quantityAccepted: real("quantity_accepted").notNull().default(0),
  quantityRejected: real("quantity_rejected").notNull().default(0),
  batchCode: text("batch_code"),
  rejectionReason: text("rejection_reason"),
});

export const stockMovements = sqliteTable("stock_movements", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  productId: integer("product_id").notNull().references(() => products.id),
  movementType: text("movement_type").notNull(),
  quantityChange: real("quantity_change").notNull(),
  unitCost: real("unit_cost"),
  referenceType: text("reference_type"),
  referenceId: integer("reference_id"),
  batchCode: text("batch_code"),
  notes: text("notes"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});


// Customer wishlists and reviews are retained as customer experience features.
// Review creation remains disabled until authenticated customer identities exist.
export const wishlistItems = sqliteTable("wishlist_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sessionId: text("session_id").notNull(),
  productId: integer("product_id").references(() => products.id).notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const reviews = sqliteTable("reviews", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  productId: integer("product_id").references(() => products.id).notNull(),
  userId: text("user_id").notNull().default("guest"),
  reviewerName: text("reviewer_name").notNull().default("Customer"),
  rating: integer("rating").notNull(),
  comment: text("comment").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const orderEvents = sqliteTable("order_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  orderId: integer("order_id").references(() => orders.id).notNull(),
  status: text("status").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});


// Customer accounts distinguish household shoppers from business buyers.
// Business accounts start in pending_review and receive no wholesale entitlement by default.
export const customerAccounts = sqliteTable("customer_accounts", {
  id: text("id").primaryKey(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull().unique(),
  phone: text("phone").notNull(),
  passwordHash: text("password_hash").notNull(),
  accountType: text("account_type").notNull().default("individual"), // individual | organisation
  businessName: text("business_name"),
  businessType: text("business_type"), // legacy category alias
  businessLocation: text("business_location"),
  organisationType: text("organisation_type"),
  legalForm: text("legal_form"),
  beimmaBusinessId: text("beimma_business_id").unique(),
  approvalStatus: text("approval_status").notNull().default("not_required"), // not_required | pending_review | approved | rejected | suspended
  wholesaleEnabled: integer("wholesale_enabled", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const staffAccounts = sqliteTable("staff_accounts", {
  id: text("id").primaryKey(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("viewer"), // owner | admin | procurement | fulfilment | viewer
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  lastLoginAt: integer("last_login_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const staffSessions = sqliteTable("staff_sessions", {
  id: text("id").primaryKey(),
  staffId: text("staff_id").notNull().references(() => staffAccounts.id),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const staffAuditLogs = sqliteTable("staff_audit_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  staffId: text("staff_id").references(() => staffAccounts.id),
  staffEmail: text("staff_email").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id"),
  metadataJson: text("metadata_json"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const customerSessions = sqliteTable("customer_sessions", {
  id: text("id").primaryKey(),
  customerId: text("customer_id").notNull().references(() => customerAccounts.id),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});
 
export const businessIdentifiers = sqliteTable("business_identifiers", {
  id: text("id").primaryKey(),
  customerId: text("customer_id").notNull().references(() => customerAccounts.id),
  identifierType: text("identifier_type").notNull(),
  issuer: text("issuer"),
  identifierValue: text("identifier_value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp" }),
  verificationStatus: text("verification_status").notNull().default("pending"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const organisationMembers = sqliteTable("organisation_members", {
  id: text("id").primaryKey(),
  organisationId: text("organisation_id").notNull().references(() => customerAccounts.id),
  customerId: text("customer_id").notNull().references(() => customerAccounts.id),
  memberRole: text("member_role").notNull().default("owner"),
  memberStatus: text("member_status").notNull().default("active"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const pickupPoints = sqliteTable("pickup_points", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  county: text("county").notNull(),
  town: text("town").notNull(),
  area: text("area"),
  address: text("address").notNull(),
  phone: text("phone"),
  instructions: text("instructions"),
  capacityPerSlot: integer("capacity_per_slot").notNull().default(20),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const mealPlans = sqliteTable("meal_plans", {
  id: text("id").primaryKey(),
  customerId: text("customer_id").notNull().references(() => customerAccounts.id),
  weekStart: text("week_start").notNull(),
  servings: integer("servings").notNull().default(1),
  planJson: text("plan_json").notNull().default("{}"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});


// Mama Mboga and other business buyers can request bulk quotes without
// exposing internal wholesale rates or reserving stock.
export const businessQuoteRequests = sqliteTable("business_quote_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  reference: text("reference").notNull().unique(),
  customerId: text("customer_id").references(() => customerAccounts.id),
  businessName: text("business_name").notNull(),
  contactName: text("contact_name").notNull(),
  phone: text("phone").notNull(),
  location: text("location").notNull(),
  fulfilment: text("fulfilment").notNull().default("delivery"),
  notes: text("notes"),
  status: text("status").notNull().default("pending"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const businessQuoteItems = sqliteTable("business_quote_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  quoteRequestId: integer("quote_request_id").notNull().references(() => businessQuoteRequests.id),
  productId: integer("product_id").references(() => products.id),
  productNameSnapshot: text("product_name_snapshot").notNull(),
  unit: text("unit").notNull().default("kg"),
  quantityRequested: real("quantity_requested").notNull(),
});
