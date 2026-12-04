import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq } from "drizzle-orm";
import { requireStaffRoles, getAuthenticatedStaff, recordStaffAudit } from "../staff-auth";

export const riders = new Hono()
  .use("*", requireStaffRoles("owner", "admin", "fulfilment"))
  .get("/", async (c) => {
    const allRiders = await db.select().from(schema.riders);
    const enriched = await Promise.all(allRiders.map(async (r) => {
      const [loc] = await db.select().from(schema.riderLocations).where(eq(schema.riderLocations.riderId, r.id));
      return { ...r, location: loc };
    }));
    return c.json({ riders: enriched }, 200);
  })
  .get("/:id/location", async (c) => {
    const riderId = parseInt(c.req.param("id"));
    const [loc] = await db.select().from(schema.riderLocations).where(eq(schema.riderLocations.riderId, riderId));
    return c.json({ location: loc || null }, 200);
  })
  .patch("/:id/location", async (c) => {
    const riderId = Number(c.req.param("id"));
    if (!Number.isInteger(riderId) || riderId < 1) return c.json({ error: "Invalid rider ID." }, 400);
    const body = await c.req.json().catch(() => null);
    const lat = Number(body?.lat);
    const lng = Number(body?.lng);
    const heading = body?.heading === undefined ? 0 : Number(body.heading);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180 ||
        !Number.isFinite(heading) || heading < 0 || heading >= 360) {
      return c.json({ error: "Enter valid latitude, longitude and heading values." }, 400);
    }
    const [rider] = await db.select({ id: schema.riders.id }).from(schema.riders).where(eq(schema.riders.id, riderId)).limit(1);
    if (!rider) return c.json({ error: "Rider not found." }, 404);

    const [existing] = await db.select().from(schema.riderLocations).where(eq(schema.riderLocations.riderId, riderId));
    if (existing) {
      await db.update(schema.riderLocations)
        .set({ lat, lng, heading, updatedAt: new Date() })
        .where(eq(schema.riderLocations.riderId, riderId));
    } else {
      await db.insert(schema.riderLocations).values({ riderId, lat, lng, heading: heading || 0 });
    }
    return c.json({ success: true }, 200);
  })
  .patch("/:id/status", async (c) => {
    const riderId = parseInt(c.req.param("id"));
    const { status } = await c.req.json();
    if (!["available", "busy", "offline"].includes(status)) return c.json({ error: "Choose available, busy or offline." }, 400);
    const [rider] = await db.select().from(schema.riders).where(eq(schema.riders.id, riderId)).limit(1);
    if (!rider) return c.json({ error: "Rider not found." }, 404);
    await db.update(schema.riders).set({ status }).where(eq(schema.riders.id, riderId));
    const actor = await getAuthenticatedStaff(c.req.header("Authorization"));
    await recordStaffAudit(actor, "rider_status_updated", "rider", riderId, { from: rider.status, to: status });
    return c.json({ success: true }, 200);
  });
