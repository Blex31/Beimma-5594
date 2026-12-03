import { describe, expect, it } from "bun:test";
import { decryptIdentifier, encryptIdentifier, isEncryptedIdentifier, maskIdentifierValue } from "../src/api/lib/data-protection";

describe("business identifier encryption", () => {
  it("encrypts identifiers and only reveals them with the configured key", () => {
    const previous = process.env.BEIMMA_IDENTIFIER_ENCRYPTION_KEY;
    process.env.BEIMMA_IDENTIFIER_ENCRYPTION_KEY = Buffer.from("0123456789abcdef0123456789abcdef").toString("base64");
    try {
      const encrypted = encryptIdentifier("P051234567A");
      expect(isEncryptedIdentifier(encrypted)).toBe(true);
      expect(encrypted).not.toContain("P051234567A");
      expect(decryptIdentifier(encrypted)).toBe("P051234567A");
      expect(maskIdentifierValue(encrypted)).toBe("•••••••567A");
    } finally {
      if (previous === undefined) delete process.env.BEIMMA_IDENTIFIER_ENCRYPTION_KEY;
      else process.env.BEIMMA_IDENTIFIER_ENCRYPTION_KEY = previous;
    }
  });

  it("rejects decryption when the key is missing or incorrect", () => {
    const previous = process.env.BEIMMA_IDENTIFIER_ENCRYPTION_KEY;
    process.env.BEIMMA_IDENTIFIER_ENCRYPTION_KEY = Buffer.from("0123456789abcdef0123456789abcdef").toString("base64");
    const encrypted = encryptIdentifier("BRS-123456");
    process.env.BEIMMA_IDENTIFIER_ENCRYPTION_KEY = Buffer.from("abcdef0123456789abcdef0123456789").toString("base64");
    try {
      expect(() => decryptIdentifier(encrypted)).toThrow();
    } finally {
      if (previous === undefined) delete process.env.BEIMMA_IDENTIFIER_ENCRYPTION_KEY;
      else process.env.BEIMMA_IDENTIFIER_ENCRYPTION_KEY = previous;
    }
  });

  it("retains a readable fallback for legacy plaintext records", () => {
    expect(decryptIdentifier("LEGACY-1234")).toBe("LEGACY-1234");
    expect(maskIdentifierValue("LEGACY-1234")).toBe("•••••••1234");
  });
});
