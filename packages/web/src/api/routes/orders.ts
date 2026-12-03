import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq, desc, and, ne, gte, lt, gt, isNull, or, sql } from "drizzle-orm";
import { requireStaffRoles, getAuthenticatedStaff, recordStaffAudit } from "../staff-auth";
import { randomBytes } from "node:crypto";
import { getAuthenticatedCustomer } from "../auth";

const validStatuses = ["pending", "confirmed", "preparing", "out_for_delivery", "ready_for_pickup", "delivered", "cancelled"];
const pickupSlots = ["09:00-11:00", "11:00-13:00", "13:00-15:00", "15:00-17:00"];
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(new Date(value + "T00:00:00Z").getTime()) && new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value;
const kenyaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date());
function presentOrderItem(item: typeof schema.orderItems.$inferSelect) {
  let product: Record<string, unknown> = {};
  try {
    product = item.productSnapshot ? JSON.parse(item.productSnapshot) as Record<string, unknown> : {};
  } catch {
    product = {};
  }
  return { ...item, product };
}

function presentOrder(order: typeof schema.orders.$inferSelect) {
  let address: Record<string, unknown> | null = null;
  try {
    address = order.addressSnapshot ? JSON.parse(order.addressSnapshot) as Record<string, unknown> : null;
  } catch {
    address = null;
  }
  return {
    ...order,
    deliveryAddress: address ? [address.street, address.area, address.city].filter(Boolean).join(", ") : null,
    collectionCode: order.status === "ready_for_pickup" ? order.collectionCode : null,
  };
}


