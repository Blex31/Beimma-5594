import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq } from "drizzle-orm";
import { getAuthenticatedCustomer } from "../auth";

const clean = (value: unknown, max = 160) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

export const business = new Hono()
  .post("/quote-requests", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    if (!customer) return c.json({ error: "Sign in with your business or organisation account to request bulk pricing." }, 401);
    if (customer.accountType !== "organisation") {
      return c.json({ error: "Bulk quotation requests are available to business and organisation accounts after registration." }, 403);
    }

    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return c.json({ error: "Enter your business quote details." }, 400);
    // Registered business details are authoritative; the request cannot spoof another business identity.
    const businessName = clean(customer.businessName || body?.businessName, 120);
    const contactName = clean(customer.fullName || body?.contactName, 100);
    const phone = clean(customer.phone || body?.phone, 30);
    const location = clean(customer.businessLocation || body?.location, 160);
    const fulfilment = body?.fulfilment === "pickup" ? "pickup" : "delivery";
    const notes = clean(body?.notes, 1000);
    const lines = Array.isArray(body?.items) ? body.items : [];
    const digits = phone.replace(/[^0-9]/g, "");

    if (!businessName || !contactName || digits.length < 9 || digits.length > 15 || !location) {
      return c.json({ error: "Enter your business name, contact name, a valid phone number and market/town." }, 400);
    }
    if (lines.length === 0 || lines.length > 30) {
      return c.json({ error: "Add between 1 and 30 products to your restock list." }, 400);
    }

    const prepared: Array<{ productId: number; name: string; unit: string; quantity: number }> = [];
    for (const line of lines) {
      const productId = Number(line?.productId);
      const quantity = Number(line?.quantity);
      if (!Number.isInteger(productId) || productId < 1 || !Number.isFinite(quantity) || quantity <= 0 || quantity > 100000) {
        return c.json({ error: "Every restock line needs a valid product and positive quantity." }, 400);
      }
      const [product] = await db.select().from(schema.products).where(eq(schema.products.id, productId));
      if (!product) return c.json({ error: "A product on your restock list is no longer available." }, 404);
      prepared.push({ productId, name: product.name, unit: product.unit, quantity });
    }

    const now = new Date();
    const reference = "BEM-BQ-" + now.getTime().toString(36).toUpperCase();
    const request = await db.transaction(async (tx) => {
      const [created] = await tx.insert(schema.businessQuoteRequests).values({
        reference, customerId: customer.id, businessName, contactName, phone, location, fulfilment,
        notes: notes || null, status: "pending", createdAt: now,
      }).returning();
      await tx.insert(schema.businessQuoteItems).values(prepared.map((line) => ({
        quoteRequestId: created.id, productId: line.productId,
        productNameSnapshot: line.name, unit: line.unit, quantityRequested: line.quantity,
      })));
      return created;
    });

    return c.json({
      success: true,
      request: { reference: request.reference, status: request.status, submittedAt: request.createdAt, itemCount: prepared.length },
      message: "Your bulk enquiry has been received. Beimma will contact you to confirm availability, pricing and fulfilment.",
    }, 201);
  });
