// Show and speak: a photo may only suggest a type from our own list, and the user confirms it.
import test from "node:test";
import assert from "node:assert/strict";
import { PHOTO_TIMEOUT_MS, PHOTO_TYPES, suggestType } from "../lib/ai-extract.js";
import { createSession } from "../lib/flow.js";
import { extractLocal } from "../lib/extract-local.js";
import { t } from "../lib/strings.js";

const env = { AI_API_KEY: "secret-key" };
const reply = (content) => async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content } }] }) });

test("the photo is sent as an image, limited to our list", async () => {
  let seen;
  const result = await suggestType("QUJD", {
    env,
    fetchImpl: async (url, options) => { seen = { url, options, body: JSON.parse(options.body) }; return reply('{"issue_type":"pothole"}')(); },
  });
  assert.deepEqual(result, { type: "pothole", mode: "ai" });
  assert.equal(seen.body.messages[1].content[1].image_url.url, "data:image/jpeg;base64,QUJD");
  assert.deepEqual(seen.body.response_format.json_schema.schema.properties.issue_type.enum, [...PHOTO_TYPES, "unsure"]);
  assert.ok(!PHOTO_TYPES.includes("other"));
  assert.doesNotMatch(seen.url + seen.options.body, /secret-key/);
});

test("anything outside the list is treated as unsure", async () => {
  for (const content of ['{"issue_type":"unsure"}', '{"issue_type":"Call the police now"}', '{"issue_type":"other"}', "{}", "null"]) {
    assert.equal((await suggestType("QUJD", { env, fetchImpl: reply(content) })).type, null, content);
  }
});

test("no key, a limit or a failure never guesses", async () => {
  const failing = async () => ({ ok: false, status: 400, json: async () => ({}) });
  assert.equal((await suggestType("QUJD", {})).mode, "unavailable");
  assert.equal((await suggestType("QUJD", { env, withinLimit: () => false })).mode, "unavailable");
  assert.equal((await suggestType("QUJD", { env, fetchImpl: failing })).type, null);
  assert.equal((await suggestType("QUJD", { env, fetchImpl: reply("not json") })).type, null);
  assert.ok(PHOTO_TIMEOUT_MS < 15000);
});

const say = (text) => ({ type: "text", text });
const tap = (value) => ({ type: "choice", value });

async function report(script, { suggestion, aiConfigured = true }) {
  const queue = [...script];
  const log = { turns: [], said: [], saved: null };
  let user = null;
  const io = {
    aiConfigured,
    turn: async (prompt, options) => {
      log.turns.push({ prompt, options });
      if (!queue.length) throw new Error(`Script ran out at: ${prompt}`);
      return queue.shift();
    },
    pause: async () => {},
    say: async (text) => { log.said.push(text); },
    saveDraft() {}, onDraft() {}, clearDraft() {},
    suggestType: async () => suggestion(),
    extract: async ({ text }) => ({ fields: extractLocal(text), mode: "rules" }),
    location: async () => null,
    me: async () => user,
    auth: async () => { user = {}; return { ok: true }; },
    save: async (draft) => { log.saved = structuredClone(draft); return { ok: true, number: "RC-4821-3907" }; },
    setStatus: async () => ({}),
  };
  await createSession(io, "en").report(null);
  assert.equal(queue.length, 0);
  return log;
}

const rest = [say("Pune, MG Road, near Sharma store, since two days"), say("no"), say("yes"), say("9876543210"), say("yes"), say("1234"), say("done")];

test("show, confirm by voice, then speak the details", async () => {
  const log = await report([tap("__photo"), say("yes"), ...rest], { suggestion: () => "pothole" });
  assert.equal(log.turns[0].options.photoAsk, true);
  assert.ok(log.turns[1].prompt.startsWith(t("photoType", "en", { type: "Pothole or damaged road" })));
  assert.equal(log.saved.issue_type, "pothole");
  assert.equal(log.saved.city, "Pune");
});

test("saying no to the suggestion lets the user choose", async () => {
  const log = await report([tap("__photo"), say("no"), tap("garbage"), ...rest], { suggestion: () => "pothole" });
  assert.equal(log.saved.issue_type, "garbage");
});

test("an unsure or failed photo check asks the user to choose", async () => {
  for (const suggestion of [() => null, () => { throw new Error("offline"); }]) {
    const log = await report([tap("__photo"), tap("garbage"), ...rest], { suggestion });
    assert.ok(log.said.includes(t("photoUnsure", "en")));
    assert.equal(log.saved.issue_type, "garbage");
  }
});

test("without AI the photo question is not offered", async () => {
  const log = await report([tap("garbage"), ...rest], { suggestion: () => "pothole", aiConfigured: false });
  assert.equal(log.turns[0].options.photoAsk, false);
});
