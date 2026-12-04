import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { and, eq } from "drizzle-orm";
import { getAuthenticatedCustomer } from "../auth";

const clean = (value: unknown, max = 180) => typeof value === "string" ? value.trim().slice(0, max) : "";

export const addresses = new Hono()
  .get("/", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    if (!customer) return c.json({ error: "Sign in to view saved addresses." }, 401);
    const rows = await db.select().from(schema.addresses).where(eq(schema.addresses.userId, customer.id));
    return c.json({ addresses: rows }, 200);
  })
  .post("/", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    if (!customer) return c.json({ error: "Sign in to save an address." }, 401);
    const body = await c.req.json().catch(() => null);
    const street = clean(body?.street, 180);
    const city = clean(body?.city, 100);
    const label = clean(body?.label, 50) || "Home";
    const area = clean(body?.area, 100);
    const instructions = clean(body?.instructions, 500);
    if (!street || !city) return c.json({ error: "Enter the street or estate and town." }, 400);
    if (body?.isDefault === true) {
      await db.update(schema.addresses).set({ isDefault: false }).where(eq(schema.addresses.userId, customer.id));
    }
    const [address] = await db.insert(schema.addresses).values({
      userId: customer.id, label, street, city, area: area || null,
      instructions: instructions || null,
      isDefault: body?.isDefault === true,
      lat: Number.isFinite(Number(body?.lat)) ? Number(body.lat) : null,
      lng: Number.isFinite(Number(body?.lng)) ? Number(body.lng) : null,
      createdAt: new Date(),
    }).returning();
    return c.json({ address }, 201);
  })
  .delete("/:id", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    if (!customer) return c.json({ error: "Sign in to remove a saved address." }, 401);
    const id = Number(c.req.param("id"));
    if (!Number.isInteger(id) || id < 1) return c.json({ error: "Invalid address ID." }, 400);
    await db.delete(schema.addresses).where(and(eq(schema.addresses.id, id), eq(schema.addresses.userId, customer.id)));
    return c.json({ success: true }, 200);
  });
