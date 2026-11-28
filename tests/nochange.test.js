// "What should I change?" must accept "nothing" as an answer.
import test from "node:test";
import assert from "node:assert/strict";
import { createSession } from "../lib/flow.js";
import { extractLocal } from "../lib/extract-local.js";
import { parseKeep } from "../lib/parse.js";
import { t } from "../lib/strings.js";

test("ways of saying nothing needs changing", () => {
  for (const text of [
    "no", "no no", "nahi", "nhi", "no no, nothing no change", "kuch nhi", "kuch nahi badalna",
    "nothing to change", "don't change anything", "koi change nahi", "sab sahi hai", "all good",
    "कुछ नहीं", "कोई बदलाव नहीं", "नो नो नथिंग नो चेंज", "बदलना नहीं है",
  ]) assert.equal(parseKeep(text), true, text);
});

test("a field name or a real change request is not 'nothing'", () => {
  for (const text of [
    "change", "badlo", "city", "no, change the city", "jagah sahi nahi hai", "galat hai",
    "not all good", "sab sahi nahi hai", "kuch aur", "mumble",
  ]) assert.equal(parseKeep(text), false, text);
});

const say = (text) => ({ type: "text", text });

async function run(afterReview) {
  const queue = [
    say("there is a big pothole"), say("yes"), say("Pune, MG Road, near Sharma store, since two days"),
    say("no"), ...afterReview,
    say("9876543210"), say("yes"), say("1234"), say("done"),
  ];
  const saved = [];
  const prompts = [];
  let user = null;
  const io = {
    aiConfigured: false,
    turn: async (prompt) => {
      prompts.push(prompt);
      if (!queue.length) throw new Error(`Script ran out at: ${prompt}`);
      return queue.shift();
    },
    pause: async () => {},
    say: async () => {},
    saveDraft() {}, onDraft() {}, clearDraft() {},
    extract: async ({ text }) => ({ fields: extractLocal(text), mode: "rules" }),
    location: async () => null,
    me: async () => user,
    auth: async () => { user = {}; return { ok: true }; },
    save: async (draft) => { saved.push(structuredClone(draft)); return { ok: true, number: "RC-4821-3907" }; },
    setStatus: async () => ({}),
  };
  await createSession(io, "en").report(null);
  assert.equal(queue.length, 0);
  return { saved, prompts };
}

for (const [name, steps] of [
  ["after saying change", [say("change"), say("no no, nothing no change"), say("yes")]],
  ["after saying no", [say("no"), say("kuch nhi"), say("yes")]],
  ["straight at the review", [say("nothing to change"), say("yes")]],
  ["with the on-screen button", [say("change"), { type: "choice", value: "keep" }, say("yes")]],
]) {
  test(`nothing to change ${name}: asks to save, then saves unchanged`, async () => {
    const { saved, prompts } = await run(steps);
    assert.equal(saved.length, 1);
    assert.deepEqual(saved[0].changes, {});
    assert.ok(prompts.some((p) => p.startsWith(t("keepAsk", "en"))));
  });
}
