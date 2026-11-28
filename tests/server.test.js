import test from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../lib/db.js";
import { authenticate, createSessionToken, endSession, userForToken } from "../lib/auth.js";
import * as c from "../lib/complaints.js";
import { extract, parseModelJson } from "../lib/ai-extract.js";
import { resetLimits } from "../lib/ratelimit.js";

const sample = {
  issue_type: "pothole", language: "hi", problem: "bada gaddha", city: "Pune", place: "MG Road",
  landmark: null, duration: null, location_url: null, danger: false, extraction_mode: "rules",
};

function setup() {
  resetLimits();
  const db = openDb(":memory:");
  const a = authenticate(db, { phone: "9000000001", pin: "1234" }, "a").userId;
  const b = authenticate(db, { phone: "9000000002", pin: "5678" }, "b").userId;
  return { db, a, b };
}

test("register, sign in, wrong PIN lock and longer second lock", () => {
  resetLimits();
  const db = openDb(":memory:");
  const who = { phone: "9000000009", pin: "1111" };
  const bad = { phone: who.phone, pin: "2222" };
  const start = new Date("2026-11-28T10:00:00Z");
  assert.equal(authenticate(db, who, "x", start).created, true);
  assert.equal(authenticate(db, who, "x", start).created, false);
  for (let left = 4; left >= 1; left -= 1) assert.equal(authenticate(db, bad, "x", start).triesLeft, left);
  assert.deepEqual(authenticate(db, bad, "x", start), { ok: false, reason: "locked", minutes: 10 });
  assert.equal(authenticate(db, who, "x", start).reason, "locked");
  const later = new Date(start.getTime() + 11 * 60000);
  for (let i = 0; i < 4; i += 1) authenticate(db, bad, "x", later);
  assert.equal(authenticate(db, bad, "x", later).minutes, 60);
  assert.doesNotMatch(db.prepare("SELECT pin_hash FROM users").get().pin_hash, /1111/);
});

test("invalid input, sign-up limit and sessions", () => {
  const { db, a } = setup();
  assert.equal(authenticate(db, { phone: "12345", pin: "1234" }, "z").reason, "invalid");
  assert.equal(authenticate(db, { phone: "9000000003", pin: "12" }, "z").reason, "invalid");
  const results = [3, 4, 5, 6].map((n) => authenticate(db, { phone: `900000001${n}`, pin: "1234" }, "same"));
  assert.deepEqual(results.map((r) => r.ok), [true, true, true, false]);
  const token = createSessionToken(db, a);
  assert.equal(userForToken(db, token).id, a);
  assert.equal(db.prepare("SELECT 1 FROM sessions WHERE token = ?").get(token), undefined, "raw token is not stored");
  endSession(db, token);
  assert.equal(userForToken(db, token), null);
});

test("validation", () => {
  assert.ok(c.validateComplaint(sample));
  assert.equal(c.validateComplaint({ ...sample, city: " " }), null);
  assert.equal(c.validateComplaint({ ...sample, issue_type: "x" }), null);
  assert.equal(c.validateComplaint({ ...sample, problem: "a".repeat(1001) }), null);
  assert.equal(c.validateComplaint({ ...sample, landmark: "a".repeat(201) }), null);
  assert.equal(c.validateComplaint({ ...sample, location_url: "https://evil.example/" }), null);
  assert.ok(c.validateComplaint({ ...sample, location_url: "https://maps.google.com/?q=18.52040,73.85670" }));
  assert.equal(c.validateComplaint({ ...sample, status: "Sent" }).status, undefined);
});

test("daily limit survives deleting; users are separate", () => {
  const { db, a, b } = setup();
  const data = c.validateComplaint(sample);
  const numbers = Array.from({ length: 5 }, () => c.saveComplaint(db, a, data));
  numbers.forEach((n) => assert.match(n, /^RC-\d{4}-\d{4}$/));
  assert.equal(c.saveComplaint(db, a, data), null);
  assert.equal(c.listComplaints(db, b).length, 0);
  assert.equal(c.softDeleteAll(db, b), 0);
  assert.equal(c.listComplaints(db, a).length, 5);
  assert.equal(c.softDeleteAll(db, a), 5);
  assert.equal(c.listComplaints(db, a).length, 0);
  assert.equal(c.lookupComplaint(db, numbers[0]), null);
  assert.equal(c.saveComplaint(db, a, data), null);
});

test("lookup shows only type, status and date; status moves in order, owner only", () => {
  const { db, a, b } = setup();
  const number = c.saveComplaint(db, a, c.validateComplaint(sample));
  assert.deepEqual(Object.keys(c.lookupComplaint(db, number)).sort(), ["date", "issue_type", "status"]);
  assert.equal(c.updateStatus(db, a, number, "sent").reason, "not_opened");
  assert.equal(c.updateStatus(db, b, number, "opened").reason, "not_found");
  assert.equal(c.updateStatus(db, a, number, "received").reason, "invalid");
  assert.match(c.updateStatus(db, a, number, "opened").status, /^Opened in WhatsApp on /);
  assert.match(c.updateStatus(db, a, number, "sent").status, /^Sent by you on /);
  assert.match(c.updateStatus(db, a, number, "opened").status, /^Sent by you on /);
});

const input = { text: "Pune mein MG Road ka kona, do din se gaddha", language: "hi", issueType: "pothole" };
const reply = (text, ok = true) => async () => ({ ok, status: ok ? 200 : 400, json: async () => ({ choices: [{ message: { content: text } }] }) });
const good = JSON.stringify({ problem: "gaddha", city: "", place: "MG Road ka kona", landmark: null, duration: null });

test("extraction: no key, success with gaps filled, and every failure falls back", async () => {
  assert.equal((await extract(input, {})).mode, "rules");

  const ai = await extract(input, { env: { AI_API_KEY: "k" }, fetchImpl: reply(good) });
  assert.equal(ai.mode, "ai");
  assert.equal(ai.fields.place, "MG Road ka kona", "model value is not overwritten");
  assert.equal(ai.fields.city, "Pune", "empty string counts as missing");
  assert.equal(ai.fields.duration, "do din se");

  const failures = [
    reply("not json"), reply(JSON.stringify({ city: "x" })), reply(good, false),
    async () => { throw new Error("offline"); },
    (url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))),
  ];
  const keepAlive = setTimeout(() => {}, 2000);
  for (const fetchImpl of failures) {
    const result = await extract(input, { env: { AI_API_KEY: "k" }, fetchImpl, timeoutMs: 50 });
    assert.equal(result.mode, "rules-fallback");
    assert.equal(result.fields.city, "Pune");
  }
  clearTimeout(keepAlive);
  assert.equal((await extract(input, { env: { AI_API_KEY: "k" }, withinLimit: () => false })).mode, "rules-fallback");
});

test("model output with extra fields is rejected, and the key is sent as a header", async () => {
  assert.throws(() => parseModelJson(JSON.stringify({ ...JSON.parse(good), warning: "x" })));
  let seen;
  await extract(input, { env: { AI_API_KEY: "secret-value" }, fetchImpl: async (url, options) => { seen = { url, options }; return reply(good)(); } });
  assert.doesNotMatch(seen.url, /secret-value/);
  assert.equal(seen.options.headers.authorization, "Bearer secret-value");
  assert.doesNotMatch(seen.options.body, /secret-value/);
});
