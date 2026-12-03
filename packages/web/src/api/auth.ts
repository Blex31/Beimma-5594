import { createHash, pbkdf2Sync, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "./database";
import * as schema from "./database/schema";
import { encryptIdentifier } from "./lib/data-protection";

const SESSION_DAYS = 30;
const PASSWORD_ITERATIONS = 210_000;

export type CustomerAccount = typeof schema.customerAccounts.$inferSelect;
export type CustomerType = "individual" | "organisation";

export function toPublicCustomer(account: CustomerAccount) {
  const { passwordHash: _passwordHash, ...customer } = account;
  return customer;
}

const clean = (value: unknown, max = 160) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function loginRateKey(email: string, ip: string) {
  return [`email:${email}`, `ip:${ip}`];
}

function loginRetryAfter(email: string, ip: string): number {
  const now = Date.now();
  let retry = 0;
  for (const key of loginRateKey(email, ip)) {
    const bucket = loginAttempts.get(key);
    if (!bucket) continue;
    if (bucket.resetAt <= now) {
      loginAttempts.delete(key);
      continue;
    }
    const limit = key.startsWith("email:") ? 5 : 25;
    if (bucket.count >= limit) retry = Math.max(retry, Math.ceil((bucket.resetAt - now) / 1000));
  }
  return retry;
}

function recordLoginFailure(email: string, ip: string) {
  const now = Date.now();
  for (const key of loginRateKey(email, ip)) {
    const bucket = loginAttempts.get(key);
    if (!bucket || bucket.resetAt <= now) {
      loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    } else {
      bucket.count += 1;
    }
  }
}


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
    const submittedType = clean(body.accountType, 40);
    // Accept the old values for clients that have not updated yet, but store the new model.
    const accountType: CustomerType | null =
      submittedType === "individual" || submittedType === "retail" ? "individual" :
      submittedType === "organisation" || submittedType === "mama_mboga" ? "organisation" : null;
    const digits = phone.replace(/[^0-9]/g, "");
    const businessName = clean(body.businessName, 120);
    const organisationType = clean(body.organisationType || body.businessType, 80);
    const businessLocation = clean(body.businessLocation, 160);
    const legalForm = clean(body.legalForm, 60) || "not_stated";
    const identifierType = clean(body.identifierType, 60);
    const identifierValue = clean(body.identifierValue, 100);
    const identifierIssuer = clean(body.identifierIssuer, 100);

    if (fullName.length < 2) return c.json({ error: "Enter your full name." }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return c.json({ error: "Enter a valid email address." }, 400);
    if (digits.length < 9 || digits.length > 15) return c.json({ error: "Enter a valid phone number." }, 400);
    if (password.length < 8 || password.length > 128) return c.json({ error: "Your password must be at least 8 characters." }, 400);
    if (!accountType) return c.json({ error: "Choose an individual or organisation account." }, 400);
    if (accountType === "organisation" && (!businessName || !organisationType || !businessLocation)) {
      return c.json({ error: "Add the organisation name, category and town or operating area." }, 400);
    }
    if ((identifierType && !identifierValue) || (!identifierType && identifierValue)) {
      return c.json({ error: "Enter both the identifier type and its number, or leave both blank for manual verification." }, 400);
    }
    let encryptedIdentifierValue: string | null = null;
    if (accountType === "organisation" && identifierType && identifierValue) {
      try {
        encryptedIdentifierValue = encryptIdentifier(identifierValue);
      } catch {
        return c.json({ error: "Secure storage for business identifiers is not configured. Remove the optional identifier and request manual verification, or contact Beimma." }, 503);
      }
    }

    const [existing] = await db.select({ id: schema.customerAccounts.id })
      .from(schema.customerAccounts).where(eq(schema.customerAccounts.email, email)).limit(1);
    if (existing) return c.json({ error: "An account with this email already exists. Sign in instead." }, 409);

    const now = new Date();
    const id = randomUUID();
    const beimmaBusinessId = accountType === "organisation"
      ? "BM-BIZ-" + randomBytes(4).toString("hex").toUpperCase()
      : null;
    try {
      const registration = await db.transaction(async (tx) => {
        const [customer] = await tx.insert(schema.customerAccounts).values({
          id, fullName, email, phone,
          passwordHash: hashPassword(password),
          accountType,
          businessName: accountType === "organisation" ? businessName : null,
          businessType: accountType === "organisation" ? organisationType : null,
          businessLocation: accountType === "organisation" ? businessLocation : null,
          organisationType: accountType === "organisation" ? organisationType : null,
          legalForm: accountType === "organisation" ? legalForm : null,
          beimmaBusinessId,
          approvalStatus: accountType === "organisation" ? "pending_review" : "not_required",
          createdAt: now, updatedAt: now,
        }).returning();

        if (accountType === "organisation") {
          await tx.insert(schema.organisationMembers).values({
            id: randomUUID(), organisationId: id, customerId: id, memberRole: "owner",
            memberStatus: "active", createdAt: now,
          });
          if (identifierType && identifierValue) {
            await tx.insert(schema.businessIdentifiers).values({
              id: randomUUID(), customerId: id, identifierType, identifierValue: encryptedIdentifierValue!,
              issuer: identifierIssuer || null, verificationStatus: "pending", createdAt: now,
            });
          }
        }

        const token = randomBytes(32).toString("base64url");
        const expiresAt = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
        await tx.insert(schema.customerSessions).values({
          id: randomUUID(),
          customerId: id,
          tokenHash: digestToken(token),
          expiresAt,
          createdAt: now,
        });
        return { customer, token };
      });
      return c.json({ token: registration.token, user: toPublicCustomer(registration.customer) }, 201);
    } catch (error) {
      if (String(error).toLowerCase().includes("unique")) {
        return c.json({ error: "An account with this email or Beimma business ID already exists. Try again." }, 409);
      }
      throw error;
    }
  })
  .post("/login", async (c) => {
    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    const email = clean(body?.email, 160).toLowerCase();
    const password = typeof body?.password === "string" ? body.password : "";
    if (!email || !password) return c.json({ error: "Enter your email and password." }, 400);
    const ip = c.req.header("cf-connecting-ip") || c.req.header("x-real-ip") || "unknown";
    const retryAfter = loginRetryAfter(email, ip);
    if (retryAfter > 0) {
      c.header("Retry-After", String(retryAfter));
      return c.json({ error: "Too many sign-in attempts. Try again after the cooldown." }, 429);
    }

    const [customer] = await db.select().from(schema.customerAccounts)
      .where(eq(schema.customerAccounts.email, email)).limit(1);
    if (!customer || !verifyPassword(password, customer.passwordHash)) {
      recordLoginFailure(email, ip);
      return c.json({ error: "Email or password is incorrect." }, 401);
    }
    for (const key of loginRateKey(email, ip)) loginAttempts.delete(key);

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
