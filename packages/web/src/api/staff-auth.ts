import { timingSafeEqual } from "node:crypto";
import type { Context, Next } from "hono";

/**
 * Temporary shared staff API gate. Keep this secret server-side only.
 * A full staff identity and role system should replace it before broad deployment.
 */
export async function requireStaff(c: Context, next: Next) {
  const expected = (process.env.BEIMMA_STAFF_API_TOKEN || "").trim();
  if (!expected) {
    return c.json({ error: "Staff access is not configured on the API server." }, 503);
  }
  const authorization = c.req.header("Authorization") || "";
  const supplied = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || "";
  const expectedBytes = Buffer.from(expected, "utf8");
  const suppliedBytes = Buffer.from(supplied, "utf8");
  if (!supplied || expectedBytes.length !== suppliedBytes.length || !timingSafeEqual(expectedBytes, suppliedBytes)) {
    return c.json({ error: "Staff authentication is required." }, 401);
  }
  await next();
}
