import { randomUUID, timingSafeEqual } from "node:crypto";
import { Hono } from "hono";
import { and, desc, eq, ne, or, lt, isNull } from "drizzle-orm";
import { db } from "../database";
import * as schema from "../database/schema";
import { getAuthenticatedCustomer } from "../auth";
import { formatDarajaTimestamp, isValidDarajaReceiptAmount, isMatchingFinalStkResult, isTrustedStkQueryResponse, maskKenyanPhone, mpesaBaseUrl, normalizeKenyanPhone } from "../lib/mpesa";

type DarajaConfig = {
  environment: "sandbox" | "production";
  baseUrl: string;
  consumerKey: string;
  consumerSecret: string;
  shortcode: string;
  passkey: string;
  callbackUrl: string;
  callbackSecret: string;
  transactionType: "CustomerPayBillOnline" | "CustomerBuyGoodsOnline";
};

function getDarajaConfig(): DarajaConfig | null {
  const environment = process.env.MPESA_ENVIRONMENT;
  const baseUrl = mpesaBaseUrl(environment);
  const consumerKey = process.env.MPESA_CONSUMER_KEY || "";
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET || "";
  const shortcode = process.env.MPESA_SHORTCODE || "";
  const passkey = process.env.MPESA_PASSKEY || "";
  const callbackBase = (process.env.MPESA_CALLBACK_URL || "").trim().replace(/\/+$/, "");
  const callbackSecret = process.env.MPESA_CALLBACK_SECRET || "";
  const transactionType = process.env.MPESA_TRANSACTION_TYPE || "CustomerPayBillOnline";
  if (!baseUrl || !consumerKey || !consumerSecret || !/^\d{5,7}$/.test(shortcode) ||
      !passkey || callbackSecret.length < 32 ||
      !["CustomerPayBillOnline", "CustomerBuyGoodsOnline"].includes(transactionType)) return null;
  try {
    const callbackUrl = new URL(callbackBase);
    if (callbackUrl.protocol !== "https:" || callbackUrl.username || callbackUrl.password) return null;
  } catch {
    return null;
  }
  return {
    environment: environment as "sandbox" | "production",
    baseUrl, consumerKey, consumerSecret, shortcode, passkey,
    callbackUrl: callbackBase + "/" + encodeURIComponent(callbackSecret),
    callbackSecret,
    transactionType: transactionType as DarajaConfig["transactionType"],
  };
}

function sameSecret(supplied: string, expected: string) {
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

async function getAccessToken(config: DarajaConfig): Promise<string> {
  const response = await fetch(config.baseUrl + "/oauth/v1/generate?grant_type=client_credentials", {
    method: "GET",
    headers: {
      Authorization: "Basic " + Buffer.from(config.consumerKey + ":" + config.consumerSecret).toString("base64"),
      Accept: "application/json",
    },
  });
  const payload = await response.json().catch(() => null) as any;
  if (!response.ok || typeof payload?.access_token !== "string" || !payload.access_token) {
    throw new Error("DAR AJA_AUTH_FAILED");
  }
  return payload.access_token;
}

function metadataValue(items: unknown, name: string): unknown {
  if (!Array.isArray(items)) return undefined;
  const found = items.find((item: any) => item && item.Name === name) as any;
  return found?.Value;
}

async function queryDarajaStk(config: DarajaConfig, payment: typeof schema.paymentTransactions.$inferSelect) {
  if (!payment.checkoutRequestId || !payment.merchantRequestId) {
    throw new Error("DAR AJA_REQUEST_REFERENCE_MISSING");
  }
  const accessToken = await getAccessToken(config);
  const timestamp = formatDarajaTimestamp(new Date());
  const password = Buffer.from(config.shortcode + config.passkey + timestamp).toString("base64");
  const response = await fetch(config.baseUrl + "/mpesa/stkpushquery/v1/query", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      BusinessShortCode: config.shortcode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: payment.checkoutRequestId,
    }),
  });
  const result = await response.json().catch(() => null) as any;
  if (!response.ok || String(result?.ResponseCode) !== "0") {
    throw new Error("DAR AJA_QUERY_NOT_ACCEPTED");
  }
  if (!isTrustedStkQueryResponse(result, payment.checkoutRequestId, payment.merchantRequestId)) {
    throw new Error("DAR AJA_QUERY_REFERENCE_MISMATCH");
  }
  return result as {
    CheckoutRequestID: string;
    MerchantRequestID: string;
    ResultCode?: string | number;
    ResultDesc?: string;
  };
}

