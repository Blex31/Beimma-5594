import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const PREFIX = "enc:v1:";

function identifierEncryptionKey(): Buffer {
  const configured = process.env.BEIMMA_IDENTIFIER_ENCRYPTION_KEY || "";
  const key = Buffer.from(configured, "base64");
  if (key.length !== 32 || key.toString("base64").replace(/=+$/, "") !== configured.replace(/=+$/, "")) {
    throw new Error("Business identifier encryption is not configured. Set BEIMMA_IDENTIFIER_ENCRYPTION_KEY to a base64-encoded 32-byte key.");
  }
  return key;
}

export function isIdentifierEncryptionConfigured(): boolean {
  try {
    identifierEncryptionKey();
    return true;
  } catch {
    return false;
  }
}

export function isEncryptedIdentifier(value: string): boolean {
  return value.startsWith(PREFIX);
}

export function encryptIdentifier(value: string): string {
  const normalised = value.trim();
  if (!normalised) throw new Error("Business identifier cannot be empty.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", identifierEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(normalised, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PREFIX + iv.toString("hex") + ":" + tag.toString("hex") + ":" + ciphertext.toString("base64");
}

export function decryptIdentifier(stored: string): string {
  if (!isEncryptedIdentifier(stored)) return stored; // Legacy records are surfaced only to authorised staff and should be re-encrypted.
  const parts = stored.slice(PREFIX.length).split(":");
  if (parts.length !== 3) throw new Error("Encrypted business identifier has an invalid format.");
  const [ivHex, tagHex, ciphertextBase64] = parts;
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");
  const ciphertext = Buffer.from(ciphertextBase64, "base64");
  if (iv.length !== 12 || tag.length !== 16 || !ciphertext.length) {
    throw new Error("Encrypted business identifier has invalid authentication data.");
  }
  const decipher = createDecipheriv("aes-256-gcm", identifierEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

export function maskIdentifierValue(value: string): string {
  const revealed = decryptIdentifier(value);
  if (revealed.length <= 4) return "•".repeat(revealed.length);
  return "•".repeat(Math.min(8, revealed.length - 4)) + revealed.slice(-4);
}
