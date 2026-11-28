// Home on the "Check my complaint" screens goes straight back, without asking to cancel anything.
import test from "node:test";
import assert from "node:assert/strict";
import { createSession } from "../lib/flow.js";
import { t } from "../lib/strings.js";

const home = { type: "home" };
const complaint = (status) => ({ complaint_number: "RC-4821-3907", issue_type: "pothole", place: "MG Road", city: "Pune", status });

function fakeIO({ signedIn = true, status = "Prepared, not sent", turns = [], onSay = () => undefined } = {}) {
  const log = { turns: [], said: [], status: [] };
  const io = {
    turn: async (prompt, options) => {
      log.turns.push({ prompt, options });
      if (!turns.length) throw new Error(`Script ran out at: ${prompt}`);
      return turns.shift();
    },
    pause: async () => home,
    say: async (text, lang, options) => {
      log.said.push({ text, options });
      return options.canLeave ? onSay(text) : undefined; // Home exists only where allowed.
    },
    me: async () => (signedIn ? {} : null),
    list: async () => [complaint(status)],
    setStatus: async (number, action) => { log.status.push(action); return { status: "x" }; },
  };
  return { io, log };
}

test("the status result allows Home, and tapping it says nothing more", async () => {
  const { io, log } = fakeIO({ onSay: () => home });
  await createSession(io, "en").status();
  assert.equal(log.said.length, 1);
  assert.equal(log.said[0].options.canLeave, true);
  assert.equal(log.turns.length, 0);
});

test("Home at 'did you send it?' leaves instead of counting as no", async () => {
  const { io, log } = fakeIO({ status: "Opened in WhatsApp, please confirm", turns: [home] });
  await createSession(io, "en").status();
  assert.equal(log.turns[0].options.canLeave, true);
  assert.deepEqual(log.status, []);
  assert.equal(log.said.length, 0);
});

test("signed out: Home at the number question does not ask to cancel a complaint", async () => {
  const { io, log } = fakeIO({ signedIn: false, turns: [home] });
  await createSession(io, "en").status();
  assert.equal(log.turns.length, 1);
  assert.equal(log.said.length, 0);
});

test("Home also leaves from signing in during a status check", async () => {
  const { io, log } = fakeIO({ signedIn: false, turns: [{ type: "choice", value: "__signin" }, home] });
  await createSession(io, "en").status();
  assert.equal(log.turns.length, 2);
  assert.ok(!log.turns.some((turn) => turn.prompt === t("confirmCancel", "en")));
});

test("after a status check, other tasks keep the confirmation", async () => {
  const { io, log } = fakeIO({ onSay: () => home, turns: [{ type: "choice", value: "no" }] });
  const session = createSession(io, "en");
  await session.status();
  await session.remove();
  assert.equal(log.turns[0].options.canLeave, false);
});
