// Turns recognised speech (or typed text) into answers.
// Word lists cover English, Roman Hindi and Devanagari.

export function normalize(text) {
  return String(text ?? "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/['’]/g, "")
    // Chandrabindu and anusvara are used interchangeably in recognised text.
    .replace(/ँ/g, "ं")
    .replace(/[^\p{L}\p{M}\p{N}+]+/gu, " ")
    .trim();
}

// Whole word / whole phrase match, never a substring of a word.
export function hasPhrase(text, phrase) {
  return ` ${normalize(text)} `.includes(` ${normalize(phrase)} `);
}

export const hasAny = (text, phrases) => phrases.some((p) => hasPhrase(text, p));
const isExactly = (text, phrases) => phrases.some((p) => normalize(text) === normalize(p));

const NO = [
  "no", "nope", "not", "dont", "wrong", "incorrect", "nahi", "nahin", "nahee", "nhi", "na",
  "galat", "mat", "नहीं", "नही", "ना", "गलत", "मत", "नो",
];
const YES = [
  "yes", "yeah", "yep", "correct", "right", "ok", "okay", "sure", "haan", "han", "haa", "ha",
  "ji", "sahi", "theek", "thik", "bilkul", "हां", "जी", "सही", "ठीक", "बिल्कुल", "यस",
];

// true, false or null (unclear). Negatives win, and long sentences are never a yes.
export function parseYesNo(text) {
  const words = normalize(text);
  if (!words) return null;
  if (hasAny(words, NO)) return false;
  if (words.split(" ").length <= 5 && hasAny(words, YES)) return true;
  return null;
}

const BARE_NO = new Set(["no", "nope", "nahi", "na", "नहीं", "ना", "नो"]);
const SPELLINGS = new Map([["nhi", "nahi"], ["nahin", "nahi"], ["nahee", "nahi"], ["kuchh", "kuch"], ["नही", "नहीं"]]);
const NOTHING = [
  "nothing", "no change", "no changes", "dont change", "do not change", "no need",
  "kuch nahi", "kuch bhi nahi", "koi change nahi", "koi badlav nahi", "change nahi",
  "nahi badalna", "badalna nahi", "mat badlo",
  "कुछ नहीं", "कुछ भी नहीं", "कोई बदलाव नहीं", "चेंज नहीं", "नहीं बदलना", "बदलना नहीं", "मत बदलो",
  "नथिंग", "नो चेंज",
];
const ALL_FINE = [
  "all good", "its fine", "thats fine", "keep it", "save", "sab sahi", "sab theek", "sab thik",
  "सब सही", "सब ठीक", "सेव",
];

// "Nothing needs changing". Naming a field always means a change is wanted.
// A plain "no" counts only when `bareNo` is set, i.e. after "What should I change?".
export function parseKeep(text, { bareNo = true } = {}) {
  const words = normalize(text).split(" ").map((w) => SPELLINGS.get(w) ?? w).join(" ");
  if (!words || parseFieldName(words)) return false;
  if (words.split(" ").every((w) => BARE_NO.has(w))) return bareNo;
  if (hasAny(words, NOTHING)) return true;
  // "Not all good" and "sab sahi nahi" are complaints, not approval.
  return hasAny(words, ALL_FINE) && !hasAny(words, NO);
}

const REPEAT = ["repeat", "dobara", "दोबारा", "phir se", "फिर से", "repeat please", "dobara boliye"];
const CANCEL = ["cancel", "band karo", "बंद करो", "ruko", "रुको", "cancel karo", "कैंसल"];

// A command only counts when it is the whole answer, so "light band karo" is not a cancel.
export function parseCommand(text) {
  if (isExactly(text, REPEAT)) return "repeat";
  if (isExactly(text, CANCEL)) return "cancel";
  return null;
}

export function parseHomeIntent(text) {
  if (hasAny(text, ["delete", "mita do", "mitao", "hatao", "हटाओ", "हटा दो", "मिटा दो", "डिलीट"])) return "delete";
  if (hasAny(text, ["status", "meri complaint", "meri shikayat", "check", "स्टेटस", "मेरी शिकायत", "मेरी कंप्लेंट", "चेक"])) return "status";
  if (hasAny(text, ["complaint", "shikayat", "report", "problem", "शिकायत", "कंप्लेंट", "रिपोर्ट", "समस्या"])) return "report";
  return null;
}

const SWITCH = {
  hi: ["hindi", "in hindi", "switch to hindi", "hindi mein", "hindi me", "हिंदी", "हिन्दी", "हिंदी में"],
  en: ["english", "in english", "switch to english", "english mein", "english me", "इंग्लिश", "अंग्रेजी", "अंग्रेज़ी", "इंग्लिश में"],
};

// Switches the app's language. Like other commands, it must be the whole answer.
export function parseLanguageSwitch(text) {
  return Object.keys(SWITCH).find((lang) => isExactly(text, SWITCH[lang])) ?? null;
}

export function isDontKnow(text) {
  return hasAny(text, [
    "nahi pata", "pata nahi", "nahin pata", "pata nahin", "maloom nahi", "dont know", "do not know",
    "not sure", "no idea", "skip", "नहीं पता", "पता नहीं", "मालूम नहीं", "छोड़ दो",
  ]) || isExactly(text, ["no", "nahi", "नहीं"]);
}

const DIGIT_WORDS = {
  0: ["zero", "shunya", "sifar", "jiro", "शून्य", "ज़ीरो", "जीरो"],
  1: ["one", "ek", "एक", "वन"],
  2: ["two", "do", "दो", "टू"],
  3: ["three", "teen", "तीन", "थ्री"],
  4: ["four", "char", "chaar", "चार", "फोर"],
  5: ["five", "paanch", "panch", "पांच", "पाँच", "फाइव"],
  6: ["six", "chhe", "che", "chah", "cheh", "छह", "छः", "छे", "सिक्स"],
  7: ["seven", "saat", "sat", "सात", "सेवन"],
  8: ["eight", "aath", "आठ", "एट"],
  9: ["nine", "nau", "नौ", "नाइन"],
};
const WORD_TO_DIGIT = new Map(
  Object.entries(DIGIT_WORDS).flatMap(([digit, words]) => words.map((w) => [normalize(w), digit])),
);
const REPEATERS = new Map([["double", 2], ["डबल", 2], ["triple", 3], ["ट्रिपल", 3]]);

// "nine eight double seven" -> "9877". Other words are ignored.
export function parseDigits(text) {
  const ascii = String(text ?? "").replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
  let out = "";
  let times = 1;
  for (const token of normalize(ascii).split(" ")) {
    if (REPEATERS.has(token)) {
      times = REPEATERS.get(token);
      continue;
    }
    const digits = /^\+?\d+$/.test(token) ? token.replace("+", "") : WORD_TO_DIGIT.get(token);
    if (digits === undefined) continue;
    out += digits[0].repeat(times) + digits.slice(1);
    times = 1;
  }
  return out;
}

// A 10-digit Indian mobile number, with an optional 91 prefix.
export function parsePhone(text) {
  let digits = parseDigits(text);
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

export function parseComplaintNumber(text) {
  const digits = parseDigits(text);
  return digits.length === 8 ? `RC-${digits.slice(0, 4)}-${digits.slice(4)}` : null;
}

const FIELD_WORDS = {
  issue_type: ["type", "issue", "prakar", "kism", "टाइप", "प्रकार"],
  landmark: ["landmark", "nishani", "लैंडमार्क", "निशानी"],
  city: ["city", "area", "shehar", "shahar", "sheher", "शहर", "सिटी", "एरिया"],
  place: ["place", "location", "address", "jagah", "pata", "gali", "जगह", "पता", "गली"],
  duration: ["duration", "time", "samay", "kab se", "din", "समय", "कब से"],
  problem: ["problem", "description", "details", "samasya", "vivaran", "समस्या", "विवरण"],
  danger: ["danger", "khatra", "खतरा"],
};

export function parseFieldName(text) {
  for (const [field, words] of Object.entries(FIELD_WORDS)) {
    if (hasAny(text, words)) return field;
  }
  return null;
}

export const wantsChange = (text) =>
  hasAny(text, ["change", "badlo", "badalna", "badal do", "edit", "बदलो", "बदलें", "बदलना", "चेंज"]);

export const wantsWhatsApp = (text) => hasAny(text, ["whatsapp", "व्हाट्सएप", "व्हाट्सऐप", "वॉट्सऐप", "bhejo", "भेजो", "send"]);
export const wantsCopy = (text) => hasAny(text, ["copy", "कॉपी", "portal", "पोर्टल"]);
export const wantsDone = (text) => hasAny(text, ["done", "home", "finish", "bas", "ho gaya", "बस", "हो गया", "होम"]);
