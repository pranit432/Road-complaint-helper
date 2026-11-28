// The complaint letter is a fixed template in the chosen language. The user's own words are never translated.
// It never includes the user's phone number.

import { getIssue } from "./issues.js";
import { LABELS, yesNoText } from "./strings.js";

const TEXT = {
  en: { title: "Road problem complaint", ref: "Ref", date: "Date", ask: "Please look into this problem." },
  hi: { title: "सड़क की समस्या की शिकायत", ref: "शिकायत संख्या", date: "तारीख", ask: "कृपया इस समस्या को ठीक करें।" },
};

export function buildLetter(complaint, number, date = new Date()) {
  const lang = complaint.language === "hi" ? "hi" : "en";
  const text = TEXT[lang];
  const rows = [
    ["issue_type", getIssue(complaint.issue_type).name[lang]],
    ["city", complaint.city],
    ["place", complaint.place],
    ["landmark", complaint.landmark],
    ["duration", complaint.duration],
    ["danger", yesNoText(complaint.danger, lang)],
    ["location_url", complaint.location_url],
    ["problem", complaint.problem],
  ];
  const day = date.toLocaleDateString(`${lang}-IN`, { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  return [
    text.title,
    `${text.ref}: ${number}`,
    `${text.date}: ${day}`,
    "",
    ...rows.filter(([, value]) => value).map(([field, value]) => `${LABELS[field][lang]}: ${value}`),
    "",
    text.ask,
  ].join("\n");
}
