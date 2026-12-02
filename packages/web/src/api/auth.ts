import { createHash, pbkdf2Sync, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "./database";
import * as schema from "./database/schema";

const SESSION_DAYS = 30;
const PASSWORD_ITERATIONS = 210_000;

export type CustomerAccount = typeof schema.customerAccounts.$inferSelect;
export type CustomerType = "retail" | "mama_mboga";

export function toPublicCustomer(account: CustomerAccount) {
  const { passwordHash: _passwordHash, ...customer } = account;
  return customer;
}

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

export async function getAuthenticatedCustomer(authorization?: string): Promise<CustomerAccount | null> {
  const token = bearerToken(authorization);
  if (!token) return null;
  const [session] = await db.select().from(schema.customerSessions)
    .where(eq(schema.customerSessions.tokenHash, digestToken(token))).limit(1);
  if (!session || session.expiresAt.getTime() <= Date.now()) return null;
  const [customer] = await db.select().from(schema.customerAccounts)
    .where(eq(schema.customerAccounts.id, session.customerId)).limit(1);
  return customer ?? null;
}

async function issueSession(customerId: string) {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(schema.customerSessions).values({
    id: randomUUID(),
    customerId,
    tokenHash: digestToken(token),
    expiresAt,
    createdAt: now,
  });
  return token;
}

export const auth = new Hono()
  .post("/register", async (c) => {
    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return c.json({ error: "Enter your registration details." }, 400);

    const fullName = clean(body.fullName, 100);
    const email = clean(body.email, 160).toLowerCase();
    const phone = clean(body.phone, 30);
    const password = typeof body.password === "string" ? body.password : "";
    const accountType = body.accountType as CustomerType;
    const digits = phone.replace(/[^0-9]/g, "");
    const businessName = clean(body.businessName, 120);
    const businessType = clean(body.businessType, 80);
    const businessLocation = clean(body.businessLocation, 160);

    if (fullName.length < 2) return c.json({ error: "Enter your full name." }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return c.json({ error: "Enter a valid email address." }, 400);
    if (digits.length < 9 || digits.length > 15) return c.json({ error: "Enter a valid phone number." }, 400);
    if (password.length < 8 || password.length > 128) return c.json({ error: "Your password must be at least 8 characters." }, 400);
    if (accountType !== "retail" && accountType !== "mama_mboga") {
      return c.json({ error: "Choose whether you are registering for home retail or business shopping." }, 400);
    }
    if (accountType === "mama_mboga" && (!businessName || !businessType || !businessLocation)) {
      return c.json({ error: "Add your shop name, business type and market or town." }, 400);
    }

    const [existing] = await db.select({ id: schema.customerAccounts.id })
      .from(schema.customerAccounts).where(eq(schema.customerAccounts.email, email)).limit(1);
    if (existing) return c.json({ error: "An account with this email already exists. Sign in instead." }, 409);

    const now = new Date();
    const id = randomUUID();
    try {
      const [customer] = await db.insert(schema.customerAccounts).values({
        id, fullName, email, phone,
        passwordHash: hashPassword(password),
        accountType,
        businessName: accountType === "mama_mboga" ? businessName : null,
        businessType: accountType === "mama_mboga" ? businessType : null,
        businessLocation: accountType === "mama_mboga" ? businessLocation : null,
        approvalStatus: accountType === "mama_mboga" ? "pending_review" : "not_required",
        createdAt: now, updatedAt: now,
      }).returning();

      const token = await issueSession(customer.id);
      return c.json({ token, user: toPublicCustomer(customer) }, 201);
    } catch (error) {
      if (String(error).toLowerCase().includes("unique")) {
        return c.json({ error: "An account with this email already exists. Sign in instead." }, 409);
      }
      throw error;
    }
  })
  .post("/login", async (c) => {
    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    const email = clean(body?.email, 160).toLowerCase();
    const password = typeof body?.password === "string" ? body.password : "";
    if (!email || !password) return c.json({ error: "Enter your email and password." }, 400);

    const [customer] = await db.select().from(schema.customerAccounts)
      .where(eq(schema.customerAccounts.email, email)).limit(1);
    if (!customer || !verifyPassword(password, customer.passwordHash)) {
      return c.json({ error: "Email or password is incorrect." }, 401);
    }

    const token = await issueSession(customer.id);
    return c.json({ token, user: toPublicCustomer(customer) }, 200);
  })
  .get("/me", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    if (!customer) return c.json({ error: "Sign in to continue." }, 401);
    return c.json({ user: toPublicCustomer(customer) }, 200);
  })
  .post("/logout", async (c) => {
    const token = bearerToken(c.req.header("Authorization"));
    if (token) {
      await db.delete(schema.customerSessions).where(eq(schema.customerSessions.tokenHash, digestToken(token)));
    }
    return c.json({ success: true }, 200);
  });
