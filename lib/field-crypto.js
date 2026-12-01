// Optional encryption of complaint text and photos in the database (AES-256-GCM).
// On only when DB_ENCRYPTION_KEY is set. Rows saved without it stay readable as they are.
// It protects a copied database file, not a server whose settings (and key) are also exposed.

import crypto from "node:crypto";

const TEXT_MARK = "enc:v1:";
const BYTES_MARK = Buffer.from("ENC1");
export const UNREADABLE = "[Cannot be decrypted]";

function key() {
  const secret = process.env.DB_ENCRYPTION_KEY;
  if (!secret) return null;
  // A short key is refused, so nobody believes data is protected when it barely is.
  if (secret.length < 32) throw new Error("DB_ENCRYPTION_KEY must be at least 32 characters");
  return crypto.createHash("sha256").update(secret).digest();
}

// `column` is bound to the result, so a value cannot be moved to another column.
function seal(bytes, column, k) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", k, iv).setAAD(Buffer.from(column));
  const body = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

function open(sealed, column, k) {
  const decipher = crypto.createDecipheriv("aes-256-gcm", k, sealed.subarray(0, 12), { authTagLength: 16 })
    .setAAD(Buffer.from(column)).setAuthTag(sealed.subarray(12, 28));
  return Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]);
}

export function encryptText(value, column) {
  const k = key();
  return !k || value === null ? value : TEXT_MARK + seal(Buffer.from(value, "utf8"), column, k).toString("base64");
}

export function decryptText(value, column) {
  if (typeof value !== "string" || !value.startsWith(TEXT_MARK)) return value;
  try {
    return open(Buffer.from(value.slice(TEXT_MARK.length), "base64"), column, key()).toString("utf8");
  } catch {
    return UNREADABLE; // wrong or missing key, or altered data
  }
}

export function encryptBytes(value, column) {
  const k = key();
  return !k || !value ? value : Buffer.concat([BYTES_MARK, seal(value, column, k)]);
}

// A photo that cannot be decrypted is treated as missing.
export function decryptBytes(value, column) {
  if (!value || !value.subarray(0, 4).equals(BYTES_MARK)) return value;
  try {
    return open(value.subarray(4), column, key());
  } catch {
    return null;
  }
}
