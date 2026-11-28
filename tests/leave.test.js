// status() says whether Home was tapped, so the app does not then open the complaints list.
import test from "node:test";
import assert from "node:assert/strict";
import { createSession } from "../lib/flow.js";

const io = (said) => ({
  me: async () => ({}),
  list: async () => [{ complaint_number: "RC-4821-3907", issue_type: "pothole", place: "MG Road", city: "Pune", status: "Prepared, not sent" }],
  say: async () => said,
});

test("tapping Home during a status check is reported", async () => {
  assert.equal(await createSession(io({ type: "home" }), "en").status(), false);
});

test("a status check heard to the end is reported", async () => {
  assert.equal(await createSession(io(undefined), "en").status(), true);
});
