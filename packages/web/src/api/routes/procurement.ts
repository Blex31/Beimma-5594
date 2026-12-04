import { Hono } from "hono";
import { desc, eq, sql, and } from "drizzle-orm";
import { db } from "../database";
import * as schema from "../database/schema";
import { requireStaffRoles, getAuthenticatedStaff, recordStaffAudit } from "../staff-auth";

const textValue = (value: unknown) => typeof value === "string" ? value.trim() : "";
const numberValue = (value: unknown) => Number(value);
const money = (value: unknown) => Number.isFinite(numberValue(value)) && numberValue(value) >= 0 ? numberValue(value) : null;

export const procurement = new Hono()
  .use("*", requireStaffRoles("owner", "admin", "procurement"))
  .get("/suppliers", async (c) => {
    const suppliers = await db.select().from(schema.suppliers).orderBy(desc(schema.suppliers.createdAt));
    return c.json({ suppliers });
  })
  .post("/suppliers", async (c) => {
    const body = await c.req.json();
    const name = textValue(body?.name);
    const phone = textValue(body?.phone);
    if (!name || !phone) return c.json({ error: "Supplier name and phone are required." }, 400);
    const [supplier] = await db.insert(schema.suppliers).values({
      name, phone, contactPerson: textValue(body?.contactPerson) || null,
      email: textValue(body?.email) || null, location: textValue(body?.location) || null,
      supplierType: textValue(body?.supplierType) || "producer",
      paymentTerms: textValue(body?.paymentTerms) || "cash_on_delivery",
      notes: textValue(body?.notes) || null,
    }).returning();
    const actor = await getAuthenticatedStaff(c.req.header("Authorization"));
    await recordStaffAudit(actor, "supplier_created", "supplier", supplier?.id, { name: supplier?.name });
    return c.json({ supplier }, 201);
  })
  .get("/purchase-orders", async (c) => {
    const rows = await db.select().from(schema.purchaseOrders).orderBy(desc(schema.purchaseOrders.createdAt));
    const purchaseOrders = await Promise.all(rows.map(async (po) => {
      const [supplier] = await db.select().from(schema.suppliers).where(eq(schema.suppliers.id, po.supplierId));
      const items = await db.select().from(schema.purchaseOrderItems).where(eq(schema.purchaseOrderItems.purchaseOrderId, po.id));
      return { ...po, supplier, items };
    }));
    return c.json({ purchaseOrders });
  })
  .post("/purchase-orders", async (c) => {
    const body = await c.req.json();
    const supplierId = Number(body?.supplierId);
    const items = Array.isArray(body?.items) ? body.items : [];
    if (!Number.isInteger(supplierId) || supplierId < 1 || items.length === 0) {
      return c.json({ error: "Select a supplier and add at least one product line." }, 400);
    }
    const [supplier] = await db.select().from(schema.suppliers).where(eq(schema.suppliers.id, supplierId));
    if (!supplier || supplier.status !== "active") return c.json({ error: "Active supplier not found." }, 404);

    const lines: Array<{ productId: number; name: string; unit: string; quantity: number; unitCost: number; lineTotal: number }> = [];
    for (const item of items) {
      const productId = Number(item?.productId);
      const quantity = Number(item?.quantity);
      const unitCost = money(item?.unitCost);
      if (!Number.isInteger(productId) || productId < 1 || !Number.isFinite(quantity) || quantity <= 0 || unitCost === null) {
        return c.json({ error: "Each line needs a product, positive quantity and non-negative unit cost." }, 400);
      }
      const [product] = await db.select().from(schema.products).where(eq(schema.products.id, productId));
      if (!product) return c.json({ error: "A selected product does not exist." }, 404);
      lines.push({ productId, name: product.name, unit: product.unit, quantity, unitCost, lineTotal: quantity * unitCost });
    }

    const transportCost = money(body?.transportCost ?? 0);
    const otherCosts = money(body?.otherCosts ?? 0);
    if (transportCost === null || otherCosts === null) return c.json({ error: "Additional costs cannot be negative." }, 400);
    const expected = textValue(body?.expectedDelivery);
    const expectedDate = expected ? new Date(expected) : null;
    if (expectedDate && Number.isNaN(expectedDate.getTime())) return c.json({ error: "Expected delivery date is invalid." }, 400);
    const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
    const now = new Date();
    const poNumber = "BEM-PO-" + now.getTime();

    const po = await db.transaction(async (tx) => {
      const [created] = await tx.insert(schema.purchaseOrders).values({
        poNumber, supplierId, status: "ordered", expectedDelivery: expectedDate,
        subtotal, transportCost, otherCosts, totalCost: subtotal + transportCost + otherCosts,
        notes: textValue(body?.notes) || null, createdAt: now, updatedAt: now,
      }).returning();
      await tx.insert(schema.purchaseOrderItems).values(lines.map((line) => ({
        purchaseOrderId: created.id, productId: line.productId, productNameSnapshot: line.name,
        unit: line.unit, quantityOrdered: line.quantity, quantityReceived: 0,
        unitCost: line.unitCost, lineTotal: line.lineTotal,
      })));
      return created;
    });
    const actor = await getAuthenticatedStaff(c.req.header("Authorization"));
    await recordStaffAudit(actor, "purchase_order_created", "purchase_order", po.id, { poNumber, supplierId, lineCount: lines.length, totalCost: po.totalCost });
    return c.json({ purchaseOrder: po }, 201);
  })
  .post("/purchase-orders/:id/receive", async (c) => {
    const id = Number(c.req.param("id"));
    if (!Number.isInteger(id) || id < 1) return c.json({ error: "Invalid purchase order." }, 400);
    const body = await c.req.json();
    const receivedBy = textValue(body?.receivedBy);
    const receivedLines = Array.isArray(body?.items) ? body.items : [];
    if (!receivedBy || receivedLines.length === 0) return c.json({ error: "Receiver name and received lines are required." }, 400);

    const [po] = await db.select().from(schema.purchaseOrders).where(eq(schema.purchaseOrders.id, id));
    if (!po) return c.json({ error: "Purchase order not found." }, 404);
    if (po.status === "received" || po.status === "cancelled") return c.json({ error: "This purchase order is already closed." }, 409);
    const poItems = await db.select().from(schema.purchaseOrderItems).where(eq(schema.purchaseOrderItems.purchaseOrderId, id));
    const seen = new Set<number>();
    const lines: Array<{ item: typeof schema.purchaseOrderItems.$inferSelect; accepted: number; rejected: number; batchCode: string | null; reason: string | null }> = [];
    for (const line of receivedLines) {
      const itemId = Number(line?.purchaseOrderItemId);
      if (seen.has(itemId)) return c.json({ error: "A purchase order line can only be received once per goods receipt." }, 400);
      seen.add(itemId);
      const item = poItems.find((candidate) => candidate.id === itemId);
      if (!item) return c.json({ error: "A received line does not belong to this purchase order." }, 400);
      const accepted = Number(line?.quantityAccepted ?? 0);
      const rejected = Number(line?.quantityRejected ?? 0);
      const outstanding = item.quantityOrdered - item.quantityReceived;
      if (!Number.isFinite(accepted) || !Number.isFinite(rejected) || accepted < 0 || rejected < 0 || accepted + rejected <= 0 || accepted + rejected > outstanding + 0.000001) {
        return c.json({ error: "Received quantities exceed the outstanding amount for " + item.productNameSnapshot + "." }, 400);
      }
      lines.push({ item, accepted, rejected, batchCode: textValue(line?.batchCode) || null, reason: textValue(line?.rejectionReason) || null });
    }

    const now = new Date();
    const grnNumber = "BEM-GRN-" + now.getTime();
    try {
      await db.transaction(async (tx) => {
        const [currentPo] = await tx.select().from(schema.purchaseOrders).where(eq(schema.purchaseOrders.id, id)).limit(1);
        if (!currentPo || currentPo.status === "received" || currentPo.status === "cancelled") {
          throw new Error("PURCHASE_ORDER_CLOSED");
        }
        const currentLines = await tx.select().from(schema.purchaseOrderItems)
          .where(eq(schema.purchaseOrderItems.purchaseOrderId, id));
        for (const line of lines) {
          const latest = currentLines.find((candidate) => candidate.id === line.item.id);
          const outstanding = latest ? latest.quantityOrdered - latest.quantityReceived : -1;
          if (!latest || line.accepted + line.rejected > outstanding + 0.000001) {
            throw new Error("PURCHASE_ORDER_RECEIPT_CONFLICT:" + line.item.productNameSnapshot);
          }
        }

        const [receipt] = await tx.insert(schema.goodsReceipts).values({
          grnNumber, purchaseOrderId: id, receivedBy,
          qualityStatus: lines.some((line) => line.rejected > 0) ? "accepted_with_rejections" : "accepted",
          notes: textValue(body?.notes) || null, receivedAt: now,
        }).returning();

        for (const line of lines) {
          await tx.insert(schema.goodsReceiptItems).values({
            goodsReceiptId: receipt.id, purchaseOrderItemId: line.item.id, productId: line.item.productId,
            quantityAccepted: line.accepted, quantityRejected: line.rejected,
            batchCode: line.batchCode, rejectionReason: line.reason,
          });
          const [receivedUpdate] = await tx.update(schema.purchaseOrderItems)
            .set({ quantityReceived: sql`${schema.purchaseOrderItems.quantityReceived} + ${line.accepted + line.rejected}` })
            .where(and(
              eq(schema.purchaseOrderItems.id, line.item.id),
              sql`${schema.purchaseOrderItems.quantityReceived} + ${line.accepted + line.rejected} <= ${schema.purchaseOrderItems.quantityOrdered} + 0.000001`
            ))
            .returning({ id: schema.purchaseOrderItems.id });
          if (!receivedUpdate) throw new Error("PURCHASE_ORDER_RECEIPT_CONFLICT:" + line.item.productNameSnapshot);
          if (line.accepted > 0) {
            const [product] = await tx.select().from(schema.products).where(eq(schema.products.id, line.item.productId));
            if (!product) throw new Error("Product was removed before goods receipt.");
            await tx.update(schema.products)
              .set({ stock: sql`${schema.products.stock} + ${line.accepted}` })
              .where(eq(schema.products.id, product.id));
            await tx.insert(schema.stockMovements).values({
              productId: product.id, movementType: "purchase_receipt", quantityChange: line.accepted,
              unitCost: line.item.unitCost, referenceType: "goods_receipt", referenceId: receipt.id,
              batchCode: line.batchCode, notes: "Received against " + currentPo.poNumber, createdAt: now,
            });
          }
        }
        const refreshed = await tx.select().from(schema.purchaseOrderItems).where(eq(schema.purchaseOrderItems.purchaseOrderId, id));
        const complete = refreshed.every((item) => item.quantityReceived >= item.quantityOrdered - 0.000001);
        await tx.update(schema.purchaseOrders).set({
          status: complete ? "received" : "partially_received", updatedAt: now,
        }).where(eq(schema.purchaseOrders.id, id));
      });
    } catch (error) {
      const message = String(error);
      if (message.includes("PURCHASE_ORDER_CLOSED")) {
        return c.json({ error: "This purchase order has already been closed." }, 409);
      }
      if (message.includes("PURCHASE_ORDER_RECEIPT_CONFLICT")) {
        return c.json({ error: "Another goods receipt changed this purchase-order line. Refresh the order and reconcile the remaining quantity." }, 409);
      }
      throw error;
    }
    const actor = await getAuthenticatedStaff(c.req.header("Authorization"));
    await recordStaffAudit(actor, "goods_receipt_created", "goods_receipt", grnNumber, {
      purchaseOrderId: id,
      receivedBy,
      acceptedQuantity: lines.reduce((sum, line) => sum + line.accepted, 0),
      rejectedQuantity: lines.reduce((sum, line) => sum + line.rejected, 0),
      lineCount: lines.length,
    });
    return c.json({ success: true, grnNumber }, 201);
  })
  .get("/inventory/summary", async (c) => {
    const products = await db.select().from(schema.products);
    const lowStock = products.filter((product) => product.reorderLevel > 0 && product.stock <= product.reorderLevel);
    return c.json({
      productCount: products.length,
      unitsOnHand: products.reduce((sum, product) => sum + product.stock, 0),
      lowStockCount: lowStock.length,
      lowStock,
    });
  })
  .get("/inventory/movements", async (c) => {
    const rows = await db.select().from(schema.stockMovements).orderBy(desc(schema.stockMovements.createdAt)).limit(100);
    const movements = await Promise.all(rows.map(async (row) => {
      const [product] = await db.select({ name: schema.products.name, unit: schema.products.unit })
        .from(schema.products).where(eq(schema.products.id, row.productId));
      return { ...row, product };
    }));
    return c.json({ movements });
  });