async function persistAcceptedStkRequest(
  paymentId: string,
  orderId: number,
  result: { MerchantRequestID: string; CheckoutRequestID: string; CustomerMessage?: string; ResponseDescription?: string },
) {
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.update(schema.paymentTransactions).set({
      status: "pending",
      merchantRequestId: result.MerchantRequestID,
      checkoutRequestId: result.CheckoutRequestID,
      resultDescription: String(result.CustomerMessage || result.ResponseDescription || "STK prompt sent. Awaiting customer confirmation.").slice(0, 500),
      updatedAt: now,
    }).where(eq(schema.paymentTransactions.id, paymentId));
    await tx.update(schema.orders).set({
      paymentMethod: "mpesa",
      paymentStatus: "pending",
      updatedAt: now,
    }).where(and(eq(schema.orders.id, orderId), eq(schema.orders.paymentMethod, "mpesa_initiating")));
  });
}

async function markStkInitiationUncertain(
  paymentId: string,
  orderId: number,
  description: string,
  refs?: { MerchantRequestID?: string; CheckoutRequestID?: string },
) {
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.update(schema.paymentTransactions).set({
      status: "review_required",
      merchantRequestId: refs?.MerchantRequestID || null,
      checkoutRequestId: refs?.CheckoutRequestID || null,
      resultDescription: description.slice(0, 500),
      updatedAt: now,
    }).where(eq(schema.paymentTransactions.id, paymentId));
    await tx.update(schema.orders).set({
      paymentMethod: "mpesa",
      paymentStatus: "review_required",
      updatedAt: now,
    }).where(and(eq(schema.orders.id, orderId), eq(schema.orders.paymentMethod, "mpesa_initiating")));
  });
}

async function failInitiation(paymentId: string, orderId: number, description: string) {
  await db.transaction(async (tx) => {
    await tx.update(schema.paymentTransactions).set({
      status: "failed",
      resultDescription: description.slice(0, 500),
      updatedAt: new Date(),
    }).where(eq(schema.paymentTransactions.id, paymentId));
    await tx.update(schema.orders).set({
      paymentMethod: "cash_on_delivery",
      paymentStatus: "pending",
      updatedAt: new Date(),
    }).where(and(eq(schema.orders.id, orderId), eq(schema.orders.paymentMethod, "mpesa_initiating")));
  });
}