export const orders = new Hono()
  .get("/", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    if (!customer) return c.json({ error: "Sign in to view your orders." }, 401);
    const rows = await db.select().from(schema.orders).where(eq(schema.orders.userId, customer.id)).orderBy(desc(schema.orders.createdAt));
    const enriched = await Promise.all(rows.map(async (order) => ({
      ...presentOrder(order),
      items: (await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, order.id))).map(presentOrderItem),
    })));
    return c.json({ orders: enriched }, 200);
  })
  .get("/:id", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    if (!customer) return c.json({ error: "Sign in to view this order." }, 401);
    const id = Number(c.req.param("id"));
    if (!Number.isInteger(id) || id < 1) return c.json({ error: "Invalid order ID." }, 400);
    const [order] = await db.select().from(schema.orders).where(eq(schema.orders.id, id));
    if (!order || order.userId !== customer.id) return c.json({ error: "Order not found." }, 404);
    const items = (await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, id))).map(presentOrderItem);
    let rider = null;
    let pickupPoint = null;
    if (order.pickupPointId) {
      const [point] = await db.select().from(schema.pickupPoints).where(eq(schema.pickupPoints.id, order.pickupPointId));
      pickupPoint = point || null;
    }
    if (order.riderId) {
      const [r] = await db.select().from(schema.riders).where(eq(schema.riders.id, order.riderId));
      if (r) {
        const [loc] = await db.select().from(schema.riderLocations).where(eq(schema.riderLocations.riderId, r.id));
        rider = { ...r, location: loc };
      }
    }
    return c.json({ order: presentOrder(order), items, rider, pickupPoint }, 200);
  })
  .post("/", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    if (!customer) return c.json({ error: "Sign in before placing an order." }, 401);
    const body = await c.req.json();
    const sessionId = typeof body?.sessionId === "string" ? body.sessionId : "";
    if (!sessionId) return c.json({ error: "A valid cart session is required." }, 400);
    const promoCode = typeof body?.promoCode === "string" ? body.promoCode.trim().toUpperCase() : "";
    const fulfilmentType = body?.fulfilmentType === "pickup" ? "pickup" : "delivery";
    const pickupPointId = body?.pickupPointId ? Number(body.pickupPointId) : null;
    const pickupDate = typeof body?.pickupDate === "string" ? body.pickupDate : "";
    const pickupSlot = typeof body?.pickupSlot === "string" ? body.pickupSlot : "";
    const paymentMethod = body?.paymentMethod === "cash_on_delivery" || !body?.paymentMethod ? "cash_on_delivery" : String(body.paymentMethod);
    if (paymentMethod !== "cash_on_delivery") return c.json({ error: "That payment method is not enabled yet. Choose cash on delivery for now." }, 400);
    const addressId = fulfilmentType === "delivery" && body?.addressId ? Number(body.addressId) : null;
    const scheduledFor = body?.scheduledFor ? new Date(body.scheduledFor) : null;
    if (scheduledFor && Number.isNaN(scheduledFor.getTime())) return c.json({ error: "Scheduled delivery time is invalid." }, 400);
    let addressSnapshot = null;
    if (fulfilmentType === "delivery") {
      if (!addressId) return c.json({ error: "Choose a saved delivery address." }, 400);
      const [address] = await db.select().from(schema.addresses).where(eq(schema.addresses.id, addressId));
      if (!address || address.userId !== customer.id) return c.json({ error: "Delivery address not found." }, 404);
      addressSnapshot = JSON.stringify(address);
    }
    if (fulfilmentType === "pickup") {
      if (!pickupPointId || !Number.isInteger(pickupPointId) || !validDate(pickupDate) || !pickupSlots.includes(pickupSlot)) {
        return c.json({ error: "Choose a pickup point, collection date and time slot." }, 400);
      }
      if (pickupDate <= kenyaToday()) return c.json({ error: "Choose a collection date from tomorrow onwards." }, 400);
      const [point] = await db.select().from(schema.pickupPoints).where(eq(schema.pickupPoints.id, pickupPointId)).limit(1);
      if (!point || !point.isActive) return c.json({ error: "That pickup point is no longer available." }, 409);
    }
    const wholesaleEnabled = customer.accountType === "organisation" &&
      customer.approvalStatus === "approved" && customer.wholesaleEnabled === true;
    const [availableRider] = fulfilmentType === "delivery"
      ? await db.select().from(schema.riders).where(eq(schema.riders.status, "available"))
      : [];
    const now = new Date();
    const estimatedDelivery = fulfilmentType === "delivery" ? new Date(Date.now() + 30 * 60 * 1000) : null;
    const collectionCode = fulfilmentType === "pickup" ? randomBytes(3).toString("hex").toUpperCase() : null;

    try {
      const order = await db.transaction(async (tx) => {
        const cartItems = await tx.select().from(schema.cartItems).where(eq(schema.cartItems.sessionId, sessionId));
        if (cartItems.length === 0) throw new Error("CART_EMPTY");
        const lines: Array<{ item: typeof schema.cartItems.$inferSelect; product: typeof schema.products.$inferSelect }> = [];
        for (const item of cartItems) {
          const [product] = await tx.select().from(schema.products).where(eq(schema.products.id, item.productId!));
          if (!product) throw new Error("PRODUCT_MISSING");
          if (!Number.isFinite(item.quantity) || item.quantity <= 0) throw new Error("INVALID_CART_QUANTITY");
          if (item.quantity > product.stock) throw new Error("INSUFFICIENT_STOCK:" + product.name + ":" + product.stock);
          lines.push({ item, product });
        }

        if (fulfilmentType === "pickup" && pickupPointId) {
          const [point] = await tx.select().from(schema.pickupPoints).where(eq(schema.pickupPoints.id, pickupPointId)).limit(1);
          if (!point || !point.isActive) throw new Error("PICKUP_POINT_UNAVAILABLE");
          const bookings = await tx.select({ id: schema.orders.id }).from(schema.orders).where(and(
            eq(schema.orders.pickupPointId, pickupPointId),
            eq(schema.orders.pickupDate, pickupDate),
            eq(schema.orders.pickupSlot, pickupSlot),
            ne(schema.orders.status, "cancelled")
          ));
          if (bookings.length >= point.capacityPerSlot) throw new Error("PICKUP_SLOT_FULL");
        }

        const subtotal = lines.reduce((sum, line) => sum + (wholesaleEnabled && line.product.wholesalePrice !== null ? line.product.wholesalePrice : line.product.price) * line.item.quantity, 0);
        let discount = 0;
        let validPromo: typeof schema.promoCodes.$inferSelect | null = null;
        if (promoCode) {
          const [promo] = await tx.select().from(schema.promoCodes).where(eq(schema.promoCodes.code, promoCode));
          const notExpired = !promo?.expiresAt || promo.expiresAt.getTime() > Date.now();
          const underLimit = promo?.maxUses == null || (promo.usedCount || 0) < promo.maxUses;
          if (promo?.isActive && notExpired && underLimit && subtotal >= (promo.minOrder || 0)) {
            validPromo = promo;
            discount = promo.discountType === "percent" ? subtotal * promo.discountValue / 100 : promo.discountValue;
          }
        }
        discount = Math.min(discount, subtotal + 50);
        const deliveryFee = fulfilmentType === "pickup" ? 0 : 50;
        const total = Math.max(0, subtotal + deliveryFee - discount);
        const [created] = await tx.insert(schema.orders).values({
          userId: customer.id,
          status: "confirmed", total, subtotal, deliveryFee, discount,
          promoCode: validPromo ? validPromo.code : null,
          fulfilmentType, pickupPointId: fulfilmentType === "pickup" ? pickupPointId : null,
          pickupDate: fulfilmentType === "pickup" ? pickupDate : null,
          pickupSlot: fulfilmentType === "pickup" ? pickupSlot : null,
          collectionCode, paymentMethod, paymentStatus: "pending",
          addressId, addressSnapshot,
          scheduledFor, estimatedDelivery, notes: typeof body?.notes === "string" ? body.notes.trim() || null : null,
          riderId: fulfilmentType === "delivery" ? (availableRider?.id || null) : null, createdAt: now, updatedAt: now,
        }).returning();

        for (const line of lines) {
          const [stockUpdate] = await tx.update(schema.products)
            .set({ stock: sql`${schema.products.stock} - ${line.item.quantity}` })
            .where(and(
              eq(schema.products.id, line.product.id),
              gte(schema.products.stock, line.item.quantity)
            ))
            .returning({ id: schema.products.id });
          if (!stockUpdate) {
            const [latest] = await tx.select({ stock: schema.products.stock })
              .from(schema.products).where(eq(schema.products.id, line.product.id)).limit(1);
            throw new Error("INSUFFICIENT_STOCK:" + line.product.name + ":" + (latest?.stock ?? 0));
          }
          const { wholesalePrice: _internalWholesalePrice, ...publicSnapshot } = line.product;
          await tx.insert(schema.orderItems).values({
            orderId: created.id, productId: line.product.id,
            productSnapshot: JSON.stringify(publicSnapshot), quantity: line.item.quantity, price: wholesaleEnabled && line.product.wholesalePrice !== null ? line.product.wholesalePrice : line.product.price,
          });
          await tx.insert(schema.stockMovements).values({
            productId: line.product.id, movementType: "sale", quantityChange: -line.item.quantity,
            referenceType: "order", referenceId: created.id, notes: "Stock reserved for customer order", createdAt: now,
          });
        }
        await tx.delete(schema.cartItems).where(eq(schema.cartItems.sessionId, sessionId));
        if (validPromo) {
          const nowForPromo = new Date();
          const [claimed] = await tx.update(schema.promoCodes)
            .set({ usedCount: sql`COALESCE(${schema.promoCodes.usedCount}, 0) + 1` })
            .where(and(
              eq(schema.promoCodes.id, validPromo.id),
              eq(schema.promoCodes.isActive, true),
              or(isNull(schema.promoCodes.maxUses), lt(schema.promoCodes.usedCount, schema.promoCodes.maxUses)),
              or(isNull(schema.promoCodes.expiresAt), gt(schema.promoCodes.expiresAt, nowForPromo))
            ))
            .returning({ id: schema.promoCodes.id });
          if (!claimed) throw new Error("PROMO_LIMIT_REACHED");
        }
        return created;
      });
      return c.json({ order }, 201);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message === "CART_EMPTY") return c.json({ error: "Cart is empty." }, 400);
      if (message === "PRODUCT_MISSING") return c.json({ error: "A product in your cart is no longer available." }, 409);
      if (message === "INVALID_CART_QUANTITY") return c.json({ error: "A cart quantity is invalid." }, 400);
      if (message === "PICKUP_POINT_UNAVAILABLE") return c.json({ error: "That pickup point is no longer available." }, 409);
      if (message.includes("PICKUP_SLOT_FULL")) return c.json({ error: "That collection slot has just filled up. Please choose another time." }, 409);
      if (message === "PROMO_LIMIT_REACHED") return c.json({ error: "That promo code has just reached its use limit. Remove it or choose another code." }, 409);
      if (message.startsWith("INSUFFICIENT_STOCK:")) {
        const parts = message.split(":");
        return c.json({ error: "Not enough stock for " + parts[1] + ". Available: " + parts[2] + "." }, 409);
      }
      throw error;
    }
  })
  .patch("/:id/status", requireStaffRoles("owner", "admin", "fulfilment"), async (c) => {
    const id = Number(c.req.param("id"));
    const body = await c.req.json();
    const status = typeof body?.status === "string" ? body.status : "";
    if (!Number.isInteger(id) || id < 1 || !validStatuses.includes(status)) return c.json({ error: "Invalid order or status." }, 400);
    const [current] = await db.select().from(schema.orders).where(eq(schema.orders.id, id));
    if (!current) return c.json({ error: "Order not found." }, 404);
    if (current.status === status) return c.json({ success: true }, 200);
    const allowedTransitions: Record<string, string[]> = {
      pending: ["confirmed", "cancelled"],
      confirmed: ["preparing", "cancelled"],
      preparing: current.fulfilmentType === "pickup" ? ["ready_for_pickup", "cancelled"] : ["out_for_delivery", "cancelled"],
      ready_for_pickup: ["delivered"],
      out_for_delivery: ["delivered"],
      delivered: [],
      cancelled: [],
    };
    if (!(allowedTransitions[current.status] || []).includes(status)) {
      return c.json({ error: "That order status transition is not allowed." }, 409);
    }
    if (current.fulfilmentType === "pickup" && status === "out_for_delivery") {
      return c.json({ error: "Pickup orders cannot be assigned a delivery status." }, 409);
    }
    if (current.fulfilmentType === "delivery" && status === "ready_for_pickup") {
      return c.json({ error: "Delivery orders cannot be marked ready for collection." }, 409);
    }
    if (current.fulfilmentType === "pickup" && status === "delivered") {
      const suppliedCode = typeof body?.collectionCode === "string" ? body.collectionCode.trim().toUpperCase() : "";
      if (!current.collectionCode || suppliedCode !== current.collectionCode) {
        return c.json({ error: "Enter the customer's valid collection code to confirm handover." }, 400);
      }
    }
    if (status === "cancelled" && current.status !== "cancelled") {
      if (["out_for_delivery", "ready_for_pickup", "delivered"].includes(current.status)) return c.json({ error: "This order is already in fulfilment. Record a return before restocking." }, 409);
      const now = new Date();
      const cancelled = await db.transaction(async (tx) => {
        const [transitioned] = await tx.update(schema.orders).set({ status, updatedAt: now })
          .where(and(eq(schema.orders.id, id), eq(schema.orders.status, current.status)))
          .returning({ id: schema.orders.id });
        if (!transitioned) return false;
        const items = await tx.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, id));
        for (const item of items) {
          if (!item.productId) continue;
          const [product] = await tx.select().from(schema.products).where(eq(schema.products.id, item.productId));
          if (!product) continue;
          await tx.update(schema.products)
            .set({ stock: sql`${schema.products.stock} + ${item.quantity}` })
            .where(eq(schema.products.id, product.id));
          await tx.insert(schema.stockMovements).values({
            productId: product.id, movementType: "cancelled_order_restock", quantityChange: item.quantity,
            referenceType: "order", referenceId: id, notes: "Stock returned after order cancellation", createdAt: now,
          });
        }
        await tx.insert(schema.orderEvents).values({
          orderId: id, status, title: "Order cancelled",
          description: "The order was cancelled and stock was returned.", createdAt: now,
        });
        return true;
      });
      if (!cancelled) return c.json({ error: "The order status changed while this update was being saved. Refresh and try again." }, 409);
      const actor = await getAuthenticatedStaff(c.req.header("Authorization"));
      await recordStaffAudit(actor, "order_status_updated", "order", id, { from: current.status, to: status, collectionHandover: false });
      return c.json({ success: true }, 200);
    }
    const now = new Date();
    const title = status === "ready_for_pickup" ? "Ready for collection" :
      status === "out_for_delivery" ? "Out for delivery" :
      status === "delivered" ? "Order handed over" :
      status === "preparing" ? "Order being prepared" : "Order confirmed";
    const transitioned = await db.transaction(async (tx) => {
      const [updated] = await tx.update(schema.orders).set({ status, updatedAt: now })
        .where(and(eq(schema.orders.id, id), eq(schema.orders.status, current.status)))
        .returning({ id: schema.orders.id });
      if (!updated) return false;
      await tx.insert(schema.orderEvents).values({
        orderId: id, status, title,
        description: status === "ready_for_pickup" ? "Your groceries are ready. Use the collection code shown in your order to collect them." : null,
        createdAt: now,
      });
      return true;
    });
    if (!transitioned) return c.json({ error: "The order status changed while this update was being saved. Refresh and try again." }, 409);
    const actor = await getAuthenticatedStaff(c.req.header("Authorization"));
    await recordStaffAudit(actor, "order_status_updated", "order", id, {
      from: current.status, to: status, collectionHandover: current.fulfilmentType === "pickup" && status === "delivered",
    });
    return c.json({ success: true }, 200);
  });
