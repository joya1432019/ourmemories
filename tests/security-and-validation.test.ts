import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import bcrypt from "bcryptjs";
import {
  decryptSecret,
  encryptSecret,
  generateOpaqueToken,
  safeEqual,
  sha256Hex,
  signValue,
  verifySignedValue,
} from "../src/lib/crypto";
import { isSameOriginRequest } from "../src/lib/csrf";
import {
  buildContentDisposition,
  inferMimeFromExtension,
  isUuid,
  resolveMediaType,
  sanitizeFileName,
  validateFileExtensionMatchesMime,
  validatePasswordStrength,
  verifyMagicBytes,
} from "../src/lib/validation";

describe("AES-256-GCM encryption & signing", () => {
  const key = randomBytes(32);
  const otherKey = randomBytes(32);

  it("round-trips secrets cleanly and produces unique IVs", () => {
    const secret = "1//0gFakeRefreshTokenForUnitTestingOnly";
    const enc1 = encryptSecret(secret, key);
    const enc2 = encryptSecret(secret, key);
    assert.notEqual(enc1, enc2);
    assert.equal(decryptSecret(enc1, key), secret);
    assert.equal(decryptSecret(enc2, key), secret);
    assert.ok(enc1.startsWith("v1:"));
  });

  it("rejects tampered ciphertext or wrong decryption key", () => {
    const enc = encryptSecret("sensitive-resumable-uri", key);
    assert.throws(() => decryptSecret(enc, otherKey));
    const parts = enc.split(":");
    parts[3] = Buffer.from("tampered").toString("base64url");
    assert.throws(() => decryptSecret(parts.join(":"), key));
  });

  it("signs and verifies OAuth state values and rejects forgery", () => {
    const secret = randomBytes(32).toString("hex");
    const signed = signValue("nonce123.user456.1700000000", secret);
    assert.equal(verifySignedValue(signed, secret), "nonce123.user456.1700000000");
    assert.equal(verifySignedValue(signed + "x", secret), null);
    assert.equal(verifySignedValue(signed, "different-secret-value-at-least-32-chars"), null);
  });

  it("hashes session tokens deterministically and compares safely", () => {
    const tok = generateOpaqueToken(32);
    assert.equal(sha256Hex(tok).length, 64);
    assert.equal(safeEqual("abc123", "abc123"), true);
    assert.equal(safeEqual("abc123", "abc124"), false);
    assert.equal(safeEqual("abc", "abcd"), false);
  });
});

describe("Authentication password hashing", () => {
  it("hashes and verifies passwords with bcrypt", async () => {
    const pw = "QuietSunset2026!";
    const hash = await bcrypt.hash(pw, 10);
    assert.notEqual(hash, pw);
    assert.equal(await bcrypt.compare(pw, hash), true);
    assert.equal(await bcrypt.compare("WrongPassword1!", hash), false);
  });

  it("enforces strong passwords", () => {
    assert.ok(validatePasswordStrength("short1A"));
    assert.ok(validatePasswordStrength("alllowercase123"));
    assert.ok(validatePasswordStrength("NoNumbersHereAtAll"));
    assert.equal(validatePasswordStrength("StrongPair2026!"), null);
  });
});

describe("Upload validation & sanitization", () => {
  it("strips path traversal and dangerous characters while preserving extension", () => {
    assert.equal(sanitizeFileName("../../etc/passwd.jpg"), "passwd.jpg");
    assert.equal(sanitizeFileName("C:\\Users\\photo\u0000.png"), "photo.png");
    assert.equal(sanitizeFileName(".hidden"), "hidden");
    const long = "a".repeat(240) + ".mp4";
    const sanitized = sanitizeFileName(long);
    assert.ok(sanitized.length <= 200);
    assert.ok(sanitized.endsWith(".mp4"));
  });

  it("builds safe RFC 5987 Content-Disposition headers", () => {
    const hdr = buildContentDisposition('summer "2026".jpg', "attachment");
    assert.ok(hdr.startsWith('attachment; filename="'));
    assert.ok(hdr.includes("filename*=UTF-8''"));
  });

  it("validates allowed media MIME types and matching extensions", () => {
    assert.equal(resolveMediaType("image/jpeg"), "photo");
    assert.equal(resolveMediaType("video/quicktime"), "video");
    assert.equal(resolveMediaType("image/svg+xml"), null);
    assert.equal(resolveMediaType("text/html"), null);
    assert.equal(inferMimeFromExtension("clip.HEIC"), "image/heic");
    assert.equal(validateFileExtensionMatchesMime("sunset.jpg", "image/jpeg"), true);
    assert.equal(validateFileExtensionMatchesMime("shell.php", "image/jpeg"), false);
    assert.equal(validateFileExtensionMatchesMime("page.html", "video/mp4"), false);
  });

  it("verifies leading magic bytes and rejects spoofed files", () => {
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const webp = new Uint8Array([
      ...Buffer.from("RIFF"),
      0x10, 0x00, 0x00, 0x00,
      ...Buffer.from("WEBP"),
    ]);
    const mp4 = new Uint8Array([
      0x00, 0x00, 0x00, 0x18,
      ...Buffer.from("ftypmp42"),
    ]);
    const webm = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00]);
    const spoofedHtml = Buffer.from("<html><script>alert(1)</script></html>");

    assert.equal(verifyMagicBytes(jpeg, "image/jpeg"), true);
    assert.equal(verifyMagicBytes(png, "image/png"), true);
    assert.equal(verifyMagicBytes(webp, "image/webp"), true);
    assert.equal(verifyMagicBytes(mp4, "video/mp4"), true);
    assert.equal(verifyMagicBytes(mp4, "image/heic"), true);
    assert.equal(verifyMagicBytes(webm, "video/webm"), true);
    assert.equal(verifyMagicBytes(spoofedHtml, "image/jpeg"), false);
    assert.equal(verifyMagicBytes(spoofedHtml, "video/mp4"), false);
  });

  it("rejects fabricated non-UUID identifiers (including raw Drive file IDs)", () => {
    assert.equal(isUuid("550e8400-e29b-41d4-a716-446655440000"), true);
    assert.equal(isUuid("1AbCdEfGhIjKlMnOpQrStUvWxYz_12345"), false);
    assert.equal(isUuid("'; DROP TABLE media; --"), false);
    assert.equal(isUuid(""), false);
  });
});