export const payments = new Hono()
  .get("/mpesa/config", (c) => {
    const config = getDarajaConfig();
    return c.json({ available: !!config, environment: config?.environment || null }, 200);
  })
  .post("/mpesa/stk-push", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    if (!customer) return c.json({ error: "Sign in before starting an M-Pesa payment." }, 401);
    const config = getDarajaConfig();
    if (!config) {
      return c.json({ error: "M-Pesa is not configured yet. Choose cash on delivery or contact Beimma." }, 503);
    }

    const body = await c.req.json().catch(() => null);
    const orderId = Number(body?.orderId);
    if (!Number.isInteger(orderId) || orderId < 1) return c.json({ error: "Provide a valid order reference." }, 400);
    const phoneNumber = normalizeKenyanPhone(body?.phoneNumber || customer.phone);
    if (!phoneNumber) return c.json({ error: "Enter a valid Kenyan M-Pesa phone number, such as 0712 345 678." }, 400);

    const [order] = await db.select().from(schema.orders).where(and(
      eq(schema.orders.id, orderId), eq(schema.orders.userId, customer.id)
    )).limit(1);
    if (!order) return c.json({ error: "Order not found." }, 404);
    if (order.status === "cancelled") return c.json({ error: "A cancelled order cannot be paid." }, 409);
    if (order.paymentStatus === "paid") return c.json({ error: "This order is already paid." }, 409);
    const amount = Math.round(order.total);
    if (!Number.isInteger(amount) || amount < 1) return c.json({ error: "The order total is not valid for M-Pesa." }, 400);

    const paymentId = randomUUID();
    const now = new Date();
    try {
      await db.transaction(async (tx) => {
        const [locked] = await tx.update(schema.orders).set({
          paymentMethod: "mpesa_initiating",
          paymentStatus: "pending",
          updatedAt: now,
        }).where(and(
          eq(schema.orders.id, orderId),
          eq(schema.orders.userId, customer.id),
          ne(schema.orders.paymentStatus, "paid"),
          or(
            eq(schema.orders.paymentMethod, "cash_on_delivery"),
            eq(schema.orders.paymentMethod, "mpesa_failed"),
          ),
        )).returning({ id: schema.orders.id });
        if (!locked) throw new Error("PAYMENT_ALREADY_IN_PROGRESS");
        await tx.insert(schema.paymentTransactions).values({
          id: paymentId,
          orderId,
          provider: "mpesa",
          amount,
          phoneNumber,
          status: "initiating",
          createdAt: now,
          updatedAt: now,
        });
      });
    } catch (error) {
      if (String(error).includes("PAYMENT_ALREADY_IN_PROGRESS")) {
        return c.json({ error: "An M-Pesa request is already in progress for this order, or the order has already been paid." }, 409);
      }
      throw error;
    }

    let requestMayHaveReachedSafaricom = false;
    let acceptedResult: { MerchantRequestID: string; CheckoutRequestID: string; CustomerMessage?: string; ResponseDescription?: string } | null = null;
    try {
      const accessToken = await getAccessToken(config);
      const timestamp = formatDarajaTimestamp(now);
      const password = Buffer.from(config.shortcode + config.passkey + timestamp).toString("base64");
      requestMayHaveReachedSafaricom = true;
      const stkResponse = await fetch(config.baseUrl + "/mpesa/stkpush/v1/processrequest", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + accessToken,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          BusinessShortCode: config.shortcode,
          Password: password,
          Timestamp: timestamp,
          TransactionType: config.transactionType,
          Amount: amount,
          PartyA: phoneNumber,
          PartyB: config.shortcode,
          PhoneNumber: phoneNumber,
          CallBackURL: config.callbackUrl,
          AccountReference: (process.env.MPESA_ACCOUNT_REFERENCE || "BEIMMA").slice(0, 12),
          TransactionDesc: (process.env.MPESA_TRANSACTION_DESC || "Beimma Order").slice(0, 13),
        }),
      });
      const result = await stkResponse.json().catch(() => null) as any;
      if (!stkResponse.ok || String(result?.ResponseCode) !== "0") {
        const description = String(result?.errorMessage || result?.ResponseDescription || "Safaricom did not accept the M-Pesa request.");
        await failInitiation(paymentId, orderId, description);
        return c.json({ error: "Safaricom did not accept the M-Pesa prompt. Your order remains available for cash on delivery." }, 502);
      }
      if (typeof result?.CheckoutRequestID !== "string" || typeof result?.MerchantRequestID !== "string") {
        await markStkInitiationUncertain(
          paymentId, orderId,
          "Safaricom may have accepted the STK prompt, but the request reference could not be saved. Verify this request before retrying.",
        );
        return c.json({
          status: "review_required",
          error: "Safaricom may have received the M-Pesa request, but Beimma could not confirm its reference. Please do not pay again until this request has been checked.",
        }, 202);
      }
      acceptedResult = {
        MerchantRequestID: result.MerchantRequestID,
        CheckoutRequestID: result.CheckoutRequestID,
        CustomerMessage: result.CustomerMessage,
        ResponseDescription: result.ResponseDescription,
      };
      await persistAcceptedStkRequest(paymentId, orderId, acceptedResult);
      return c.json({
        success: true,
        status: "pending",
        message: "M-Pesa prompt sent. Enter your M-Pesa PIN on your phone to complete payment.",
      }, 202);
    } catch {
      if (acceptedResult) {
        try {
          await persistAcceptedStkRequest(paymentId, orderId, acceptedResult);
          return c.json({
            success: true,
            status: "pending",
            message: "The M-Pesa prompt was accepted. Beimma has saved the payment reference; enter your PIN on your phone.",
          }, 202);
        } catch {
          // Do not release the order back to cash-on-delivery after provider acceptance.
        }
      }
      if (requestMayHaveReachedSafaricom) {
        await markStkInitiationUncertain(
          paymentId,
          orderId,
          "The STK request timed out or the response could not be safely recorded. Check Safaricom transaction records before retrying.",
          acceptedResult || undefined,
        );
        return c.json({
          status: "review_required",
          error: "Safaricom may have received the M-Pesa request. Do not start another payment yet; Beimma has placed it in review so the transaction can be checked.",
        }, 202);
      }
      await failInitiation(paymentId, orderId, "Unable to obtain a Safaricom access token.");
      return c.json({ error: "Unable to connect to M-Pesa. Your order remains available for cash on delivery." }, 502);
    }
  })
  .post("/mpesa/query", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    if (!customer) return c.json({ error: "Sign in to check payment status." }, 401);
    const config = getDarajaConfig();
    if (!config) return c.json({ error: "M-Pesa is not configured." }, 503);
    const body = await c.req.json().catch(() => null);
    const orderId = Number(body?.orderId);
    if (!Number.isInteger(orderId) || orderId < 1) return c.json({ error: "Provide a valid order reference." }, 400);
    const [order] = await db.select().from(schema.orders).where(and(
      eq(schema.orders.id, orderId), eq(schema.orders.userId, customer.id)
    )).limit(1);
    if (!order) return c.json({ error: "Order not found." }, 404);
    if (order.paymentStatus === "paid") return c.json({ status: "paid" }, 200);
    if (order.paymentStatus === "failed" || order.paymentStatus === "review_required") {
      return c.json({ status: order.paymentStatus }, 200);
    }
    const [payment] = await db.select().from(schema.paymentTransactions)
      .where(eq(schema.paymentTransactions.orderId, orderId))
      .orderBy(desc(schema.paymentTransactions.createdAt)).limit(1);
    if (!payment || payment.status !== "pending" || !payment.checkoutRequestId) {
      return c.json({ error: "There is no pending M-Pesa request to check." }, 409);
    }
    const now = new Date();
    const lastUpdated = payment.updatedAt || payment.createdAt || now;
    if (now.getTime() - lastUpdated.getTime() < 20000) {
      return c.json({ error: "Wait a few seconds before checking this M-Pesa request again." }, 429);
    }
    const [claimed] = await db.update(schema.paymentTransactions).set({ updatedAt: now })
      .where(and(
        eq(schema.paymentTransactions.id, payment.id),
        eq(schema.paymentTransactions.status, "pending"),
        lt(schema.paymentTransactions.updatedAt, new Date(now.getTime() - 19999)),
      )).returning({ id: schema.paymentTransactions.id });
    if (!claimed) return c.json({ error: "Payment status was checked recently. Try again shortly." }, 429);

    try {
      const result = await queryDarajaStk(config, payment);
      if (result.ResultCode === undefined || result.ResultCode === null || result.ResultCode === "") {
        return c.json({ status: "pending", message: "Safaricom is still processing the payment." }, 200);
      }
      const resultCode = Number(result.ResultCode);
      const description = String(result.ResultDesc || "Safaricom returned a payment result.").slice(0, 500);
      if (!Number.isFinite(resultCode)) {
        return c.json({ status: "pending", message: "Safaricom has not returned a final payment result." }, 200);
      }
      if (resultCode === 0) {
        await db.transaction(async (tx) => {
          const [updatedPayment] = await tx.update(schema.paymentTransactions).set({
            status: "paid",
            resultCode: "0",
            resultDescription: description,
            paidAt: new Date(),
            updatedAt: new Date(),
          }).where(and(eq(schema.paymentTransactions.id, payment.id), eq(schema.paymentTransactions.status, "pending")))
            .returning({ id: schema.paymentTransactions.id });
          if (!updatedPayment) return;
          const [updatedOrder] = await tx.update(schema.orders).set({
            paymentMethod: "mpesa", paymentStatus: "paid", updatedAt: new Date(),
          }).where(and(
            eq(schema.orders.id, orderId),
            ne(schema.orders.paymentStatus, "paid"),
            ne(schema.orders.status, "cancelled"),
          )).returning({ id: schema.orders.id });
          if (!updatedOrder) {
            await tx.update(schema.paymentTransactions).set({
              status: "review_required",
              resultDescription: "Safaricom reports a completed payment but the order is already paid or cancelled; manual review required.",
              updatedAt: new Date(),
            }).where(eq(schema.paymentTransactions.id, payment.id));
          }
        });
        return c.json({ status: "paid", message: "Safaricom confirmed the M-Pesa payment." }, 200);
      }
      await db.transaction(async (tx) => {
        const [updatedPayment] = await tx.update(schema.paymentTransactions).set({
          status: "failed",
          resultCode: String(result.ResultCode),
          resultDescription: description,
          updatedAt: new Date(),
        }).where(and(eq(schema.paymentTransactions.id, payment.id), eq(schema.paymentTransactions.status, "pending")))
          .returning({ id: schema.paymentTransactions.id });
        if (!updatedPayment) return;
        await tx.update(schema.orders).set({
          paymentMethod: "mpesa_failed", paymentStatus: "failed", updatedAt: new Date(),
        }).where(and(eq(schema.orders.id, orderId), ne(schema.orders.paymentStatus, "paid")));
      });
      return c.json({ status: "failed", message: "Safaricom did not complete this M-Pesa payment." }, 200);
    } catch {
      return c.json({ error: "Unable to query Safaricom right now. Try again shortly." }, 502);
    }
  })
  .get("/mpesa/status/:orderId", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    if (!customer) return c.json({ error: "Sign in to view payment status." }, 401);
    const orderId = Number(c.req.param("orderId"));
    if (!Number.isInteger(orderId) || orderId < 1) return c.json({ error: "Invalid order reference." }, 400);
    const [order] = await db.select().from(schema.orders).where(and(
      eq(schema.orders.id, orderId), eq(schema.orders.userId, customer.id)
    )).limit(1);
    if (!order) return c.json({ error: "Order not found." }, 404);
    const [payment] = await db.select().from(schema.paymentTransactions)
      .where(eq(schema.paymentTransactions.orderId, orderId))
      .orderBy(desc(schema.paymentTransactions.createdAt)).limit(1);
    const effectivePaymentStatus = payment?.status === "review_required" ? "review_required" :
      payment?.status === "paid" ? "paid" :
      payment?.status === "failed" ? "failed" : order.paymentStatus;
    return c.json({
      paymentStatus: effectivePaymentStatus,
      paymentMethod: order.paymentMethod,
      transaction: payment ? {
        status: payment.status,
        amount: payment.amount,
        receiptNumber: payment.mpesaReceiptNumber,
        resultDescription: payment.resultDescription,
        phoneNumber: payment.phoneNumber ? maskKenyanPhone(payment.phoneNumber) : undefined,
        updatedAt: payment.updatedAt,
      } : null,
    }, 200);
  })
  .post("/callback/:secret", async (c) => {
    const config = getDarajaConfig();
    const suppliedSecret = c.req.param("secret") || "";
    if (!config || !sameSecret(suppliedSecret, config.callbackSecret)) return c.json({ error: "Not found." }, 404);
    const body = await c.req.json().catch(() => null) as any;
    const callback = body?.Body?.stkCallback || body?.stkCallback;
    const checkoutRequestId = typeof callback?.CheckoutRequestID === "string" ? callback.CheckoutRequestID : "";
    const merchantRequestId = typeof callback?.MerchantRequestID === "string" ? callback.MerchantRequestID : "";
    if (!checkoutRequestId || !merchantRequestId) return c.json({ ResultCode: 0, ResultDesc: "Acknowledged" }, 200);

    const [payment] = await db.select().from(schema.paymentTransactions)
      .where(eq(schema.paymentTransactions.checkoutRequestId, checkoutRequestId)).limit(1);
    const queryAlreadyConfirmed = payment?.status === "paid" && !payment.mpesaReceiptNumber;
    if (!payment || (payment.status !== "pending" && !queryAlreadyConfirmed) || payment.merchantRequestId !== merchantRequestId) {
      return c.json({ ResultCode: 0, ResultDesc: "Acknowledged" }, 200);
    }

    const resultCode = Number(callback.ResultCode);
    const resultDescription = String(callback.ResultDesc || "Payment result received.").slice(0, 500);
    const metadata = callback.CallbackMetadata?.Item;
    const receivedAmount = metadataValue(metadata, "Amount");
    const receiptNumber = String(metadataValue(metadata, "MpesaReceiptNumber") || "");
    const receivedPhone = normalizeKenyanPhone(String(metadataValue(metadata, "PhoneNumber") ?? ""));
    const [order] = await db.select().from(schema.orders).where(eq(schema.orders.id, payment.orderId)).limit(1);

    // Callback requests are not cryptographically signed by Daraja. The secret callback
    // path is an additional gate; confirm every callback result against Daraja's own
    // authenticated STK Query response before changing payment state.
    let providerQuery: Awaited<ReturnType<typeof queryDarajaStk>>;
    try {
      providerQuery = await queryDarajaStk(config, payment);
    } catch {
      return c.json({ ResultCode: 0, ResultDesc: "Acknowledged; provider verification pending." }, 200);
    }
    if (!isMatchingFinalStkResult(providerQuery, callback.ResultCode)) {
      return c.json({ ResultCode: 0, ResultDesc: "Acknowledged; provider result is not final or did not match." }, 200);
    }

    if (resultCode !== 0) {
      if (queryAlreadyConfirmed) return c.json({ ResultCode: 0, ResultDesc: "Acknowledged" }, 200);
      await db.transaction(async (tx) => {
        const [claimed] = await tx.update(schema.paymentTransactions).set({
          status: "failed", resultCode: String(callback.ResultCode), resultDescription, updatedAt: new Date(),
        }).where(and(eq(schema.paymentTransactions.id, payment.id), eq(schema.paymentTransactions.status, "pending")))
          .returning({ id: schema.paymentTransactions.id });
        if (!claimed) return;
        if (order && order.paymentStatus !== "paid") {
          await tx.update(schema.orders).set({
            paymentMethod: "mpesa_failed", paymentStatus: "failed", updatedAt: new Date(),
          }).where(and(eq(schema.orders.id, payment.orderId), ne(schema.orders.paymentStatus, "paid")));
        }
      });
      return c.json({ ResultCode: 0, ResultDesc: "Acknowledged" }, 200);
    }

    const amountMatches = isValidDarajaReceiptAmount(payment.amount, receivedAmount);
    const phoneMatches = receivedPhone === payment.phoneNumber;
    const validReceipt = receiptNumber.length >= 6 && receiptNumber.length <= 20;
    const canApplyPayment = !!order && order.status !== "cancelled" && order.paymentStatus !== "paid";
    if (!amountMatches || !phoneMatches || !validReceipt || !canApplyPayment) {
      if (queryAlreadyConfirmed) return c.json({ ResultCode: 0, ResultDesc: "Acknowledged" }, 200);
      await db.update(schema.paymentTransactions).set({
        status: "review_required", resultCode: "0", resultDescription: "M-Pesa reported success, but order, amount, phone or receipt validation requires manual review.",
        updatedAt: new Date(),
      }).where(and(eq(schema.paymentTransactions.id, payment.id), eq(schema.paymentTransactions.status, "pending")));
      if (order && order.paymentStatus !== "paid") {
        await db.update(schema.orders).set({ paymentStatus: "review_required", updatedAt: new Date() })
          .where(and(eq(schema.orders.id, payment.orderId), ne(schema.orders.paymentStatus, "paid")));
      }
      return c.json({ ResultCode: 0, ResultDesc: "Acknowledged" }, 200);
    }

    await db.transaction(async (tx) => {
      if (queryAlreadyConfirmed) {
        await tx.update(schema.paymentTransactions).set({
          mpesaReceiptNumber: receiptNumber, resultDescription, updatedAt: new Date(),
        }).where(and(
          eq(schema.paymentTransactions.id, payment.id),
          eq(schema.paymentTransactions.status, "paid"),
          isNull(schema.paymentTransactions.mpesaReceiptNumber),
        ));
        return;
      }
      const [claimed] = await tx.update(schema.paymentTransactions).set({
        status: "paid", mpesaReceiptNumber: receiptNumber, resultCode: "0",
        resultDescription, paidAt: new Date(), updatedAt: new Date(),
      }).where(and(eq(schema.paymentTransactions.id, payment.id), eq(schema.paymentTransactions.status, "pending")))
        .returning({ id: schema.paymentTransactions.id });
      if (!claimed) return;
      const [updatedOrder] = await tx.update(schema.orders).set({
        paymentMethod: "mpesa", paymentStatus: "paid", updatedAt: new Date(),
      }).where(and(
        eq(schema.orders.id, payment.orderId),
        ne(schema.orders.paymentStatus, "paid"),
        ne(schema.orders.status, "cancelled"),
      )).returning({ id: schema.orders.id });
      if (!updatedOrder) {
        await tx.update(schema.paymentTransactions).set({
          status: "review_required",
          resultDescription: "M-Pesa callback succeeded after the order was already paid or cancelled; manual review required.",
          updatedAt: new Date(),
        }).where(eq(schema.paymentTransactions.id, payment.id));
      }
    });
    return c.json({ ResultCode: 0, ResultDesc: "Acknowledged" }, 200);
  });
