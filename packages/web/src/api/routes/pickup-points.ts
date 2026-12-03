import { Hono } from "hono";
import { and, eq, ne } from "drizzle-orm";
import { db } from "../database";
import * as schema from "../database/schema";
import { requireStaff } from "../staff-auth";

const slots = ["09:00-11:00", "11:00-13:00", "13:00-15:00", "15:00-17:00"];
const clean = (value: unknown, max = 160) => typeof value === "string" ? value.trim().slice(0, max) : "";

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export const pickupPoints = new Hono()
  .get("/", async (c) => {
    const county = clean(c.req.query("county"), 80).toLowerCase();
    const town = clean(c.req.query("town"), 80).toLowerCase();
    const all = await db.select().from(schema.pickupPoints).where(eq(schema.pickupPoints.isActive, true));
    const points = all.filter((point) =>
      (!county || point.county.toLowerCase().includes(county)) &&
      (!town || point.town.toLowerCase().includes(town))
    );
    return c.json({ pickupPoints: points }, 200);
  })
  .get("/:id/availability", async (c) => {
    const id = Number(c.req.param("id"));
    const date = c.req.query("date") || "";
    if (!Number.isInteger(id) || id < 1 || !validDate(date)) return c.json({ error: "Choose a valid pickup point and collection date." }, 400);
    const [point] = await db.select().from(schema.pickupPoints).where(eq(schema.pickupPoints.id, id)).limit(1);
    if (!point || !point.isActive) return c.json({ error: "Pickup point is unavailable." }, 404);
    const bookings = await db.select({
      pickupSlot: schema.orders.pickupSlot,
    }).from(schema.orders).where(and(
      eq(schema.orders.pickupPointId, id),
      eq(schema.orders.pickupDate, date),
      ne(schema.orders.status, "cancelled")
    ));
    const availability = slots.map((slot) => {
      const booked = bookings.filter((booking) => booking.pickupSlot === slot).length;
      return { slot, booked, capacity: point.capacityPerSlot, remaining: Math.max(0, point.capacityPerSlot - booked), available: booked < point.capacityPerSlot };
    });
    return c.json({ date, pickupPoint: point, slots: availability }, 200);
  })
  .post("/", requireStaff, async (c) => {
    const body = await c.req.json().catch(() => null);
    const name = clean(body?.name, 120);
    const county = clean(body?.county, 80);
    const town = clean(body?.town, 80);
    const address = clean(body?.address, 240);
    const capacityPerSlot = Number(body?.capacityPerSlot ?? 20);
    if (!name || !county || !town || !address || !Number.isInteger(capacityPerSlot) || capacityPerSlot < 1 || capacityPerSlot > 1000) {
      return c.json({ error: "Enter the pickup point name, county, town, address and a valid slot capacity." }, 400);
    }
    const [point] = await db.insert(schema.pickupPoints).values({
      name, county, town, address, area: clean(body?.area, 100) || null,
      phone: clean(body?.phone, 30) || null, instructions: clean(body?.instructions, 500) || null,
      capacityPerSlot, isActive: true, createdAt: new Date(),
    }).returning();
    return c.json({ pickupPoint: point }, 201);
  })
  .patch("/:id", requireStaff, async (c) => {
    const id = Number(c.req.param("id"));
    if (!Number.isInteger(id) || id < 1) return c.json({ error: "Invalid pickup point ID." }, 400);
    const body = await c.req.json().catch(() => null);
    const updates: Record<string, unknown> = {};
    for (const key of ["name", "county", "town", "area", "address", "phone", "instructions"] as const) {
      if (body?.[key] !== undefined) updates[key] = clean(body[key], key === "address" ? 240 : 160) || null;
    }
    if (body?.isActive !== undefined) updates.isActive = body.isActive === true;
    if (body?.capacityPerSlot !== undefined) {
      const value = Number(body.capacityPerSlot);
      if (!Number.isInteger(value) || value < 1 || value > 1000) return c.json({ error: "Pickup slot capacity must be from 1 to 1,000." }, 400);
      updates.capacityPerSlot = value;
    }
    await db.update(schema.pickupPoints).set(updates).where(eq(schema.pickupPoints.id, id));
    return c.json({ success: true }, 200);
  });
