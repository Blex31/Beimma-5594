import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq, desc } from "drizzle-orm";
import { requireStaff, requireStaffRoles, getAuthenticatedStaff, recordStaffAudit } from "../staff-auth";

const asText = (value: unknown) => typeof value === "string" ? value.trim() : "";
const optionalMoney = (value: unknown) => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : NaN;
};

export const admin = new Hono()
  .use("*", requireStaff)
  .get("/stats", async (c) => {
    const allOrders = await db.select().from(schema.orders);
    const totalOrders = allOrders.length;
    const totalRevenue = allOrders.reduce((sum, order) => sum + order.total, 0);
    const pendingOrders = allOrders.filter(order => ["pending", "confirmed", "preparing"].includes(order.status)).length;
    const deliveredOrders = allOrders.filter(order => order.status === "delivered").length;
    const allProducts = await db.select().from(schema.products);
    const allRiders = await db.select().from(schema.riders);
    const activeRiders = allRiders.filter(rider => rider.status !== "offline").length;
    return c.json({ totalOrders, totalRevenue, pendingOrders, deliveredOrders, totalProducts: allProducts.length, totalRiders: allRiders.length, activeRiders }, 200);
  })
  .get("/orders", requireStaffRoles("owner", "admin", "fulfilment"), async (c) => {
    const allOrders = await db.select().from(schema.orders).orderBy(desc(schema.orders.createdAt));
    return c.json({ orders: allOrders }, 200);
  })
  .get("/business-quote-requests", requireStaffRoles("owner", "admin", "procurement"), async (c) => {
    const requests = await db.select().from(schema.businessQuoteRequests).orderBy(desc(schema.businessQuoteRequests.createdAt));
    const enriched = await Promise.all(requests.map(async (request) => ({
      ...request,
      items: await db.select().from(schema.businessQuoteItems).where(eq(schema.businessQuoteItems.quoteRequestId, request.id)),
    })));
    return c.json({ requests: enriched }, 200);
  })
  .patch("/business-quote-requests/:id/status", requireStaffRoles("owner", "admin", "procurement"), async (c) => {
    const id = Number(c.req.param("id"));
    const body = await c.req.json();
    const status = typeof body?.status === "string" ? body.status : "";
    if (!Number.isInteger(id) || id < 1 || !["pending", "contacted", "quoted", "closed"].includes(status)) {
      return c.json({ error: "Invalid request or status." }, 400);
    }
    const [existing] = await db.select().from(schema.businessQuoteRequests).where(eq(schema.businessQuoteRequests.id, id));
    if (!existing) return c.json({ error: "Quote request not found." }, 404);
    await db.update(schema.businessQuoteRequests).set({ status }).where(eq(schema.businessQuoteRequests.id, id));
    const actor = await getAuthenticatedStaff(c.req.header("Authorization"));
    await recordStaffAudit(actor, "business_quote_status_updated", "business_quote_request", id, { status });
    return c.json({ success: true }, 200);
  })
  .get("/customer-accounts", requireStaffRoles("owner", "admin"), async (c) => {
    const accounts = await db.select().from(schema.customerAccounts)
      .where(eq(schema.customerAccounts.accountType, "organisation"))
      .orderBy(desc(schema.customerAccounts.createdAt));
    const enriched = await Promise.all(accounts.map(async (account) => {
      const identifiers = await db.select().from(schema.businessIdentifiers)
        .where(eq(schema.businessIdentifiers.customerId, account.id));
      const { passwordHash: _passwordHash, ...safeAccount } = account;
      return { ...safeAccount, identifiers };
    }));
    return c.json({ accounts: enriched }, 200);
  })
  .patch("/customer-identifiers/:id/verification", requireStaffRoles("owner", "admin"), async (c) => {
    const id = c.req.param("id") || "";
    if (!id) return c.json({ error: "Business identifier not found." }, 404);
    const body = await c.req.json().catch(() => null);
    const status = typeof body?.verificationStatus === "string" ? body.verificationStatus : "";
    if (!["pending", "verified", "rejected"].includes(status)) {
      return c.json({ error: "Choose pending, verified or rejected for this identifier." }, 400);
    }
    const [identifier] = await db.select().from(schema.businessIdentifiers)
      .where(eq(schema.businessIdentifiers.id, id)).limit(1);
    if (!identifier) return c.json({ error: "Business identifier not found." }, 404);
    await db.update(schema.businessIdentifiers).set({ verificationStatus: status })
      .where(eq(schema.businessIdentifiers.id, id));
    const actor = await getAuthenticatedStaff(c.req.header("Authorization"));
    await recordStaffAudit(actor, "business_identifier_verification_updated", "business_identifier", id, { status, customerId: identifier.customerId });
    return c.json({ success: true, verificationStatus: status }, 200);
  })
  .patch("/customer-accounts/:id/approval", requireStaffRoles("owner", "admin"), async (c) => {
    const id = c.req.param("id") || "";
    if (!id) return c.json({ error: "Organisation account not found." }, 404);
    const body = await c.req.json().catch(() => null);
    const status = typeof body?.approvalStatus === "string" ? body.approvalStatus : undefined;
    const allowedStatuses = ["pending_review", "approved", "rejected", "suspended"];
    if (status !== undefined && !allowedStatuses.includes(status)) {
      return c.json({ error: "Choose a valid organisation review status." }, 400);
    }
    if (body?.wholesaleEnabled !== undefined && typeof body.wholesaleEnabled !== "boolean") {
      return c.json({ error: "Wholesale pricing entitlement must be true or false." }, 400);
    }
    const [account] = await db.select().from(schema.customerAccounts)
      .where(eq(schema.customerAccounts.id, id)).limit(1);
    if (!account || account.accountType !== "organisation") return c.json({ error: "Organisation account not found." }, 404);
    const nextStatus = status || account.approvalStatus;
    if (nextStatus === "approved") {
      const identifiers = await db.select().from(schema.businessIdentifiers)
        .where(eq(schema.businessIdentifiers.customerId, id));
      if (identifiers.some((identifier) => identifier.verificationStatus !== "verified")) {
        return c.json({ error: "Verify all submitted business identifiers before approving this organisation." }, 409);
      }
    }
    const nextWholesale = body?.wholesaleEnabled === undefined ? account.wholesaleEnabled : body.wholesaleEnabled;
    if (nextWholesale && nextStatus !== "approved") {
      return c.json({ error: "Approve the organisation before enabling trade pricing." }, 409);
    }
    await db.update(schema.customerAccounts).set({
      ...(status !== undefined ? { approvalStatus: status } : {}),
      wholesaleEnabled: nextStatus === "approved" ? nextWholesale : false,
      updatedAt: new Date(),
    }).where(eq(schema.customerAccounts.id, id));
    const actor = await getAuthenticatedStaff(c.req.header("Authorization"));
    await recordStaffAudit(actor, "organisation_account_updated", "customer_account", id, {
      approvalStatus: nextStatus, wholesaleEnabled: nextStatus === "approved" ? nextWholesale : false,
    });
    return c.json({ success: true, approvalStatus: nextStatus, wholesaleEnabled: nextStatus === "approved" ? nextWholesale : false }, 200);
  })
  .get("/products", async (c) => {
    const products = await db.select().from(schema.products);
    return c.json({ products }, 200);
  })
  .post("/products", requireStaffRoles("owner", "admin"), async (c) => {
    const body = await c.req.json();
    const name = asText(body?.name);
    const price = Number(body?.price);
    const retailPrice = body?.retailPrice === undefined || body?.retailPrice === null || body?.retailPrice === ""
      ? price
      : Number(body.retailPrice);
    const wholesalePrice = optionalMoney(body?.wholesalePrice);
    const reorderLevel = Number(body?.reorderLevel ?? 0);
    if (!name || !Number.isFinite(price) || price < 0 ||
        !Number.isFinite(retailPrice) || retailPrice < 0 ||
        Number.isNaN(wholesalePrice) ||
        !Number.isFinite(reorderLevel) || reorderLevel < 0) {
      return c.json({ error: "Enter a product name and valid non-negative prices and reorder level." }, 400);
    }
    const categoryId = body?.categoryId === null || body?.categoryId === "" || body?.categoryId === undefined
      ? null
      : Number(body.categoryId);
    if (categoryId !== null && (!Number.isInteger(categoryId) || categoryId < 1)) {
      return c.json({ error: "Choose a valid product category." }, 400);
    }
    const [product] = await db.insert(schema.products).values({
      name,
      description: asText(body?.description) || null,
      price,
      retailPrice,
      wholesalePrice,
      reorderLevel,
      originalPrice: optionalMoney(body?.originalPrice),
      image: asText(body?.image),
      categoryId,
      unit: asText(body?.unit) || "kg",
      // Newly listed products start at zero; only a verified goods receipt adds sellable stock.
      stock: 0,
      isFeatured: body?.isFeatured === true,
      isFlashSale: body?.isFlashSale === true,
      isBestSeller: body?.isBestSeller === true,
    }).returning();
    const actor = await getAuthenticatedStaff(c.req.header("Authorization"));
    await recordStaffAudit(actor, "catalogue_product_created", "product", product?.id, { name: product?.name });
    return c.json({ product }, 201);
  })
  .patch("/products/:id", requireStaffRoles("owner", "admin"), async (c) => {
    const id = Number(c.req.param("id"));
    const body = await c.req.json();
    if (!Number.isInteger(id) || id < 1) return c.json({ error: "Invalid product id." }, 400);
    const [existing] = await db.select().from(schema.products).where(eq(schema.products.id, id));
    if (!existing) return c.json({ error: "Product not found." }, 404);
    const allowed: Partial<typeof schema.products.$inferInsert> = {};
    if (body?.name !== undefined) allowed.name = asText(body.name);
    if (body?.description !== undefined) allowed.description = asText(body.description) || null;
    for (const key of ["price", "retailPrice", "wholesalePrice", "reorderLevel", "originalPrice"] as const) {
      if (body?.[key] !== undefined) {
        const value = optionalMoney(body[key]);
        if (Number.isNaN(value)) return c.json({ error: "Product prices and reorder level must be non-negative." }, 400);
        if (key === "price" && value === null) return c.json({ error: "Retail price is required." }, 400);
        allowed[key] = value as never;
      }
    }
    if (body?.unit !== undefined) allowed.unit = asText(body.unit) || "kg";
    if (body?.image !== undefined) allowed.image = asText(body.image);
    if (body?.categoryId !== undefined) allowed.categoryId = body.categoryId === null ? null : Number(body.categoryId);
    if (body?.isFeatured !== undefined) allowed.isFeatured = body.isFeatured === true;
    if (body?.isFlashSale !== undefined) allowed.isFlashSale = body.isFlashSale === true;
    if (body?.isBestSeller !== undefined) allowed.isBestSeller = body.isBestSeller === true;
    // Stock is deliberately excluded: inventory changes only through receiving, sale, return or adjustment workflows.
    await db.update(schema.products).set(allowed).where(eq(schema.products.id, id));
    const actor = await getAuthenticatedStaff(c.req.header("Authorization"));
    await recordStaffAudit(actor, "catalogue_product_updated", "product", id, { fields: Object.keys(allowed) });
    return c.json({ success: true }, 200);
  })
  .delete("/products/:id", requireStaffRoles("owner", "admin"), async (c) => {
    const id = Number(c.req.param("id"));
    if (!Number.isInteger(id) || id < 1) return c.json({ error: "Invalid product id." }, 400);
    const [existing] = await db.select({ name: schema.products.name }).from(schema.products).where(eq(schema.products.id, id)).limit(1);
    await db.delete(schema.products).where(eq(schema.products.id, id));
    const actor = await getAuthenticatedStaff(c.req.header("Authorization"));
    await recordStaffAudit(actor, "catalogue_product_deleted", "product", id, { name: existing?.name });
    return c.json({ success: true }, 200);
  });
