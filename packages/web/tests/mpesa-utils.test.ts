import { describe, expect, it } from "bun:test";
import {
  formatDarajaTimestamp,
  isValidDarajaReceiptAmount,
  maskKenyanPhone,
  mpesaBaseUrl,
  normalizeKenyanPhone,
} from "../src/api/lib/mpesa";

describe("M-Pesa utility functions", () => {
  it("normalises common Kenyan phone formats", () => {
    expect(normalizeKenyanPhone("0712 345 678")).toBe("254712345678");
    expect(normalizeKenyanPhone("+254 712 345 678")).toBe("254712345678");
    expect(normalizeKenyanPhone("712345678")).toBe("254712345678");
    expect(normalizeKenyanPhone("0112-345-678")).toBe("254112345678");
  });

  it("rejects malformed or non-Kenyan phone numbers", () => {
    expect(normalizeKenyanPhone("12345")).toBeNull();
    expect(normalizeKenyanPhone("254612345678")).toBeNull();
    expect(normalizeKenyanPhone("")).toBeNull();
    expect(normalizeKenyanPhone(null)).toBeNull();
  });

  it("formats the Daraja timestamp in the Nairobi time zone", () => {
    expect(formatDarajaTimestamp(new Date("2026-01-01T00:00:00.000Z"))).toBe("20260101030000");
  });

  it("selects only known Daraja environments", () => {
    expect(mpesaBaseUrl("sandbox")).toBe("https://sandbox.safaricom.co.ke");
    expect(mpesaBaseUrl("production")).toBe("https://api.safaricom.co.ke");
    expect(mpesaBaseUrl("staging")).toBeNull();
    expect(mpesaBaseUrl(undefined)).toBeNull();
  });

  it("requires an exact whole-KES amount match in callbacks", () => {
    expect(isValidDarajaReceiptAmount(125, "125")).toBe(true);
    expect(isValidDarajaReceiptAmount(125, 125)).toBe(true);
    expect(isValidDarajaReceiptAmount(125, 124)).toBe(false);
    expect(isValidDarajaReceiptAmount(125, "125.5")).toBe(false);
  });

  it("masks phone numbers in payment status responses", () => {
    expect(maskKenyanPhone("254712345678")).toBe("25471****678");
  });
});
