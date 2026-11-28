import test from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { migrate, openDb } from "../lib/db.js";
import { authenticate } from "../lib/auth.js";
import * as c from "../lib/complaints.js";
import { MAX_PHOTO_BYTES, MAX_THUMB_BYTES, validatePhoto, validateThumb } from "../lib/photo.js";
import { resetLimits } from "../lib/ratelimit.js";
import * as strings from "../lib/strings.js";

const sample = {
  issue_type: "pothole", language: "en", problem: "big hole", city: "Pune", place: "MG Road",
  landmark: null, duration: null, location_url: null, danger: false, extraction_mode: "rules",
};

const thumbBytes = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500, 3)]);
const jpeg = (size = 2000) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size, 7)]);
const b64 = (bytes) => bytes.toString("base64");

function setup() {
  resetLimits();
  const db = openDb(":memory:");
  const a = authenticate(db, { phone: "9000000001", pin: "1234" }, "a").userId;
  const b = authenticate(db, { phone: "9000000002", pin: "5678" }, "b").userId;
  return { db, a, b };
}

const photoColumns = (db) => db.prepare("PRAGMA table_info(complaints)").all().map((col) => col.name).filter((n) => n.startsWith("photo"));

test("migration adds the photo columns to an old database, and is safe to repeat", () => {
  const old = new Database(":memory:");
  old.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY);
    CREATE TABLE complaints (id INTEGER PRIMARY KEY, complaint_number TEXT, user_id INTEGER, deleted_at TEXT);
    INSERT INTO complaints (complaint_number, user_id) VALUES ('RC-0000-0001', 1);`);
  assert.deepEqual(photoColumns(old), []);
  migrate(old);
  migrate(old);
  assert.deepEqual(photoColumns(old).sort(), ["photo", "photo_mime", "photo_thumb"]);
  assert.equal(old.prepare("SELECT COUNT(*) AS n FROM complaints").get().n, 1, "existing rows are kept");
});

test("a fresh database has the photo columns, and reopening changes nothing", () => {
  const { db } = setup();
  assert.deepEqual(photoColumns(db).sort(), ["photo", "photo_mime", "photo_thumb"]);
  migrate(db);
  assert.deepEqual(photoColumns(db).sort(), ["photo", "photo_mime", "photo_thumb"]);
});

test("a valid JPEG is accepted and stored", () => {
  const { db, a } = setup();
  const checked = validatePhoto(b64(jpeg()));
  assert.equal(checked.ok, true);
  const number = c.saveComplaint(db, a, c.validateComplaint(sample), checked.bytes, thumbBytes);
  const row = db.prepare("SELECT photo, photo_mime FROM complaints WHERE complaint_number = ?").get(number);
  assert.equal(row.photo_mime, "image/jpeg");
  assert.ok(row.photo.equals(jpeg()));
});

test("a complaint without a photo still saves", () => {
  const { db, a } = setup();
  const number = c.saveComplaint(db, a, c.validateComplaint(sample));
  assert.equal(c.listComplaints(db, a)[0].hasPhoto, false);
  assert.equal(c.getPhoto(db, a, number), null);
});

test("a non-JPEG, an oversize file, an empty body and bad base64 are rejected with a reason", () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(100)]);
  assert.deepEqual(validatePhoto(b64(png)), { ok: false, reason: "photo_not_jpeg" });
  assert.deepEqual(validatePhoto(b64(jpeg(MAX_PHOTO_BYTES))), { ok: false, reason: "photo_too_big" });
  assert.deepEqual(validatePhoto(b64(jpeg(MAX_PHOTO_BYTES * 3))), { ok: false, reason: "photo_too_big" });
  assert.deepEqual(validatePhoto(""), { ok: false, reason: "photo_empty" });
  assert.deepEqual(validatePhoto(undefined), { ok: false, reason: "photo_empty" });
  assert.deepEqual(validatePhoto(42), { ok: false, reason: "photo_empty" });
  assert.deepEqual(validatePhoto("not base64!!"), { ok: false, reason: "photo_not_base64" });
  assert.equal(validatePhoto(b64(jpeg(MAX_PHOTO_BYTES - 10))).ok, true, "just under the limit is fine");
});

test("only the owner gets the photo; others and signed-out callers get nothing", () => {
  const { db, a, b } = setup();
  const number = c.saveComplaint(db, a, c.validateComplaint(sample), jpeg(), thumbBytes);
  assert.ok(c.getPhoto(db, a, number).equals(jpeg()));
  assert.equal(c.getPhoto(db, b, number), null);
  assert.equal(c.getPhoto(db, null, number), null);
  // ?size=thumb returns the thumbnail, with the same owner-only rules.
  assert.ok(c.getPhoto(db, a, number, "thumb").equals(thumbBytes));
  assert.equal(c.getPhoto(db, b, number, "thumb"), null);
  assert.equal(c.getPhoto(db, null, number, "thumb"), null);
  assert.equal(c.getPhoto(db, a, "RC-0000-0000"), null);
});

test("an older complaint with a photo but no thumbnail still gets a thumbnail response", () => {
  const { db, a, b } = setup();
  const number = c.saveComplaint(db, a, c.validateComplaint(sample), jpeg());
  assert.ok(c.getPhoto(db, a, number, "thumb").equals(jpeg()), "falls back to the full photo");
  assert.equal(c.getPhoto(db, b, number, "thumb"), null);
  const none = c.saveComplaint(db, a, c.validateComplaint(sample));
  assert.equal(c.getPhoto(db, a, none, "thumb"), null, "no photo means 404");
});

test("thumbnail validation: a small JPEG passes; oversize, non-JPEG, empty and junk are rejected", () => {
  assert.equal(validateThumb(b64(thumbBytes)).ok, true);
  assert.deepEqual(validateThumb(b64(jpeg(MAX_THUMB_BYTES))), { ok: false, reason: "thumb_too_big" });
  assert.deepEqual(validateThumb(b64(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(50)]))), { ok: false, reason: "thumb_not_jpeg" });
  assert.deepEqual(validateThumb(""), { ok: false, reason: "thumb_empty" });
  assert.deepEqual(validateThumb(undefined), { ok: false, reason: "thumb_empty" });
  assert.deepEqual(validateThumb("%%%"), { ok: false, reason: "thumb_not_base64" });
});

test("lists carry only hasPhoto, and the public look-up reveals nothing about a photo", () => {
  const { db, a } = setup();
  const withPhoto = c.saveComplaint(db, a, c.validateComplaint(sample), jpeg(), thumbBytes);
  const [row] = c.listComplaints(db, a);
  assert.equal(row.hasPhoto, true);
  assert.equal("photo" in row || "photo_mime" in row || "photo_thumb" in row || "has_photo" in row, false);
  assert.ok(!JSON.stringify(c.listComplaints(db, a)).includes(thumbBytes.toString("base64")), "no image data in the list");
  assert.deepEqual(Object.keys(c.lookupComplaint(db, withPhoto)).sort(), ["date", "issue_type", "status"]);
});

test("deleting clears the image as well as hiding the complaint", () => {
  const { db, a } = setup();
  const number = c.saveComplaint(db, a, c.validateComplaint(sample), jpeg(), thumbBytes);
  assert.equal(c.softDeleteAll(db, a), 1);
  const row = db.prepare("SELECT photo, photo_mime, photo_thumb, deleted_at FROM complaints WHERE complaint_number = ?").get(number);
  assert.equal(row.photo, null);
  assert.equal(row.photo_thumb, null);
  assert.equal(row.photo_mime, null);
  assert.ok(row.deleted_at);
  assert.equal(c.getPhoto(db, a, number), null);
  assert.equal(c.getPhoto(db, a, number, "thumb"), null);
});

test("every photo string exists in en and hi", () => {
  const keys = ["addPhoto", "removePhoto", "photoTooBig", "photoNotImage", "photoHint", "photoUnsupported", "photoInvalid", "photoAlt"];
  for (const key of keys) {
    assert.ok(strings.PAGE[key]?.en?.trim(), `PAGE.${key}.en is missing`);
    assert.ok(strings.PAGE[key]?.hi?.trim(), `PAGE.${key}.hi is missing`);
  }
});
