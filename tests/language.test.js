import test from "node:test";
import assert from "node:assert/strict";
import * as p from "../lib/parse.js";
import { ISSUES, dangerWarning, matchIssues } from "../lib/issues.js";
import { extractLocal } from "../lib/extract-local.js";

test("yes and no, with negatives first", () => {
  for (const yes of ["haan", "हाँ", "हां जी", "yes", "sahi hai", "theek hai", "bilkul"]) assert.equal(p.parseYesNo(yes), true, yes);
  for (const no of ["sahi nahi hai", "nahi", "नहीं", "no", "not correct", "galat", "ठीक नहीं"]) assert.equal(p.parseYesNo(no), false, no);
  for (const unclear of ["", "shayad", "haveli", "yesterday", "ok so the road near my house is very bad"]) {
    assert.equal(p.parseYesNo(unclear), null, unclear);
  }
});

test("commands count only as the whole answer", () => {
  assert.equal(p.parseCommand("band karo"), "cancel");
  assert.equal(p.parseCommand("रुको"), "cancel");
  assert.equal(p.parseCommand("dobara"), "repeat");
  assert.equal(p.parseCommand("light band karo"), null);
  assert.equal(p.parseCommand("gaadi ruko nahi paati"), null);
});

test("home intents and language switch", () => {
  assert.equal(p.parseHomeIntent("complaint karni hai"), "report");
  assert.equal(p.parseHomeIntent("meri complaint"), "status");
  assert.equal(p.parseHomeIntent("meri complaint delete karo"), "delete");
  assert.equal(p.parseLanguageSwitch("हिंदी"), "hi");
  assert.equal(p.parseLanguageSwitch("switch to english"), "en");
  assert.equal(p.parseLanguageSwitch("english medium school ke paas"), null);
});

test("spoken phone numbers and complaint numbers, digit by digit", () => {
  assert.equal(p.parsePhone("nine eight seven six five four three two one zero"), "9876543210");
  assert.equal(p.parsePhone("नौ आठ सात छह पांच चार तीन दो एक शून्य"), "9876543210");
  assert.equal(p.parsePhone("+91 98765 43210"), "9876543210");
  assert.equal(p.parsePhone("९८७६५४३२१०"), "9876543210");
  assert.equal(p.parsePhone("double nine eight seven six five four three two one"), "9987654321");
  assert.equal(p.parsePhone("12345"), null);
  assert.equal(p.parseComplaintNumber("char aath do ek teen nau zero saat"), "RC-4821-3907");
  assert.equal(p.parseComplaintNumber("RC 4821 3907"), "RC-4821-3907");
});

test("field names for corrections", () => {
  assert.equal(p.parseFieldName("jagah badlo"), "place");
  assert.equal(p.parseFieldName("change landmark"), "landmark");
  assert.equal(p.parseFieldName("type badlo"), "issue_type");
  assert.ok(p.wantsChange("बदलो"));
});

test("issue matching prefers longer phrases", () => {
  assert.deepEqual(matchIssues("traffic light kharab hai"), ["signal"]);
  assert.deepEqual(matchIssues("लाल बत्ती खराब है"), ["signal"]);
  assert.deepEqual(matchIssues("street light band hai"), ["streetlight"]);
  assert.deepEqual(matchIssues("drain cover toota hai"), ["manhole"]);
  assert.deepEqual(matchIssues("paani bhara hua hai"), ["waterlogging"]);
  assert.deepEqual(matchIssues("सड़क पर गड्ढा है"), ["pothole"]);
  assert.deepEqual(matchIssues("kachra aur gaddha"), ["pothole", "garbage"]);
  assert.deepEqual(matchIssues("pedestrian problem"), []);
});

test("every issue has a warning in both languages ending with the emergency line", () => {
  for (const issue of ISSUES) {
    assert.ok(issue.warning.en && issue.warning.hi, issue.key);
    assert.match(dangerWarning(issue.key, "en"), /local authority now\.$/);
    assert.match(dangerWarning(issue.key, "hi"), /संपर्क करें।$/);
    assert.deepEqual(matchIssues(issue.name.en).includes(issue.key), true, issue.name.en);
  }
});

// [sentence, expected fields]. Fields not listed must be null.
const SENTENCES = [
  ["Sharma store ke paas gaddha hai", { landmark: "Sharma store ke paas" }],
  ["do din se light band hai", { duration: "do din se" }],
  ["Pune mein MG Road par kachra hai", { city: "Pune", place: "MG Road" }],
  ["Shiv Mandir wali gali mein ek hafte se paani bhara hai", { place: "Shiv Mandir wali gali", duration: "ek hafte se" }],
  ["शिव मंदिर के पास तीन दिन से कचरा है", { landmark: "शिव मंदिर के पास", duration: "तीन दिन से" }],
  ["दिल्ली में गांधी नगर में सड़क टूटी है", { city: "दिल्ली", place: "गांधी नगर" }],
  ["kal se naali band hai", { duration: "kal se" }],
  ["कल से बत्ती बंद है", { duration: "कल से" }],
  ["parso se pipe leak hai", { duration: "parso se" }],
  ["There is a pothole near City Hospital", { landmark: "near City Hospital" }],
  ["garbage opposite the bus stand since 4 days", { landmark: "opposite the bus stand", duration: "since 4 days" }],
  ["water has been logged for a week", { duration: "for a week" }],
  ["Streetlight broken in Sector 15 Noida", { place: "Sector 15", city: "Noida" }],
  ["Jaipur ke Malviya Nagar mein 2 mahine se gaddha hai", { city: "Jaipur", place: "Malviya Nagar", duration: "2 mahine se" }],
  ["sadak tooti hai", {}],
  ["road pe gaddha hai", {}],
  ["light kharab hai bahut dikkat hai", {}],
  ["Hanuman mandir ke saamne tree gir gaya", { landmark: "Hanuman mandir ke saamne" }],
  ["school ke peeche kachra pada hai", { landmark: "school ke peeche" }],
  ["गांधी चौक पर सिग्नल खराब है", { place: "गांधी चौक" }],
  ["gaddha gir gaya", {}],
  ["Delhi Road par gaddha hai", { place: "Delhi Road" }],
  ["since 3 weeks behind the petrol pump", { duration: "since 3 weeks", landmark: "behind the petrol pump" }],
  ["बहुत दिन से पानी बह रहा है", { duration: "बहुत दिन से" }],
];

for (const [sentence, expected] of SENTENCES) {
  test(`rules extract: ${sentence}`, () => {
    const result = extractLocal(sentence);
    assert.equal(result.problem, sentence);
    for (const field of ["city", "place", "landmark", "duration"]) assert.equal(result[field], expected[field] ?? null, field);
  });
}
