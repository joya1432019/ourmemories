import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { getSessionSecret, getTokenEncryptionKey } from "./env";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;

export function generateOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Encrypts sensitive strings (OAuth refresh/access tokens, Drive resumable URIs)
 * with AES-256-GCM. Output format: v1:<iv_b64url>:<authTag_b64url>:<ciphertext_b64url>
 */
export function encryptSecret(plaintext: string, keyOverride?: Buffer): string {
  const key = keyOverride ?? getTokenEncryptionKey();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return [
    "v1",
    iv.toString("base64url"),
    authTag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(":");
}

export function decryptSecret(encoded: string, keyOverride?: Buffer): string {
  const key = keyOverride ?? getTokenEncryptionKey();
  const parts = encoded.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Invalid encrypted secret format.");
  }
  const [, ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error("Malformed encrypted secret components.");
  }
  const iv = Buffer.from(ivB64, "base64url");
  const authTag = Buffer.from(tagB64, "base64url");
  const ciphertext = Buffer.from(dataB64, "base64url");
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return plaintext.toString("utf8");
}

export function signValue(payload: string, secretOverride?: string): string {
  const secret = secretOverride ?? getSessionSecret();
  const mac = createHmac("sha256", secret).update(payload, "utf8").digest("base64url");
  return `${payload}.${mac}`;
}

export function verifySignedValue(
  signed: string,
  secretOverride?: string
): string | null {
  const lastDot = signed.lastIndexOf(".");
  if (lastDot <= 0) return null;
  const payload = signed.slice(0, lastDot);
  const signature = signed.slice(lastDot + 1);
  const secret = secretOverride ?? getSessionSecret();
  const expected = createHmac("sha256", secret)
    .update(payload, "utf8")
    .digest("base64url");
  if (!safeEqual(signature, expected)) return null;
  return payload;
}
