// Guards for the phrase fixes: the new matches must not swallow their opposites.
import test from "node:test";
import assert from "node:assert/strict";
import { parseHomeIntent, parseKeep } from "../lib/parse.js";

test("extra 'no' is ignored only before a clear 'nothing'", () => {
  for (const text of ["no no, nothing no change", "no no change", "nahi nahi kuch nahi badalna", "नो नो नथिंग नो चेंज", "koi change nahi hai"]) {
    assert.equal(parseKeep(text), true, text);
  }
  for (const text of ["nahi sahi", "nahi sahi hai", "no not ok", "no change the city", "no no change it", "sahi nahi", "नहीं सही", "change karna hai"]) {
    assert.equal(parseKeep(text), false, text);
  }
});

test("'my complaint' checks status, but filing still starts a report", () => {
  for (const text of ["meri complaint", "meri shikayat dikhao", "my complaints", "मेरी शिकायत"]) {
    assert.equal(parseHomeIntent(text), "status", text);
  }
  for (const text of ["meri complaint darj karo", "meri shikayat likhni hai", "file my complaint", "complaint karni hai", "मेरी शिकायत दर्ज करो"]) {
    assert.equal(parseHomeIntent(text), "report", text);
  }
  assert.equal(parseHomeIntent("meri complaint delete karo"), "delete");
});
