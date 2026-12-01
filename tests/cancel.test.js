// "Cancel this complaint?" is asked only while a complaint is unsaved.
import test from "node:test";
import assert from "node:assert/strict";
import { createSession } from "../lib/flow.js";
import { extractLocal } from "../lib/extract-local.js";
import { t } from "../lib/strings.js";

const say = (text) => ({ type: "text", text });
const tap = (value) => ({ type: "choice", value });
const home = { type: "home" };
const cancel = { type: "cancel" };

function fake(turns, { signedIn = false } = {}) {
  const queue = [...turns];
  const log = { prompts: [], said: [], saved: 0, removed: 0, queue };
  let user = signedIn ? {} : null;
  const io = {
    aiConfigured: false,
    turn: async (prompt) => {
      log.prompts.push(prompt);
      if (!queue.length) throw new Error(`Script ran out at: ${prompt}`);
      return queue.shift();
    },
    pause: async () => {},
    say: async (text) => { log.said.push(text); },
    saveDraft() {}, onDraft() {}, clearDraft() {},
    extract: async ({ text }) => ({ fields: extractLocal(text), mode: "rules" }),
    location: async () => null,
    me: async () => user,
    auth: async () => { user = {}; return { ok: true }; },
    save: async () => { log.saved += 1; return { ok: true, number: "RC-4821-3907" }; },
    remove: async () => { log.removed += 1; },
    list: async () => [],
    setStatus: async () => ({}),
  };
  return { session: createSession(io, "en"), log };
}

const asked = (log) => log.prompts.some((prompt) => prompt.includes(t("confirmCancel", "en")));
const upToSharing = [
  say("there is a big pothole"), say("yes"), say("Pune, MG Road, near Sharma store, since two days"),
  say("no"), say("yes"), say("9876543210"), say("yes"), say("1234"),
];

for (const [name, answer] of [["Home or the Cancel button", cancel], ["saying cancel", say("cancel")], ["a leave tap", home]]) {
  test(`on the share screen, ${name} leaves without asking`, async () => {
    const { session, log } = fake([...upToSharing, answer]);
    await session.report(null);
    assert.equal(log.queue.length, 0);
    assert.equal(log.saved, 1);
    assert.ok(!asked(log));
    assert.ok(!log.said.includes(t("cancelled", "en")));
  });
}

test("Cancel during a status check leaves without asking", async () => {
  for (const answer of [cancel, say("cancel")]) {
    const { session, log } = fake([answer]);
    assert.equal(await session.status(), false);
    assert.ok(!asked(log));
    assert.deepEqual(log.said, []);
  }
});

test("Cancel while signing in to delete says nothing was deleted", async () => {
  const { session, log } = fake([cancel]);
  await session.remove();
  assert.ok(!asked(log));
  assert.equal(log.removed, 0);
  assert.equal(log.said.at(-1), t("notDeleted", "en"));
});

test("Cancel or no at the delete question deletes nothing", async () => {
  for (const answer of [cancel, say("cancel"), tap("no"), home]) {
    const { session, log } = fake([answer], { signedIn: true });
    await session.remove();
    assert.equal(log.removed, 0);
    assert.equal(log.said.at(-1), t("notDeleted", "en"));
  }
});

test("an unsaved report still asks, including while signing in to save it", async () => {
  const early = fake([cancel, tap("yes")]);
  await early.session.report(null);
  assert.ok(asked(early.log));

  const signingIn = fake([...upToSharing.slice(0, 5), cancel, tap("yes")]);
  await signingIn.session.report(null);
  assert.ok(asked(signingIn.log));
  assert.equal(signingIn.log.saved, 0);
});

test("after sharing or deleting, a new report asks again", async () => {
  const { session, log } = fake([...upToSharing, cancel, cancel, tap("yes")]);
  await session.report(null);
  await session.report(null);
  assert.ok(asked(log));
});
