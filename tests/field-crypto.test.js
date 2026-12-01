// With a key, a copied database must not show the person's words or photos.
import test from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../lib/db.js";
import * as c from "../lib/complaints.js";
import { UNREADABLE, decryptText, encryptText } from "../lib/field-crypto.js";

const sample = { issue_type: "pothole", language: "en", problem: "Secret words", city: "Pune", place: "Hidden Lane", landmark: "Blue gate", danger: false };
const photo = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3, 4]);
const thumb = Buffer.from([0xff, 0xd8, 0xff, 9]);
const KEY = "k".repeat(40);

function withKey(value, run) {
  const before = process.env.DB_ENCRYPTION_KEY;
  if (value === null) delete process.env.DB_ENCRYPTION_KEY;
  else process.env.DB_ENCRYPTION_KEY = value;
  try {
    return run();
  } finally {
    if (before === undefined) delete process.env.DB_ENCRYPTION_KEY;
    else process.env.DB_ENCRYPTION_KEY = before;
  }
}

function saved(key) {
  const db = openDb(":memory:");
  const user = db.prepare("INSERT INTO users (phone, pin_hash) VALUES ('9000000001', 'x')").run().lastInsertRowid;
  const number = withKey(key, () => c.saveComplaint(db, user, c.validateComplaint(sample), photo, thumb));
  return { db, user, number, raw: db.prepare("SELECT * FROM complaints").get() };
}

test("with a key, stored text and photos are unreadable, and the owner still sees them", () => {
  const { db, user, number, raw } = saved(KEY);
  for (const field of ["problem", "city", "place", "landmark"]) assert.match(raw[field], /^enc:v1:/);
  assert.doesNotMatch(JSON.stringify(raw), /Secret words|Hidden Lane|Blue gate/);
  assert.ok(!raw.photo.includes(photo) && !raw.photo_thumb.includes(thumb));
  withKey(KEY, () => {
    const [row] = c.listComplaints(db, user);
    assert.equal(row.problem, "Secret words");
    assert.equal(row.place, "Hidden Lane");
    assert.equal(row.duration, null);
    assert.deepEqual(c.getPhoto(db, user, number), photo);
    assert.deepEqual(c.getPhoto(db, user, number, "thumb"), thumb);
  });
});

test("a wrong or missing key shows nothing and does not crash", () => {
  const { db, user, number } = saved(KEY);
  for (const key of ["w".repeat(40), null]) {
    withKey(key, () => {
      assert.equal(c.listComplaints(db, user)[0].problem, UNREADABLE);
      assert.equal(c.getPhoto(db, user, number), null);
    });
  }
});

test("without a key nothing changes, and old rows stay readable after adding one", () => {
  const { db, user, number, raw } = saved(null);
  assert.equal(raw.problem, "Secret words");
  withKey(KEY, () => {
    assert.equal(c.listComplaints(db, user)[0].problem, "Secret words");
    assert.deepEqual(c.getPhoto(db, user, number), photo);
  });
});

test("a short key is refused, and a value cannot be moved to another column", () => {
  withKey("short", () => assert.throws(() => encryptText("x", "city")));
  withKey(KEY, () => {
    const value = encryptText("Pune", "city");
    assert.equal(decryptText(value, "city"), "Pune");
    assert.equal(decryptText(value, "place"), UNREADABLE);
    assert.notEqual(encryptText("Pune", "city"), value);
  });
});
