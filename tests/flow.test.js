// Runs whole conversations with a scripted "microphone".
import test from "node:test";
import assert from "node:assert/strict";
import { createSession } from "../lib/flow.js";
import { buildLetter } from "../lib/letter.js";
import { extractLocal } from "../lib/extract-local.js";

// Most scripts answer in Hindi; the app itself defaults to English.
const start = (io, lang = "hi") => createSession(io, lang);
const say = (text) => ({ type: "text", text });
const tap = (value) => ({ type: "choice", value });

function fakeIO(script, overrides = {}) {
  const log = { prompts: [], said: [], saved: [], status: [], paused: [], cleared: 0, draft: null, opened: 0 };
  const queue = [...script];
  let user = null;
  const next = (prompt, options) => {
    log.prompts.push(prompt);
    if (!queue.length) throw new Error(`Script ran out at: ${prompt}`);
    const item = queue.shift();
    return typeof item === "function" ? item(prompt, options) : item;
  };
  const io = {
    aiConfigured: false,
    turn: async (prompt, options) => next(prompt, options),
    pause: async (text) => { log.paused.push(text); return { type: "retry" }; },
    say: async (text) => { log.said.push(text); },
    saveDraft: (draft) => { log.draft = structuredClone(draft); },
    onDraft: () => {},
    clearDraft: () => { log.cleared += 1; log.draft = null; },
    extract: async ({ text }) => ({ fields: extractLocal(text), mode: "rules" }),
    location: async () => null,
    me: async () => user,
    auth: async () => { user = { phone: "******3210" }; return { ok: true, created: true }; },
    save: async (draft) => { log.saved.push(structuredClone(draft)); return { ok: true, number: "RC-4821-3907" }; },
    openWhatsApp: () => { log.opened += 1; return true; },
    copy: async () => true,
    setStatus: async (number, action) => { log.status.push(action); return { status: "x" }; },
    ...overrides,
  };
  return { io, log, left: queue };
}

const toReview = [
  say("sadak pe bada gaddha hai"),
  say("haan"),
  say("Pune mein MG Road par, Sharma store ke paas, do din se"),
  say("nahi"),
];
const login = [say("nau aath saat chhe paanch chaar teen do ek zero"), say("haan"), say("1234")];

test("full hands-free report; only the PIN is typed", async () => {
  const { io, log, left } = fakeIO([...toReview, say("haan"), ...login, say("done")]);
  await start(io).report(null);
  assert.equal(left.length, 0);
  assert.equal(log.saved.length, 1);
  const saved = log.saved[0];
  assert.equal(saved.issue_type, "pothole");
  assert.equal(saved.city, "Pune");
  assert.equal(saved.place, "MG Road");
  assert.equal(saved.landmark, "Sharma store ke paas");
  assert.equal(saved.duration, "do din se");
  assert.equal(saved.danger, false);
  assert.match(saved.problem, /bada gaddha/, "first words are kept");
  assert.ok(![...log.prompts, ...log.said].some((line) => line.includes("9876543210")), "phone is never spoken");
  assert.equal(log.cleared, 1);
});

test("missing fields are asked; 'nahi pata' is accepted once", async () => {
  const { io, log } = fakeIO([
    say("garbage"), say("yes"), say("it smells very bad"),
    say("Indore"), say("Station Road"), say("I don't know"), say("don't know"),
    say("no"), say("yes"), ...login, say("done"),
  ]);
  await start(io).report(null);
  assert.equal(log.saved[0].landmark, null);
  assert.equal(log.saved[0].duration, null);
  assert.equal(log.saved[0].city, "Indore");
});

test("'sahi nahi hai' and silence never save", async () => {
  const { io, log } = fakeIO([
    ...toReview,
    say("sahi nahi hai"), say("band karo"), say("haan"),
  ]);
  await start(io).report(null);
  assert.equal(log.saved.length, 0);

  const quiet = fakeIO([...toReview, { type: "silence" }, { type: "silence" }, { type: "silence" }, tap("yes"), ...login, say("done")]);
  quiet.io.save = async () => { assert.equal(quiet.log.paused.length, 1, "stopped after three silences before any yes"); return { ok: true, number: "RC-0000-0001" }; };
  await start(quiet.io).report(null);
});

test("correcting the type at review asks the danger question again, with the new warning", async () => {
  const { io, log } = fakeIO([
    ...toReview,
    say("type badlo"), say("kachra"), say("haan"), say("haan"),
    say("landmark badlo"), say("City Mall ke paas"),
    say("haan"), ...login, say("done"),
  ]);
  await start(io).report(null);
  assert.equal(log.saved[0].issue_type, "garbage");
  assert.equal(log.saved[0].danger, true);
  assert.equal(log.saved[0].landmark, "City Mall ke paas");
  assert.ok(log.prompts.some((p) => p.includes("केमिकल कचरे")), "garbage warning spoken");
});

test("two failed type matches choose Other; several matches show the grid", async () => {
  const { io, log } = fakeIO([
    say("something weird happening"), say("blah"), say("blah"), say("yes"),
    say("in Pune on FC Road near the park since 2 days"), say("no"), say("yes"), ...login, say("done"),
  ]);
  await start(io).report(null);
  assert.equal(log.saved[0].issue_type, "other");

  const several = fakeIO([say("garbage and a pothole"), tap("garbage"), say("cancel"), say("yes")]);
  await start(several.io, "en").report(null);
  assert.equal(several.log.saved.length, 0);
});

