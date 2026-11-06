import assert from "node:assert/strict";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import test from "node:test";

const OLD_AUTH = "old-auth-secret-for-rotation-test";
const OLD_KEY = "old-encryption-key-for-rotation-test";
const CURRENT_KEY = "new-encryption-key-for-rotation-test";

function encryptWith(material: string, plaintext: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", createHash("sha256").update(material).digest(), iv);
  const encrypted = cipher.update(plaintext, "utf8", "hex") + cipher.final("hex");
  return { encrypted, iv: iv.toString("hex"), tag: cipher.getAuthTag().toString("hex") };
}

process.env.BETTER_AUTH_SECRET = "new-auth-secret-for-rotation-test";
process.env.ENCRYPTION_KEY = CURRENT_KEY;
process.env.ENCRYPTION_KEY_PREVIOUS = ` ${OLD_KEY}, , ${OLD_AUTH}, ${OLD_KEY} `;
const { encryptApiKey, decryptApiKey } = await import("./crypto.js");
const { env } = await import("./env.js");

for (const material of [OLD_AUTH, OLD_KEY]) {
  test(`retired material still decrypts during rotation: ${material}`, () => {
    const row = encryptWith(material, "sk-legacy-row");
    assert.equal(decryptApiKey(row.encrypted, row.iv, row.tag), "sk-legacy-row");
  });
}

test("new rows use only the current encryption key", () => {
  const row = encryptApiKey("sk-new-row");
  const decipher = createDecipheriv("aes-256-gcm", createHash("sha256").update(CURRENT_KEY).digest(), Buffer.from(row.iv, "hex"));
  decipher.setAuthTag(Buffer.from(row.tag, "hex"));
  assert.equal(decipher.update(row.encrypted, "hex", "utf8") + decipher.final("utf8"), "sk-new-row");
  assert.equal(decryptApiKey(row.encrypted, row.iv, row.tag), "sk-new-row");
});

test("rows derived from the current auth secret survive enabling a dedicated key", () => {
  const row = encryptWith(env.BETTER_AUTH_SECRET, "sk-auth-derived");
  assert.equal(decryptApiKey(row.encrypted, row.iv, row.tag), "sk-auth-derived");
});

test("encryption still falls back to the auth secret when no dedicated key is set", () => {
  const original = env.ENCRYPTION_KEY;
  try {
    env.ENCRYPTION_KEY = undefined;
    const row = encryptApiKey("sk-auth-fallback");
    const decipher = createDecipheriv("aes-256-gcm", createHash("sha256").update(env.BETTER_AUTH_SECRET).digest(), Buffer.from(row.iv, "hex"));
    decipher.setAuthTag(Buffer.from(row.tag, "hex"));
    assert.equal(decipher.update(row.encrypted, "hex", "utf8") + decipher.final("utf8"), "sk-auth-fallback");
    assert.equal(decryptApiKey(row.encrypted, row.iv, row.tag), "sk-auth-fallback");
  } finally {
    env.ENCRYPTION_KEY = original;
  }
});

test("foreign keys, tampered ciphertext and malformed input fail closed", () => {
  const foreign = encryptWith("someone-elses-key", "sk-foreign");
  assert.equal(decryptApiKey(foreign.encrypted, foreign.iv, foreign.tag), null);
  const row = encryptApiKey("sk-current");
  const tampered = (row.encrypted.startsWith("00") ? "01" : "00") + row.encrypted.slice(2);
  assert.equal(decryptApiKey(tampered, row.iv, row.tag), null);
  assert.equal(decryptApiKey("invalid", "invalid", "invalid"), null);
});