describe("CSRF origin protection", () => {
  it("allows same-origin mutations and blocks cross-origin mutations", () => {
    process.env.APP_URL = "https://our-memories.example.com";

    const sameOrigin = new Request("https://our-memories.example.com/api/albums", {
      method: "POST",
      headers: {
        host: "our-memories.example.com",
        origin: "https://our-memories.example.com",
        "sec-fetch-site": "same-origin",
      },
    });
    assert.equal(isSameOriginRequest(sameOrigin), true);

    const crossOrigin = new Request("https://our-memories.example.com/api/albums", {
      method: "POST",
      headers: {
        host: "our-memories.example.com",
        origin: "https://evil.attacker.example",
        "sec-fetch-site": "cross-site",
      },
    });
    assert.equal(isSameOriginRequest(crossOrigin), false);

    const forgedReferer = new Request("https://our-memories.example.com/api/albums", {
      method: "DELETE",
      headers: {
        host: "our-memories.example.com",
        referer: "https://evil.attacker.example/exploit.html",
      },
    });
    assert.equal(isSameOriginRequest(forgedReferer), false);
  });
});

describe("Static security & architectural invariants", () => {
  it("enforces max 2 users in SQL migration and preserves media on album delete", async () => {
    const sql = await readFile(
      path.join(process.cwd(), "src/db/migrations/0001_init.sql"),
      "utf8"
    );
    assert.ok(sql.includes("enforce_max_two_users"));
    assert.ok(sql.includes("IF existing_count >= 2 THEN"));
    assert.ok(sql.includes("album_id UUID REFERENCES albums(id) ON DELETE SET NULL"));
  });

  it("only trashes from the library, and erases only what is already in Trash", async () => {
    const read = (file: string) => readFile(path.join(process.cwd(), file), "utf8");
    assert.ok((await read("src/lib/drive.ts")).includes("trashed: true"));

    const mediaRoute = await read("src/app/api/media/[id]/route.ts");
    assert.equal(/deleteDriveFileForever|\.delete\(media\)/.test(mediaRoute), false);

    const trashRoute = await read("src/app/api/trash/[id]/route.ts");
    assert.ok(trashRoute.includes("isNotNull(media.deletedAt)"));
    assert.ok(trashRoute.includes("verifyCsrf(req)"));
    assert.ok(trashRoute.includes("requireApiSession(req)"));
    // A failed Drive call must leave the row behind, so the item stays recoverable.
    assert.ok(
      trashRoute.indexOf("await deleteDriveFileForever(existing.driveFileId)") <
        trashRoute.indexOf("db.delete(media)")
    );
  });

  it("checks the session in every API route except sign-in, sign-out and health", async () => {
    const { globSync } = await import("node:fs");
    const open = ["auth/login", "auth/logout", "health"].map((r) => `src/app/api/${r}/route.ts`);
    const routes = globSync("src/app/api/**/route.ts").filter((r) => !open.includes(r));
    assert.ok(routes.length > 20);
    for (const route of routes) {
      const code = await readFile(route, "utf8");
      const handlers = code.match(/export async function (GET|POST|PUT|PATCH|DELETE)/g) ?? [];
      const checks =
        code.match(/await (requireApiSession|getSessionFromRequest|getCurrentSession)\(/g) ?? [];
      assert.ok(checks.length >= handlers.length, `${route} has a handler without a session check`);
    }
  });

  it("exposes no public signup or registration routes", async () => {
    const { existsSync } = await import("node:fs");
    assert.equal(existsSync(path.join(process.cwd(), "src/app/signup")), false);
    assert.equal(existsSync(path.join(process.cwd(), "src/app/register")), false);
    assert.equal(existsSync(path.join(process.cwd(), "src/app/api/auth/register")), false);
    assert.equal(existsSync(path.join(process.cwd(), "src/app/api/auth/signup")), false);
  });
});
