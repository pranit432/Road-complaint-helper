// Checks uploaded complaint photos. The browser resizes and re-encodes them as JPEG first,
// but the server never trusts that: it checks the size and the JPEG signature itself.

export const MAX_PHOTO_BYTES = 1024 * 1024;
export const MAX_THUMB_BYTES = 60 * 1024;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

function validateJpeg(value, maxBytes, prefix) {
  const fail = (reason) => ({ ok: false, reason: `${prefix}_${reason}` });
  if (typeof value !== "string" || !value) return fail("empty");
  // Rejected before decoding, so a huge string is never turned into a huge buffer.
  if (value.length > Math.ceil((maxBytes * 4) / 3) + 4) return fail("too_big");
  if (!BASE64.test(value) || value.length % 4 !== 0) return fail("not_base64");
  const bytes = Buffer.from(value, "base64");
  if (bytes.length === 0) return fail("empty");
  if (bytes.length > maxBytes) return fail("too_big");
  if (!(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) return fail("not_jpeg");
  return { ok: true, bytes };
}

// Each returns { ok: true, bytes: Buffer } or { ok: false, reason }.
export const validatePhoto = (value) => validateJpeg(value, MAX_PHOTO_BYTES, "photo");
export const validateThumb = (value) => validateJpeg(value, MAX_THUMB_BYTES, "thumb");
