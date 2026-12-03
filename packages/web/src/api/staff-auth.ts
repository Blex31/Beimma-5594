import { createHash, pbkdf2Sync, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { and, eq, desc } from "drizzle-orm";
import { Hono, type Context, type Next } from "hono";
import { db } from "./database";
import * as schema from "./database/schema";

const SESSION_HOURS = 12;
const PASSWORD_ITERATIONS = 210_000;
const STAFF_ROLES = ["owner", "admin", "procurement", "fulfilment", "viewer"] as const;
export type StaffRole = typeof STAFF_ROLES[number];
export type StaffAccount = typeof schema.staffAccounts.$inferSelect;

const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

const clean = (value: unknown, max = 160) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function hashPassword(password: string) {
  const salt = randomBytes(16);
  const derived = pbkdf2Sync(password, salt, PASSWORD_ITERATIONS, 32, "sha256");
  return `pbkdf2$${PASSWORD_ITERATIONS}$${salt.toString("hex")}$${derived.toString("hex")}`;
}

function verifyPassword(password: string, stored: string) {
  const [algorithm, iterationsText, saltHex, hashHex] = stored.split("$");
  const iterations = Number(iterationsText);
  if (algorithm !== "pbkdf2" || !Number.isInteger(iterations) || iterations < 100_000 || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = pbkdf2Sync(password, Buffer.from(saltHex, "hex"), iterations, expected.length, "sha256");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function digestToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function bearerToken(authorization?: string) {
  if (!authorization?.startsWith("Bearer ")) return "";
  return authorization.slice(7).trim();
}

export function publicStaff(staff: StaffAccount) {
  const { passwordHash: _passwordHash, ...safeStaff } = staff;
  return safeStaff;
}

export async function getAuthenticatedStaff(authorization?: string): Promise<StaffAccount | null> {
  const token = bearerToken(authorization);
  if (!token) return null;
  const [session] = await db.select().from(schema.staffSessions)
    .where(eq(schema.staffSessions.tokenHash, digestToken(token))).limit(1);
  if (!session || session.expiresAt.getTime() <= Date.now()) return null;
  const [staff] = await db.select().from(schema.staffAccounts)
    .where(eq(schema.staffAccounts.id, session.staffId)).limit(1);
  if (!staff || !staff.isActive) return null;
  return staff;
}

export async function recordStaffAudit(
  staff: Pick<StaffAccount, "id" | "email"> | null,
  action: string,
  entityType: string,
  entityId?: string | number | null,
  metadata?: Record<string, unknown>,
) {
  await db.insert(schema.staffAuditLogs).values({
    staffId: staff?.id ?? null,
    staffEmail: staff?.email ?? "system",
    action,
    entityType,
    entityId: entityId == null ? null : String(entityId),
    metadataJson: metadata ? JSON.stringify(metadata) : null,
    createdAt: new Date(),
  });
}

export async function ensureInitialStaffAccount(): Promise<void> {
  const email = clean(process.env.BEIMMA_BOOTSTRAP_ADMIN_EMAIL, 160).toLowerCase();
  const password = process.env.BEIMMA_BOOTSTRAP_ADMIN_PASSWORD || "";
  const fullName = clean(process.env.BEIMMA_BOOTSTRAP_ADMIN_NAME, 100);
  if (!email && !password && !fullName) return;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fullName || password.length < 14) {
    throw new Error("Bootstrap staff provisioning requires BEIMMA_BOOTSTRAP_ADMIN_NAME, a valid BEIMMA_BOOTSTRAP_ADMIN_EMAIL and a password of at least 14 characters.");
  }

  const existing = await db.select({ id: schema.staffAccounts.id }).from(schema.staffAccounts).limit(1);
  if (existing.length) return;

  const now = new Date();
  try {
    await db.transaction(async (tx) => {
      const inside = await tx.select({ id: schema.staffAccounts.id }).from(schema.staffAccounts).limit(1);
      if (inside.length) return;
      await tx.insert(schema.staffAccounts).values({
        id: randomUUID(),
        fullName,
        email,
        passwordHash: hashPassword(password),
        role: "owner",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
      await tx.insert(schema.staffAuditLogs).values({
        staffId: null,
        staffEmail: email,
        action: "bootstrap_owner_created",
        entityType: "staff_account",
        metadataJson: JSON.stringify({ role: "owner", provisionedBy: "environment" }),
        createdAt: now,
      });
    });
  } catch (error) {
    // A second server instance may win the first-owner insert race. Only suppress
    // a unique collision when an owner row now exists.
    const after = await db.select({ id: schema.staffAccounts.id }).from(schema.staffAccounts).limit(1);
    if (!after.length) throw error;
  }
}

function rateKeys(email: string, ip: string) {
  return [`email:${email}`, `ip:${ip}`];
}

function retryAfter(email: string, ip: string) {
  const now = Date.now();
  let retry = 0;
  for (const key of rateKeys(email, ip)) {
    const bucket = loginAttempts.get(key);
    if (!bucket) continue;
    if (bucket.resetAt <= now) {
      loginAttempts.delete(key);
      continue;
    }
    const limit = key.startsWith("email:") ? 5 : 20;
    if (bucket.count >= limit) retry = Math.max(retry, Math.ceil((bucket.resetAt - now) / 1000));
  }
  return retry;
}

function recordLoginFailure(email: string, ip: string) {
  const now = Date.now();
  for (const key of rateKeys(email, ip)) {
    const bucket = loginAttempts.get(key);
    if (!bucket || bucket.resetAt <= now) {
      loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    } else {
      bucket.count += 1;
    }
  }
}

function clearLoginFailures(email: string, ip: string) {
  for (const key of rateKeys(email, ip)) loginAttempts.delete(key);
}

export async function requireStaff(c: Context, next: Next) {
  const staff = await getAuthenticatedStaff(c.req.header("Authorization"));
  if (!staff) return c.json({ error: "A valid staff sign-in is required." }, 401);
  await next();
}

export function requireStaffRoles(...roles: StaffRole[]) {
  return async (c: Context, next: Next) => {
    const staff = await getAuthenticatedStaff(c.req.header("Authorization"));
    if (!staff) return c.json({ error: "A valid staff sign-in is required." }, 401);
    if (roles.length && !roles.includes(staff.role as StaffRole)) {
      return c.json({ error: "Your staff role does not have permission for this action." }, 403);
    }
    await next();
  };
}

async function createStaffSession(staffId: string) {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_HOURS * 60 * 60 * 1000);
  await db.insert(schema.staffSessions).values({
    id: randomUUID(),
    staffId,
    tokenHash: digestToken(token),
    expiresAt,
    createdAt: now,
  });
  return token;
}

const canAssignRoles: StaffRole[] = ["owner", "admin", "procurement", "fulfilment", "viewer"];

export const staffAuth = new Hono()
  .post("/login", async (c) => {
    const body = await c.req.json().catch(() => null);
    const email = clean(body?.email, 160).toLowerCase();
    const password = typeof body?.password === "string" ? body.password : "";
    if (!email || !password) return c.json({ error: "Enter your staff email and password." }, 400);
    const ip = c.req.header("cf-connecting-ip") || c.req.header("x-real-ip") || "unknown";
    const retry = retryAfter(email, ip);
    if (retry > 0) {
      c.header("Retry-After", String(retry));
      return c.json({ error: "Too many staff sign-in attempts. Try again after the cooldown." }, 429);
    }

    const [staff] = await db.select().from(schema.staffAccounts)
      .where(eq(schema.staffAccounts.email, email)).limit(1);
    if (!staff || !staff.isActive || !verifyPassword(password, staff.passwordHash)) {
      recordLoginFailure(email, ip);
      return c.json({ error: "Email or password is incorrect." }, 401);
    }
    clearLoginFailures(email, ip);

    const now = new Date();
    const token = await createStaffSession(staff.id);
    await db.update(schema.staffAccounts).set({ lastLoginAt: now, updatedAt: now })
      .where(eq(schema.staffAccounts.id, staff.id));
    await recordStaffAudit(staff, "staff_login", "staff_account", staff.id);
    return c.json({ token, staff: publicStaff({ ...staff, lastLoginAt: now, updatedAt: now }) }, 200);
  })
  .get("/me", async (c) => {
    const staff = await getAuthenticatedStaff(c.req.header("Authorization"));
    if (!staff) return c.json({ error: "Staff session expired. Sign in again." }, 401);
    return c.json({ staff: publicStaff(staff) }, 200);
  })
  .post("/logout", async (c) => {
    const token = bearerToken(c.req.header("Authorization"));
    if (token) {
      const [session] = await db.select().from(schema.staffSessions)
        .where(eq(schema.staffSessions.tokenHash, digestToken(token))).limit(1);
      if (session) {
        const [staff] = await db.select().from(schema.staffAccounts)
          .where(eq(schema.staffAccounts.id, session.staffId)).limit(1);
        await db.delete(schema.staffSessions).where(eq(schema.staffSessions.id, session.id));
        if (staff) await recordStaffAudit(staff, "staff_logout", "staff_account", staff.id);
      }
    }
    return c.json({ success: true }, 200);
  })
  .get("/audit-logs", requireStaffRoles("owner"), async (c) => {
    const logs = await db.select().from(schema.staffAuditLogs)
      .orderBy(desc(schema.staffAuditLogs.createdAt)).limit(100);
    return c.json({ logs }, 200);
  })
  .get("/users", requireStaffRoles("owner"), async (c) => {
    const users = await db.select().from(schema.staffAccounts).orderBy(schema.staffAccounts.createdAt);
    return c.json({ users: users.map(publicStaff) }, 200);
  })
  .post("/users", requireStaffRoles("owner"), async (c) => {
    const actor = await getAuthenticatedStaff(c.req.header("Authorization"));
    const body = await c.req.json().catch(() => null);
    const fullName = clean(body?.fullName, 100);
    const email = clean(body?.email, 160).toLowerCase();
    const password = typeof body?.password === "string" ? body.password : "";
    const role = clean(body?.role, 40) as StaffRole;
    if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return c.json({ error: "Enter the staff member's name and a valid email address." }, 400);
    }
    if (password.length < 14) return c.json({ error: "Staff passwords must be at least 14 characters." }, 400);
    if (!canAssignRoles.includes(role)) return c.json({ error: "Choose a valid staff role." }, 400);
    if (role === "owner" && actor?.role !== "owner") return c.json({ error: "Only an owner can create another owner." }, 403);
    const id = randomUUID();
    const now = new Date();
    try {
      const [created] = await db.insert(schema.staffAccounts).values({
        id, fullName, email, passwordHash: hashPassword(password), role,
        isActive: true, createdAt: now, updatedAt: now,
      }).returning();
      if (actor) await recordStaffAudit(actor, "staff_account_created", "staff_account", id, { role, email });
      return c.json({ staff: created ? publicStaff(created) : null }, 201);
    } catch (error) {
      if (String(error).toLowerCase().includes("unique")) return c.json({ error: "A staff account with this email already exists." }, 409);
      throw error;
    }
  })
  .patch("/users/:id", requireStaffRoles("owner"), async (c) => {
    const actor = await getAuthenticatedStaff(c.req.header("Authorization"));
    const id = c.req.param("id") || "";
    if (!id) return c.json({ error: "Staff account not found." }, 404);
    const body = await c.req.json().catch(() => null);
    const [target] = await db.select().from(schema.staffAccounts).where(eq(schema.staffAccounts.id, id)).limit(1);
    if (!target) return c.json({ error: "Staff account not found." }, 404);
    const updates: Partial<typeof schema.staffAccounts.$inferInsert> = {};
    if (body?.role !== undefined) {
      const role = clean(body.role, 40) as StaffRole;
      if (!canAssignRoles.includes(role)) return c.json({ error: "Choose a valid staff role." }, 400);
      updates.role = role;
    }
    if (body?.isActive !== undefined) {
      if (typeof body.isActive !== "boolean") return c.json({ error: "isActive must be true or false." }, 400);
      if (target.id === actor?.id && body.isActive === false) return c.json({ error: "You cannot deactivate your own staff account." }, 409);
      updates.isActive = body.isActive;
    }
    if (!Object.keys(updates).length) return c.json({ error: "Choose a role or account status to update." }, 400);
    const nextRole = String(updates.role ?? target.role);
    const nextActive = Boolean(updates.isActive ?? target.isActive);
    if (target.role === "owner" && (!nextActive || nextRole !== "owner")) {
      const owners = await db.select().from(schema.staffAccounts)
        .where(and(eq(schema.staffAccounts.role, "owner"), eq(schema.staffAccounts.isActive, true)));
      if (owners.length <= 1) return c.json({ error: "The last active owner cannot be deactivated or demoted." }, 409);
    }
    updates.updatedAt = new Date();
    await db.update(schema.staffAccounts).set(updates).where(eq(schema.staffAccounts.id, id));
    if (actor) await recordStaffAudit(actor, "staff_account_updated", "staff_account", id, {
      changes: { ...(updates.role ? { role: updates.role } : {}), ...(updates.isActive !== undefined ? { isActive: updates.isActive } : {}) },
    });
    return c.json({ success: true }, 200);
  });
