// The interface is single-language: every line has en and hi, English has no Devanagari,
// and Hindi is Devanagari except for a few allowed Latin pieces.

import test from "node:test";
import assert from "node:assert/strict";
import * as strings from "../lib/strings.js";
import { ISSUES, dangerWarning } from "../lib/issues.js";

const DEVANAGARI = /[ऀ-ॿ]/;
const LATIN = /[A-Za-z]/;

// Every exported group of { en, hi } lines. The complaint letter is bilingual on purpose and lives elsewhere.
const entries = [];
for (const [group, value] of Object.entries(strings)) {
  if (typeof value !== "object" || value === null) continue;
  for (const [key, line] of Object.entries(value)) entries.push([`${group}.${key}`, line]);
}

// Placeholders like {number}, WhatsApp, complaint numbers (RC-4821-3907) and digits may stay in Latin letters.
const withoutAllowed = (text) => text.replace(/\{\w+\}/g, "").replace(/WhatsApp/g, "").replace(/\bRC-\d+-\d+\b/g, "");

const lines = [
  ...entries,
  ...ISSUES.flatMap((i) => [[`issue.${i.key}.name`, i.name], [`issue.${i.key}.warning`, i.warning]]),
  ...ISSUES.map((i) => [`dangerWarning.${i.key}`, { en: dangerWarning(i.key, "en"), hi: dangerWarning(i.key, "hi") }]),
];

test("there are strings to check", () => assert.ok(lines.length > 100));

test("every string has an en and a hi value", () => {
  for (const [name, line] of lines) {
    assert.equal(typeof line?.en, "string", `${name} is missing en`);
    assert.equal(typeof line?.hi, "string", `${name} is missing hi`);
    assert.ok(line.en.trim() && line.hi.trim(), `${name} is empty`);
  }
});

test("English strings contain no Devanagari", () => {
  for (const [name, line] of lines) assert.ok(!DEVANAGARI.test(line.en), `${name}.en has Devanagari: ${line.en}`);
});

test("Hindi strings contain no Latin letters except placeholders, WhatsApp and complaint numbers", () => {
  for (const [name, line] of lines) {
    // The spoken sample for the English voice is not shown text, but strings.sample.hi is Hindi like the rest.
    assert.ok(!LATIN.test(withoutAllowed(line.hi)), `${name}.hi has Latin letters: ${line.hi}`);
  }
});

test("the My complaints strings exist in both languages", () => {
  const keys = ["check", "latestTitle", "seeAll", "noComplaintsYet", "loadFailed", "loading", "details"];
  for (const key of keys) {
    assert.ok(strings.PAGE[key]?.en?.trim(), `PAGE.${key}.en is missing`);
    assert.ok(strings.PAGE[key]?.hi?.trim(), `PAGE.${key}.hi is missing`);
  }
  assert.equal(strings.PAGE.check.en, "My complaints");
  assert.equal(strings.PAGE.check.hi, "मेरी शिकायतें");
});
