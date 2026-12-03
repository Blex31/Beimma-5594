export type MpesaEnvironment = "sandbox" | "production";

export function normalizeKenyanPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const digits = value.replace(/\D/g, "");
  let normalized = digits;
  if (digits.startsWith("0") && digits.length === 10) normalized = "254" + digits.slice(1);
  else if ((digits.startsWith("7") || digits.startsWith("1")) && digits.length === 9) normalized = "254" + digits;
  if (!/^254[17]\d{8}$/.test(normalized)) return null;
  return normalized;
}

export function formatDarajaTimestamp(date = new Date()): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Nairobi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date).map((part) => [part.type, part.value]),
  );
  return `${parts.year}${parts.month}${parts.day}${parts.hour}${parts.minute}${parts.second}`;
}

export function mpesaBaseUrl(environment: string | undefined): string | null {
  if (environment === "sandbox") return "https://sandbox.safaricom.co.ke";
  if (environment === "production") return "https://api.safaricom.co.ke";
  return null;
}

export function isValidDarajaReceiptAmount(expected: number, received: unknown): boolean {
  const amount = typeof received === "number" ? received : Number(received);
  return Number.isInteger(amount) && amount === expected;
}

export function maskKenyanPhone(phone: string): string {
  if (!/^254[17]\d{8}$/.test(phone)) return "****";
  return phone.slice(0, 5) + "****" + phone.slice(-3);
}
export function isTrustedStkQueryResponse(
  result: unknown,
  checkoutRequestId: string,
  merchantRequestId: string,
): boolean {
  if (!result || typeof result !== "object") return false;
  const value = result as Record<string, unknown>;
  return String(value.ResponseCode) === "0" &&
    value.CheckoutRequestID === checkoutRequestId &&
    value.MerchantRequestID === merchantRequestId;
}

export function isMatchingFinalStkResult(queryResult: unknown, callbackResultCode: unknown): boolean {
  if (!queryResult || typeof queryResult !== "object") return false;
  const value = queryResult as Record<string, unknown>;
  if (value.ResultCode === undefined || value.ResultCode === null || value.ResultCode === "") return false;
  const providerCode = Number(value.ResultCode);
  const callbackCode = Number(callbackResultCode);
  return Number.isFinite(providerCode) && Number.isFinite(callbackCode) && providerCode === callbackCode;
}