test("back returns to the earlier question; a saved draft can be restored", async () => {
  const { io, log } = fakeIO([
    say("pothole"), say("yes"), { type: "back" }, say("garbage"), say("yes"),
    say("in Pune on FC Road near the park since 2 days"),
    () => { throw new Error("refresh"); },
  ]);
  await assert.rejects(start(io).report(null), /refresh/);
  assert.equal(log.draft.issue_type, "garbage");
  const resumed = fakeIO([say("yes"), say("no"), say("yes"), ...login, say("done")]);
  await start(resumed.io).report(log.draft);
  assert.equal(resumed.log.saved[0].place, "FC Road");
  assert.ok(!JSON.stringify(log.draft).includes("1234"));
});

test("a failed save keeps the draft; the daily limit saves nothing", async () => {
  const failing = fakeIO([...toReview, say("haan"), ...login, say("nahi")], { save: async () => { throw new Error("down"); } });
  await start(failing.io).report(null);
  assert.equal(failing.log.cleared, 0);
  assert.ok(failing.log.draft);

  const limited = fakeIO([...toReview, say("haan"), ...login], { save: async () => ({ ok: false, reason: "limit" }) });
  await start(limited.io).report(null);
  assert.ok(limited.log.said.some((s) => s.includes("5")));
});

test("WhatsApp changes status only when it opens; copying never does", async () => {
  const { io, log } = fakeIO([...toReview, say("haan"), ...login, say("copy karo"), say("whatsapp pe bhejo"), say("done")]);
  await start(io).report(null);
  assert.deepEqual(log.status, ["opened"]);

  const blocked = fakeIO([...toReview, say("haan"), ...login, say("whatsapp pe bhejo"), say("done")], { openWhatsApp: () => false });
  await start(blocked.io).report(null);
  assert.deepEqual(blocked.log.status, []);
});

test("if extraction cannot be reached, built-in rules are used and the draft continues", async () => {
  const { io, log } = fakeIO([...toReview, say("haan"), ...login, say("done")], { extract: async () => { throw new Error("offline"); } });
  await start(io).report(null);
  assert.equal(log.saved[0].extraction_mode, "rules-fallback");
  assert.equal(log.saved[0].city, "Pune");
});

test("signed-out lookup does not speak a place; 'sent' needs a clear yes", async () => {
  const found = { issue_type: "pothole", status: "Prepared, not sent", date: "28 Nov 2026" };
  const out = fakeIO([say("char aath do ek teen nau shunya saat")], { lookup: async (n) => (n === "RC-4821-3907" ? found : null) });
  await start(out.io, "en").status();
  assert.equal(out.log.said.length, 1);
  assert.match(out.log.said[0], /Pothole.*Prepared, not sent/);

  const complaint = { complaint_number: "RC-4821-3907", issue_type: "pothole", status: "Opened in WhatsApp on 28 Nov 2026", place: "MG Road", city: "Pune" };
  const no = fakeIO([say("no")], { me: async () => ({}), list: async () => [structuredClone(complaint)] });
  await start(no.io, "en").status();
  assert.deepEqual(no.log.status, []);
  const yes = fakeIO([say("yes")], { me: async () => ({}), list: async () => [structuredClone(complaint)] });
  await start(yes.io, "en").status();
  assert.deepEqual(yes.log.status, ["sent"]);
});

test("delete happens only after a clear yes", async () => {
  let removed = 0;
  const overrides = { me: async () => ({}), remove: async () => { removed += 1; } };
  await start(fakeIO([say("nahi")], overrides).io).remove();
  assert.equal(removed, 0);
  await start(fakeIO([say("haan")], overrides).io).remove();
  assert.equal(removed, 1);
});

test("cancelling the restore question keeps the draft", async () => {
  const { io, log } = fakeIO([say("cancel")]);
  await start(io).report({ version: 2, issue_type: "pothole", language: "en" });
  assert.equal(log.cleared, 0);
});

test("English is the default and asks no language question", async () => {
  const { io, log } = fakeIO([say("cancel"), say("yes")]);
  await createSession(io).report(null);
  assert.match(log.prompts[0], /What is the problem\?$/);
  assert.doesNotMatch(log.prompts.join(" "), /[\u0900-\u097F]/, "no Hindi text in English mode");
});

test("the language can be switched on screen or by voice, and is saved with the complaint", async () => {
  const changes = [];
  const { io, log } = fakeIO(
    [say("hindi"), { type: "switch", lang: "en" }, say("हिंदी"), ...toReview, say("haan"), ...login, say("done")],
    { onLanguage: (code) => changes.push(code) },
  );
  await createSession(io).report(null);
  assert.deepEqual(changes, ["hi", "en", "hi"]);
  assert.match(log.prompts[1], /क्या समस्या है/);
  assert.match(log.prompts[2], /What is the problem/);
  assert.equal(log.saved[0].language, "hi");
});

test("the letter uses one language and keeps the user's words", () => {
  const draft = { language: "en", issue_type: "pothole", city: "Pune", place: "MG Road", danger: false, problem: "bada gaddha" };
  assert.doesNotMatch(buildLetter(draft, "RC-1111-2222"), /[\u0900-\u097F]/);
  const hindi = buildLetter({ ...draft, language: "hi" }, "RC-1111-2222");
  assert.doesNotMatch(hindi, /Road problem|City|Please/);
  assert.match(hindi, /bada gaddha/);
});
