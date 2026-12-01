// lib/parse.js — Road Complaint Helper answer parsing.
//
// Turns raw Chrome Web Speech output (hi-IN / en-IN) or typed text in Hindi,
// English or Hinglish into structured answers.
//
// Ground rules (apply everywhere):
//   * Pure, synchronous, no I/O, no logging, never throws, always returns the
//     documented type. Phone numbers are never stored or logged.
//   * Matching is on whole tokens / whole token sequences only — never substrings.
//   * When unsure, return null / false and let the app ask again. Silence is never "yes".
//   * No regex is applied to whole inputs except trivial single-char class tests,
//     so there is nothing that can backtrack; everything is linear in input length.
//
// Layout: 1. normalisation  2. word lists (data)  3. matching helpers  4. parsers.

/* ========================================================================== */
/* 1. NORMALISATION                                                           */
/* ========================================================================== */

const RE_LETTER = /\p{L}/u;
const RE_MARK = /\p{M}/u;
const RE_ENCLOSING_MARK = /\p{Me}/u;
const RE_FORMAT = /\p{Cf}/u; // ZWJ, ZWNJ, ZWSP, BOM, soft hyphen, bidi marks …

// Code point of "0" for every digit system we fold to ASCII. Each block is 10 contiguous digits.
// Arabic-Indic, Extended Arabic-Indic, Devanagari, Bengali, Gurmukhi, Gujarati, Oriya,
// Tamil, Telugu, Kannada, Malayalam, fullwidth.
const DIGIT_ZEROS = [
  0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0xff10,
];

// Apostrophe-like characters are DELETED (not spaced) so "don't" -> "dont".
const APOSTROPHES = new Set([0x27, 0x60, 0xb4, 0x2b9, 0x2bb, 0x2bc, 0x2bd, 0x2018, 0x2019, 0x201b, 0x2032, 0xff07]);

const CHANDRABINDU = 0x0901;
const ANUSVARA = 'ं';
const NUKTA = '़';

/** Safe coercion: strings as-is, finite numbers/bigints stringified, everything else "". */
function toText(input) {
  if (typeof input === 'string') return input;
  if (typeof input === 'number') return Number.isFinite(input) ? String(input) : '';
  if (typeof input === 'bigint') return String(input);
  return ''; // objects/arrays/symbols/functions: never call user toString (could throw)
}

function asciiDigitFor(cp) {
  for (let i = 0; i < DIGIT_ZEROS.length; i++) {
    const z = DIGIT_ZEROS[i];
    if (cp >= z && cp <= z + 9) return String.fromCharCode(48 + cp - z);
  }
  return '';
}

/**
 * normalize(text) -> string
 * NFC, lowercase, apostrophes and invisible format chars removed, chandrabindu -> anusvara,
 * all digit systems -> ASCII, every other punctuation/symbol/space -> single space, trimmed.
 * Devanagari combining marks (matras, nukta, virama, visarga) stay attached to their letter.
 * "+" is dropped too: phone prefixes are recognised by digit count, so it adds nothing.
 */
export function normalize(text) {
  let s = toText(text);
  if (s.length === 0) return '';
  s = s.normalize('NFC').toLowerCase();

  let out = '';
  let atSpace = true; // true at start and right after an emitted space (prevents leading/double spaces)
  for (const ch of s) {
    const cp = ch.codePointAt(0);

    if (cp < 0x80) {
      if ((cp >= 0x61 && cp <= 0x7a) || (cp >= 0x30 && cp <= 0x39)) {
        out += ch;
        atSpace = false;
      } else if (cp === 0x27 || cp === 0x60) {
        // apostrophe / backtick: delete
      } else if (!atSpace) {
        out += ' ';
        atSpace = true;
      }
      continue;
    }

    const d = asciiDigitFor(cp);
    if (d) { out += d; atSpace = false; continue; }
    if (APOSTROPHES.has(cp)) continue;
    // Lone surrogates come through for..of as single units; they are not letters -> space below.
    if (cp >= 0xd800 && cp <= 0xdfff) { if (!atSpace) { out += ' '; atSpace = true; } continue; }
    if (RE_FORMAT.test(ch)) continue; // invisible: remove, so ZWJ/ZWNJ never split a word
    // Variation selectors and enclosing marks (emoji keycaps etc.) carry no text.
    if ((cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef) || RE_ENCLOSING_MARK.test(ch)) continue;
    if (cp === CHANDRABINDU) {
      if (!atSpace) out += ANUSVARA; // chandrabindu ≡ anusvara
      continue;
    }
    if (cp === 0x0964 || cp === 0x0965) { if (!atSpace) { out += ' '; atSpace = true; } continue; } // danda
    if (RE_MARK.test(ch)) {
      if (!atSpace) out += ch; // keep attached; drop orphan marks that would form junk tokens
      continue;
    }
    if (RE_LETTER.test(ch)) { out += ch; atSpace = false; continue; }
    if (!atSpace) { out += ' '; atSpace = true; }
  }
  return atSpace && out.length ? out.slice(0, -1) : out;
}

/** normalize + remove nukta, so ज़ीरो ≡ जीरो and फ़ोर ≡ फोर for matching (precomposed forms are already decomposed by NFC). */
function foldRaw(text) {
  const n = normalize(text);
  return n.indexOf(NUKTA) === -1 ? n : n.split(NUKTA).join('');
}

/* ---- Spelling-variant canonicalisation (token level) ----------------------
 * Each key is the canonical form; values are recogniser / typing variants of a
 * single token. A canonical form may be two tokens ("haanji" -> "haan ji").
 * Applied identically to input and to every word list entry.               */
const CANON_SOURCE = {
  nahi: ['nahin', 'nahee', 'nhi', 'nai', 'nahii', 'nahiin', 'nhin', 'nahiii'],
  haan: ['han', 'haa', 'ha', 'haaan', 'hann', 'haanh'],
  'haan ji': ['haanji', 'hanji', 'haji'],
  theek: ['thik', 'theeek', 'thek', 'thiik', 'theekh', 'theak'],
  shikayat: ['shikayet', 'shikaayat', 'shikayaat', 'shikayatein', 'shikayaten', 'shikayate'],
  'kab se': ['kabse', 'kabsey'],
  'phir se': ['phirse', 'firse'],
  phir: ['fir', 'phhir'],
  dobara: ['dubara', 'dobaara', 'dubaara', 'dobra'],
  pata: ['pta'],
  maloom: ['malum', 'maalum', 'maaloom', 'maloum'],
  ok: ['okay', 'okey', 'okk', 'okkk', 'okie', 'oky'],
  achha: ['accha', 'acha', 'achcha', 'achchha', 'acchha'],
  sahi: ['sahee', 'sahii'],
  bilkul: ['bilkull', 'bilkool'],
  ji: ['jee', 'jii'],
  please: ['pls', 'plz', 'plis', 'plzz', 'pleas', 'pleez'],
  kripya: ['kripaya', 'kirpya', 'kripa'],
  whatsapp: ['watsapp', 'watsap', 'whatsap', 'whatapp', 'whatsaap', 'wattsapp', 'whtsapp', 'whatsup', 'watsup'],
  complaint: ['complaints', 'complain', 'complent', 'complant', 'compliant'],
  'ho gaya': ['hogaya', 'hogya'],
  gaya: ['gya', 'gayaa'],
  'kar do': ['kardo'],
  chhodo: ['chodo', 'chhoddo', 'chhodho'],
  chhod: ['chod'],
  galat: ['ghalat', 'glt', 'galt'],
  khatam: ['khatm', 'khtm', 'khatham', 'khattam'],
  english: ['inglish', 'engish', 'englis'],
  hindi: ['hindhi', 'hindee'],
  angrezi: ['angreji', 'angrezee', 'angreezi'],
  copy: ['coppy', 'kopi'],
  // Devanagari
  'नहीं': ['नही', 'नहि', 'नहिं', 'नइ'],
  'हां': ['हा'],
  'हां जी': ['हांजी'],
  'ठीक': ['ठिक'],
  'बिल्कुल': ['बिलकुल'],
  'शिकायत': ['शिकायतें', 'शिकायते'],
  'कब से': ['कबसे'],
  'फिर से': ['फिरसे'],
  'दोबारा': ['दुबारा'],
  'व्हाट्सएप': ['व्हाट्सऐप', 'वॉट्सऐप', 'व्हाट्सअप', 'वाट्सएप', 'वॉट्सएप', 'व्हाट्सप', 'वाट्सऐप', 'वॉट्सअप'],
  'कंप्लेंट': ['कम्प्लेंट', 'कंप्लेन', 'कम्प्लेन', 'कंप्लेंट्स', 'कम्प्लेंट्स'],
  'हो गया': ['होगया'],
  'खत्म': ['खतम'],
  'हिंदी': ['हिन्दी'],
  'अंग्रेजी': ['अंग्रेजि'],
};

const CANON = new Map();
for (const [canon, variants] of Object.entries(CANON_SOURCE)) {
  const target = foldRaw(canon).split(' ');
  for (const v of variants) {
    const key = foldRaw(v);
    if (key && key.indexOf(' ') === -1 && key !== target.join(' ')) CANON.set(key, target);
  }
}

/** Tokens used for all matching: normalised, nukta-folded, spelling variants canonicalised. */
function tokensOf(text) {
  const n = foldRaw(text);
  if (!n) return [];
  const out = [];
  for (const t of n.split(' ')) {
    if (!t) continue;
    const c = CANON.get(t);
    if (c) for (const p of c) out.push(p);
    else out.push(t);
  }
  return out;
}

/* ========================================================================== */
/* 2. WORD LISTS (data only)                                                  */
/* ========================================================================== */

// Polite / hesitation filler: ignorable around a SHORT answer. Never makes a long sentence short.
const FILLER_WORDS = [
  'please', 'kripya', 'ji', 'sir', 'madam', 'maam', 'mam', 'bhai', 'bhaiya', 'bhaiyya', 'didi', 'boss',
  'umm', 'um', 'uh', 'uhh', 'uhm', 'hmm', 'hm', 'hmmm', 'er', 'erm', 'ah', 'aah',
  'जी', 'कृपया', 'प्लीज', 'भाई', 'भैया', 'सर', 'मैडम', 'अं', 'उम', 'उम्म', 'हम्म', 'हम्मम',
];
// Verb endings that turn a word into a request ("cancel karo", "dobara boliye").
const VERB_FILLER = [
  'karo', 'karein', 'karen', 'kare', 'kariye', 'kijiye', 'kijie', 'kijiyega', 'karna', 'kar do', 'kar dijiye',
  'boliye', 'bolo', 'bolna', 'bol do', 'bol dijiye', 'batao', 'bataiye', 'bata do', 'sunao', 'sunaiye', 'suna do',
  'करो', 'करें', 'करिए', 'करिये', 'कीजिए', 'कीजिये', 'कर दो', 'कर दीजिए', 'बोलिए', 'बोलिये', 'बोलो', 'बताओ', 'बताइए',
  'बता दो', 'सुनाओ', 'सुनाइए',
];
const COPULA_WORDS = ['hai', 'h', 'hain', 'ho', 'है', 'हैं', 'हो'];

// --- yes / no -------------------------------------------------------------
// Explicit yes particles. Combined with any negative they make the answer MIXED (null).
const YES_PARTICLES = ['yes', 'yeah', 'yep', 'yup', 'haan', 'हां', 'यस', 'येस', 'yess'];
// Approval adjectives. Negated after them ("sahi nahi") -> false. Count only when the whole
// answer is approval vocabulary (so "ok book karo" is not yes).
const YES_ADJ = [
  'ok', 'theek', 'sahi', 'correct', 'right', 'fine', 'good', 'perfect', 'bilkul', 'sure', 'achha', 'chalega',
  'absolutely', 'definitely', 'exactly', 'badhiya', 'ekdam',
  'ओके', 'ठीक', 'सही', 'बिल्कुल', 'अच्छा', 'चलेगा', 'करेक्ट', 'राइट', 'बढ़िया', 'एकदम', 'श्योर',
];
// Words allowed next to an approval adjective without making it "a longer unrelated sentence".
const YES_VOCAB_EXTRA = [
  'hai', 'h', 'ho', 'hain', 'sab', 'ye', 'yeh', 'yah', 'wo', 'woh', 'it', 'is', 'its', 'thats', 'that', 'all',
  'everything', 'very', 'bahut', 'hi', 'toh', 'ji', 'na', 'great', 'totally', 'looks', 'sounds',
  'है', 'हैं', 'हो', 'सब', 'ये', 'यह', 'वो', 'बहुत', 'ही', 'तो', 'जी', 'ना',
];
// Multi-word affirmatives, including harmless negative-looking ones. Removed before the
// negative check and treated like an approval adjective.
const AFFIRM_PHRASES = [
  'no problem', 'no problems', 'no worries', 'no issue', 'no issues', 'not a problem', 'not bad', 'why not',
  'koi baat nahi', 'koi problem nahi', 'koi dikkat nahi', 'koi pareshani nahi', 'koi tension nahi',
  'of course', 'go ahead', 'sounds good', 'looks good', 'thats right', 'thats correct',
  'कोई बात नहीं', 'कोई दिक्कत नहीं', 'कोई प्रॉब्लम नहीं', 'कोई परेशानी नहीं',
];
// Positional Hindi-style negators: AFTER an approval word -> false ("sahi nahi");
// BEFORE one with nothing after -> null ("nahi, sahi hai" / "nahi nahi sab theek hai").
const NEG_HI = ['nahi', 'no', 'nope', 'nah', 'nako', 'नहीं', 'नो', 'नको', 'नॉट'];
// "na"/"ना" is a tag particle in "theek hai na", so it is a negative only as the WHOLE answer.
const NEG_SOLO = ['na', 'naa', 'ना'];
// English-style negators: with any approval word -> false ("not correct", "mat karo").
const NEG_EN = ['not', 'dont', 'isnt', 'doesnt', 'didnt', 'never', 'mat', 'मत', 'cannot', 'wont'];
// "It is wrong" words: alone -> false; combined with a negator ("galat nahi") -> null (double negative).
const WRONG_WORDS = ['galat', 'wrong', 'incorrect', 'false', 'गलत', 'रॉन्ग', 'इनकरेक्ट'];

// --- don't know -------------------------------------------------------------
const DONT_KNOW = [
  'nahi pata', 'pata nahi', 'maloom nahi', 'nahi maloom', 'yaad nahi', 'nahi yaad', 'no idea', 'not sure',
  'skip', 'dont know', 'do not know', 'idk', 'dunno', 'dont remember', 'cant say', 'cant remember', 'not known',
  'nothing', 'koi nahi', 'kuch nahi', 'none', 'chhodo', 'chhod do', 'chhodiye', 'chhod dijiye', 'pass',
  'पता नहीं', 'नहीं पता', 'मालूम नहीं', 'नहीं मालूम', 'याद नहीं', 'कुछ नहीं', 'कोई नहीं', 'छोड़ो', 'छोड़ दो',
  'छोड़िए', 'स्किप', 'नो आइडिया', 'नथिंग',
];
const BARE_NO = ['nahi', 'no', 'nope', 'nah', 'na', 'naa', 'nako', 'नहीं', 'नो', 'ना', 'नको'];

// --- keep (nothing to change) ----------------------------------------------
const KEEP_PHRASES = [
  'nothing', 'nothing to change', 'nothing else', 'no change', 'no changes', 'no change needed', 'no changes needed',
  'no need', 'kuch nahi', 'kuch bhi nahi', 'kuch nahi badalna', 'kuch nahi badlna', 'kuch bhi nahi badalna',
  'kuch nahi badalna hai', 'nahi badalna', 'mat badlo', 'badlo mat', 'dont change', 'do not change',
  'dont change anything', 'sab theek', 'sab sahi', 'sab ok', 'all good', 'all fine', 'all correct', 'all ok',
  'everything fine', 'everything is fine', 'everything ok', 'everything correct', 'everything is correct',
  'looks good', 'looks fine', 'its fine', 'it is fine', 'fine', 'ok', 'theek', 'sahi', 'correct', 'perfect',
  'bilkul sahi', 'bas yahi', 'bas', 'yahi', 'yahi theek', 'ye theek', 'yeh theek', 'ye sahi', 'yeh sahi',
  'keep', 'keep it', 'keep it as it is', 'as it is', 'same', 'jaisa hai waisa', 'jaisa hai vaisa', 'chalega',
  'rehne do', 'koi badlav nahi',
  'कुछ नहीं', 'कुछ भी नहीं', 'कुछ नहीं बदलना', 'नहीं बदलना', 'मत बदलो', 'सब ठीक', 'सब सही', 'ठीक', 'सही',
  'बस', 'यही', 'ये ठीक', 'यह ठीक', 'ये सही', 'ओके', 'रहने दो', 'चलेगा', 'नो चेंज', 'कोई बदलाव नहीं',
  'koi change nahi', 'change nahi', 'badalna nahi', 'नथिंग', 'कोई चेंज नहीं', 'चेंज नहीं', 'बदलना नहीं',
];
// Phrases that clearly say "nothing". Only before these may an extra "no no" be ignored.
const NOTHING_PHRASES = [
  'nothing', 'no change', 'no changes', 'kuch nahi', 'kuch bhi nahi', 'नथिंग', 'नो चेंज', 'कुछ नहीं', 'कुछ भी नहीं',
];
const KEEP_GLUE = [
  'hai', 'h', 'hain', 'ho', 'ji', 'sab', 'everything', 'is', 'it', 'its', 'all', 'ye', 'yeh', 'yah', 'aur', 'and',
  'bhi', 'toh', 'so', 'thanks', 'thank', 'you', 'dhanyavad', 'shukriya', 'ekdam', 'bilkul', 'ab', 'now', 'haan',
  'yes', 'already', 'needed',
  'है', 'हैं', 'जी', 'सब', 'ये', 'यह', 'और', 'भी', 'तो', 'धन्यवाद', 'शुक्रिया', 'एकदम', 'बिल्कुल', 'अब', 'हां',
];
const NO_THANKS = ['thanks', 'thank', 'you', 'dhanyavad', 'shukriya', 'धन्यवाद', 'शुक्रिया'];

// --- commands ---------------------------------------------------------------
// Checked after removing polite filler only (verb forms included explicitly).
const CANCEL_FULL = ['band karo', 'band kar do', 'band kijiye', 'band karein', 'बंद करो', 'बंद कर दो', 'बंद कीजिए'];
// Checked after removing polite filler AND verb endings. Bare "band" is NOT here: "band hai"
// usually describes a blocked road, not a cancel.
const REPEAT_CORE = [
  'repeat', 'repeat that', 'repeat it', 'again', 'say again', 'say that again', 'one more time', 'once more',
  'come again', 'pardon', 'what', 'dobara', 'phir se', 'ek baar aur', 'ek baar phir', 'phir se ek baar', 'kya',
  'kya kaha', 'kya bola', 'kya bole', 'samajh nahi aaya', 'sunai nahi diya', 'suna nahi',
  'रिपीट', 'दोबारा', 'फिर से', 'एक बार और', 'एक बार फिर', 'क्या', 'क्या कहा', 'क्या बोला', 'समझ नहीं आया',
  'सुनाई नहीं दिया',
];
const CANCEL_CORE = [
  'cancel', 'cancel it', 'stop', 'stop it', 'ruko', 'ruk jao', 'rukiye', 'ruk jaiye', 'radd', 'exit', 'quit', 'abort',
  'कैंसल', 'कैंसिल', 'रुको', 'रुक जाओ', 'रुकिए', 'रद्द', 'स्टॉप',
];

// --- home intents -----------------------------------------------------------
const DELETE_WORDS = [
  'delete', 'remove', 'erase', 'mitao', 'mita do', 'mitaiye', 'mita', 'mitana', 'hatao', 'hata do', 'hataiye',
  'hatana', 'clear',
  'डिलीट', 'मिटाओ', 'मिटा', 'मिटा दो', 'मिटाना', 'हटाओ', 'हटा दो', 'हटाना', 'रिमूव',
];
const STATUS_WORDS = [
  'status', 'check', 'track', 'tracking', 'progress', 'update', 'kya hua', 'kahan tak', 'kahaan tak', 'sthiti',
  'dekhna', 'dekhni', 'dekhni hai', 'where is my complaint',
  'स्टेटस', 'चेक', 'ट्रैक', 'क्या हुआ', 'कहां तक', 'स्थिति', 'देखना', 'देखनी', 'अपडेट',
];
const REPORT_WORDS = [
  'report', 'complaint', 'shikayat', 'darj', 'register', 'file', 'lodge', 'raise', 'new complaint',
  'कंप्लेंट', 'शिकायत', 'रिपोर्ट', 'दर्ज', 'रजिस्टर',
];
// "My complaint" means an existing one, unless the sentence also says to file it.
const MY_COMPLAINT_WORDS = [
  'meri complaint', 'meri shikayat', 'meri report', 'my complaint', 'my complaints',
  'मेरी शिकायत', 'मेरी कंप्लेंट', 'मेरी रिपोर्ट',
];
const FILING_WORDS = [
  'darj', 'register', 'file', 'lodge', 'raise', 'new', 'nayi', 'naya', 'karni', 'karna', 'karo', 'karen', 'karein',
  'likho', 'likhni', 'likhna', 'make',
  'दर्ज', 'रजिस्टर', 'नई', 'नयी', 'करनी', 'करना', 'करो', 'करें', 'लिखो', 'लिखनी',
];
const MAP_WORDS = ['map', 'naksha', 'नक्शा', 'मैप'];
const NEG_INTENT = [
  'mat', 'मत', 'dont', 'do not', 'never', 'not', 'nahi karna', 'nahi karni', 'nahi karo', 'nahi chahiye',
  'nahi chahta', 'nahi chahti', 'नहीं करना', 'नहीं करनी', 'नहीं करो', 'नहीं चाहिए',
];

// --- language switch ----------------------------------------------------------
const LANG_HI = ['hindi', 'हिंदी', 'hinglish', 'हिंग्लिश', 'mixed', 'mix', 'dono', 'both', 'दोनों', 'मिक्स'];
const LANG_EN = ['english', 'angrezi', 'अंग्रेजी', 'इंग्लिश', 'इंगलिश'];
const LANG_GLUE = [
  'in', 'mein', 'me', 'mai', 'mei', 'में', 'मे', 'switch', 'to', 'change', 'language', 'lang', 'bhasha', 'भाषा',
  'speak', 'talk', 'baat', 'karenge', 'chahiye', 'mujhe', 'मुझे', 'use', 'only', 'sirf', 'सिर्फ', 'aur', 'and',
  'और', 'chalo', 'let', 'us', 'lets', 'i', 'want', 'select', 'ki',
];

// --- fields -------------------------------------------------------------------
const FIELD_WORDS = {
  issue_type: [
    'issue type', 'issue', 'type', 'problem type', 'problem ka type', 'problem ki type', 'type badlo', 'kis type',
    'category', 'kind', 'prakar', 'samasya ka prakar',
    'टाइप', 'इशू', 'प्रकार', 'किस्म', 'समस्या का प्रकार', 'प्रॉब्लम का टाइप',
  ],
  landmark: ['landmark', 'land mark', 'nishani', 'pehchan', 'nearby', 'लैंडमार्क', 'निशानी', 'पहचान'],
  city: ['city', 'shehar', 'shahar', 'sheher', 'shahr', 'town', 'district', 'zila', 'शहर', 'सिटी', 'जिला'],
  place: [
    'place', 'location', 'jagah', 'jaga', 'sthan', 'address', 'pata', 'kaha', 'kahan', 'kahaan', 'where', 'road',
    'sadak', 'street', 'gali', 'mohalla', 'muhalla', 'area', 'colony', 'locality', 'ilaka', 'ilaaka',
    'जगह', 'स्थान', 'पता', 'कहां', 'कहा', 'सड़क', 'रोड', 'गली', 'मोहल्ला', 'एरिया', 'कॉलोनी', 'लोकेशन', 'एड्रेस',
    'इलाका',
  ],
  duration: [
    'duration', 'kab se', 'kitne din', 'kitne dino', 'kitna time', 'kitne samay', 'since when', 'how long', 'time',
    'samay', 'avadhi', 'कब से', 'कितने दिन', 'अवधि', 'समय', 'टाइम',
  ],
  problem: [
    'problem', 'description', 'details', 'detail', 'vivran', 'samasya', 'dikkat', 'pareshani', 'kya problem',
    'समस्या', 'प्रॉब्लम', 'दिक्कत', 'परेशानी', 'विवरण', 'डिटेल',
  ],
  danger: [
    'danger', 'dangerous', 'khatra', 'khatara', 'khatarnak', 'risk', 'accident', 'safety',
    'खतरा', 'खतरनाक', 'डेंजर', 'जोखिम',
  ],
};

// --- share / copy / change / done --------------------------------------------
const CHANGE_WORDS = [
  'change', 'changes', 'badlo', 'badal', 'badalna', 'badalni', 'badal do', 'badliye', 'badaliye', 'badlna', 'edit',
  'modify', 'update', 'sudharo', 'sudhar', 'theek karo', 'correct karo',
  'चेंज', 'बदलो', 'बदल', 'बदलना', 'बदलिए', 'एडिट', 'सुधारो', 'ठीक करो', 'अपडेट',
];
const WHATSAPP_WORDS = [
  'whatsapp', 'whats app', 'send', 'send it', 'bhejo', 'bhej do', 'bhejiye', 'bhej dijiye', 'share', 'share karo',
  'व्हाट्सएप', 'भेजो', 'भेज दो', 'भेजिए', 'शेयर', 'सेंड',
];
const COPY_WORDS = ['copy', 'copy karo', 'copy kar do', 'copy link', 'portal', 'कॉपी', 'कॉपी करो', 'पोर्टल'];
const DONE_WORDS = [
  'done', 'im done', 'finish', 'finished', 'thats all', 'thats it', 'bas', 'bas itna', 'itna hi', 'ho gaya',
  'khatam', 'complete', 'completed', 'home', 'go home', 'home page', 'home screen', 'back to home', 'main menu',
  'हो गया', 'खत्म', 'बस', 'होम', 'समाप्त', 'डन', 'बस इतना',
];
const DONE_GLUE = [
  'hai', 'h', 'ho', 'ji', 'go', 'back', 'to', 'page', 'screen', 'jao', 'chalo', 'le', 'pe', 'par', 'thanks', 'thank',
  'you', 'dhanyavad', 'shukriya', 'ok', 'haan', 'yes', 'sab', 'all', 'is', 'its', 'it', 'now', 'ab', 'mera', 'my',
  'है', 'हो', 'जी', 'पे', 'पर', 'चलो', 'जाओ', 'धन्यवाद', 'शुक्रिया', 'अब', 'सब', 'हां', 'मेरा', 'ओके',
];
const NEG_ANY = ['nahi', 'no', 'not', 'dont', 'mat', 'never', 'nope', 'नहीं', 'मत', 'नो'];

// --- digits -------------------------------------------------------------------
// Unambiguous digit words (always count).
const DIGIT_STRONG = {
  0: ['zero', 'shunya', 'shoonya', 'sunya', 'sifar', 'sifr', 'jiro', 'ziro', 'zeero', 'शून्य', 'जीरो', 'जेरो', 'सिफर'],
  1: ['one', 'ek', 'एक', 'वन'],
  2: ['two', 'टू'],
  3: ['three', 'teen', 'तीन', 'थ्री'],
  4: ['four', 'char', 'chaar', 'चार', 'फोर'],
  5: ['five', 'paanch', 'panch', 'paach', 'पांच', 'पाच', 'फाइव'],
  6: ['six', 'chhe', 'chhah', 'chhai', 'chheh', 'छह', 'छः', 'छे', 'छ', 'छै', 'सिक्स'],
  7: ['seven', 'saat', 'सात', 'सेवन'],
  8: ['eight', 'aath', 'आठ', 'एट'],
  9: ['nine', 'nau', 'नौ', 'नाइन'],
};
// Homophones of everyday words ("to", "for", Hindi "do" = give). Count only inside a digit run:
// previous token was a digit, or it is the very first word and the next token is a digit.
const DIGIT_AMBIGUOUS = {
  0: ['oh', 'o'],
  1: ['won'],
  2: ['to', 'too', 'do', 'दो'],
  3: ['tin'],
  4: ['for', 'fore'],
  6: ['chah', 'che'],
  7: ['sat'],
  8: ['ate'],
};
const REPEATERS = { 2: ['double', 'dabal', 'dubble', 'dubal', 'डबल'], 3: ['triple', 'tripal', 'trible', 'ट्रिपल'] };
// Tokens that never break a digit run (in addition to filler).
const DIGIT_NEUTRAL = ['dash', 'hyphen', 'डैश', 'हाइफन'];

// TIER 2 only (phone / complaint fallback). English tens combine with a following unit word.
const EN_TENS = {
  20: ['twenty'], 30: ['thirty'], 40: ['forty', 'fourty'], 50: ['fifty'], 60: ['sixty'],
  70: ['seventy'], 80: ['eighty'], 90: ['ninety'],
};
const EN_TEENS = {
  10: ['ten'], 11: ['eleven'], 12: ['twelve'], 13: ['thirteen'], 14: ['fourteen'], 15: ['fifteen'],
  16: ['sixteen'], 17: ['seventeen'], 18: ['eighteen'], 19: ['nineteen'],
};
// Hindi 10–99: one common Roman spelling (plus frequent variants) and the standard Devanagari form.
const HI_NUMBERS = {
  10: ['das', 'दस'], 11: ['gyarah', 'gyara', 'ग्यारह'], 12: ['barah', 'bara', 'बारह'], 13: ['terah', 'tera', 'तेरह'],
  14: ['chaudah', 'chauda', 'चौदह'], 15: ['pandrah', 'pandra', 'पंद्रह'], 16: ['solah', 'sola', 'सोलह'],
  17: ['satrah', 'satra', 'सत्रह'], 18: ['atharah', 'athara', 'अठारह'], 19: ['unnees', 'unnis', 'उन्नीस'],
  20: ['bees', 'bis', 'बीस'], 21: ['ikkees', 'ikkis', 'इक्कीस'], 22: ['baees', 'bais', 'बाईस'],
  23: ['teyees', 'teis', 'तेईस'], 24: ['chaubees', 'chaubis', 'चौबीस'], 25: ['pachchees', 'pachis', 'पच्चीस'],
  26: ['chhabbees', 'chhabbis', 'छब्बीस'], 27: ['sattaees', 'sattais', 'सत्ताईस'], 28: ['atthaees', 'atthais', 'अट्ठाईस'],
  29: ['untees', 'untis', 'उनतीस'], 30: ['tees', 'tis', 'तीस'], 31: ['ikattees', 'iktis', 'इकतीस'],
  32: ['battees', 'battis', 'बत्तीस'], 33: ['taintees', 'taintis', 'तैंतीस'], 34: ['chautees', 'chauntis', 'चौंतीस'],
  35: ['paintees', 'paintis', 'पैंतीस'], 36: ['chhattees', 'chhattis', 'छत्तीस'], 37: ['saintees', 'saintis', 'सैंतीस'],
  38: ['adtees', 'artis', 'अड़तीस'], 39: ['untalees', 'untalis', 'उनतालीस'], 40: ['chalees', 'chalis', 'चालीस'],
  41: ['iktalees', 'iktalis', 'इकतालीस'], 42: ['bayalis', 'bayalees', 'बयालीस'], 43: ['taintalees', 'taintalis', 'तैंतालीस'],
  44: ['chavalees', 'chavalis', 'चवालीस'], 45: ['paintalees', 'paintalis', 'पैंतालीस'], 46: ['chhiyalees', 'chhiyalis', 'छियालीस'],
  47: ['saintalees', 'saintalis', 'सैंतालीस'], 48: ['adtalees', 'artalis', 'अड़तालीस'], 49: ['unchaas', 'unchas', 'उनचास'],
  50: ['pachaas', 'pachas', 'पचास'], 51: ['ikyavan', 'ikkyavan', 'इक्यावन'], 52: ['bavan', 'baavan', 'बावन'],
  53: ['tirpan', 'tirepan', 'तिरपन'], 54: ['chauvan', 'chauwan', 'चौवन'], 55: ['pachpan', 'पचपन'],
  56: ['chhappan', 'chappan', 'छप्पन'], 57: ['sattavan', 'sattawan', 'सत्तावन'], 58: ['atthavan', 'athawan', 'अट्ठावन'],
  59: ['unsath', 'unsaath', 'उनसठ'], 60: ['saath', 'sath', 'साठ'], 61: ['iksath', 'iksaath', 'इकसठ'],
  62: ['basath', 'baasath', 'बासठ'], 63: ['tirsath', 'tiresath', 'तिरसठ'], 64: ['chausath', 'chaunsath', 'चौंसठ'],
  65: ['painsath', 'paisath', 'पैंसठ'], 66: ['chhiyasath', 'chhiyasaath', 'छियासठ'], 67: ['sadsath', 'sarsath', 'सड़सठ'],
  68: ['adsath', 'arsath', 'अड़सठ'], 69: ['unhattar', 'unhatar', 'उनहत्तर'], 70: ['sattar', 'sattur', 'सत्तर'],
  71: ['ikhattar', 'ikhatar', 'इकहत्तर'], 72: ['bahattar', 'bahatar', 'बहत्तर'], 73: ['tihattar', 'tihatar', 'तिहत्तर'],
  74: ['chauhattar', 'chauhatar', 'चौहत्तर'], 75: ['pachhattar', 'pachattar', 'पचहत्तर'], 76: ['chhihattar', 'chihattar', 'छिहत्तर'],
  77: ['satattar', 'sathattar', 'सतहत्तर'], 78: ['athattar', 'athhattar', 'अठहत्तर'], 79: ['unaasi', 'unasi', 'उन्यासी'],
  80: ['assi', 'asi', 'अस्सी'], 81: ['ikyaasi', 'ikyasi', 'इक्यासी'], 82: ['bayaasi', 'bayasi', 'बयासी'],
  83: ['tiraasi', 'tirasi', 'तिरासी'], 84: ['chauraasi', 'chaurasi', 'चौरासी'], 85: ['pachaasi', 'pachasi', 'पचासी'],
  86: ['chhiyaasi', 'chhiyasi', 'छियासी'], 87: ['sataasi', 'satasi', 'सत्तासी'], 88: ['athaasi', 'athasi', 'अट्ठासी'],
  89: ['navaasi', 'navasi', 'नवासी'], 90: ['nabbe', 'nabbey', 'नब्बे'], 91: ['ikyaanve', 'ikyanve', 'इक्यानवे'],
  92: ['baanve', 'banve', 'बानवे'], 93: ['tiraanve', 'tiranve', 'तिरानवे'], 94: ['chauraanve', 'chauranve', 'चौरानवे'],
  95: ['pachaanve', 'pachanve', 'पचानवे'], 96: ['chhiyaanve', 'chhiyanve', 'छियानवे'], 97: ['sattaanve', 'sattanve', 'सत्तानवे'],
  98: ['atthaanve', 'achhanve', 'अट्ठानवे'], 99: ['ninyaanve', 'ninyanve', 'निन्यानवे'],
};

/* ========================================================================== */
/* 3. COMPILED LISTS + MATCHING HELPERS                                       */
/* ========================================================================== */

/** Compile phrases to token arrays (same pipeline as input), deduped, longest first. */
function compile(list) {
  const seen = new Set();
  const out = [];
  for (const p of list) {
    const toks = tokensOf(p);
    if (!toks.length) continue;
    const key = toks.join(' ');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ toks, padded: ' ' + key + ' ' });
  }
  return out.sort((a, b) => b.toks.length - a.toks.length);
}
/** Single-token set (multi-token entries are ignored by design). */
function tokenSet(list) {
  const s = new Set();
  for (const p of list) {
    const t = tokensOf(p);
    if (t.length === 1) s.add(t[0]);
  }
  return s;
}
function valueMap(obj) {
  const m = new Map();
  for (const [v, words] of Object.entries(obj)) for (const w of words) {
    const t = tokensOf(w);
    if (t.length === 1) m.set(t[0], v);
  }
  return m;
}

const FILLER = tokenSet(FILLER_WORDS);
const JI = tokenSet(['ji', 'जी']);
const COPULA = tokenSet(COPULA_WORDS);
const VERB_FILLER_C = compile(VERB_FILLER);
const YES_PARTICLE_S = tokenSet(YES_PARTICLES);
const YES_ADJ_S = tokenSet(YES_ADJ);
const YES_VOCAB = new Set([...YES_ADJ_S, ...YES_PARTICLE_S, ...tokenSet(YES_VOCAB_EXTRA)]);
const AFFIRM_C = compile(AFFIRM_PHRASES);
const NEG_HI_S = tokenSet(NEG_HI);
const NEG_SOLO_S = tokenSet(NEG_SOLO);
const NEG_EN_S = tokenSet(NEG_EN);
const WRONG_S = tokenSet(WRONG_WORDS);
const DONT_KNOW_C = compile(DONT_KNOW);
const BARE_NO_S = tokenSet(BARE_NO);
const KEEP_C = compile(KEEP_PHRASES);
const NOTHING_C = compile(NOTHING_PHRASES);
const KEEP_GLUE_S = tokenSet(KEEP_GLUE);
const NO_THANKS_S = tokenSet(NO_THANKS);
const CANCEL_FULL_C = compile(CANCEL_FULL);
const REPEAT_CORE_C = compile(REPEAT_CORE);
const CANCEL_CORE_C = compile(CANCEL_CORE);
const DELETE_C = compile(DELETE_WORDS);
const STATUS_C = compile(STATUS_WORDS);
const MAP_C = compile(MAP_WORDS);
const MY_COMPLAINT_C = compile(MY_COMPLAINT_WORDS);
const FILING_C = compile(FILING_WORDS);
const REPORT_C = compile(REPORT_WORDS);
const NEG_INTENT_C = compile(NEG_INTENT);
const LANG_HI_S = tokenSet(LANG_HI);
const LANG_EN_S = tokenSet(LANG_EN);
const LANG_GLUE_S = tokenSet(LANG_GLUE);
const CHANGE_C = compile(CHANGE_WORDS);
const WHATSAPP_C = compile(WHATSAPP_WORDS);
const COPY_C = compile(COPY_WORDS);
const DONE_C = compile(DONE_WORDS);
const DONE_GLUE_S = tokenSet(DONE_GLUE);
const NEG_ANY_S = tokenSet(NEG_ANY);
const NAHI_S = tokenSet(['nahi', 'नहीं']);
const PATA_S = tokenSet(['pata', 'पता']);

const FIELD_C = (() => {
  const all = [];
  for (const [field, words] of Object.entries(FIELD_WORDS)) {
    for (const c of compile(words)) all.push({ ...c, field });
  }
  return all.sort((a, b) => b.toks.length - a.toks.length);
})();

const STRONG_DIGIT = valueMap(DIGIT_STRONG);
const AMBIG_DIGIT = valueMap(DIGIT_AMBIGUOUS);
const REPEAT_N = valueMap(REPEATERS);
const DIGIT_NEUTRAL_S = tokenSet(DIGIT_NEUTRAL);
const TENS = valueMap(EN_TENS);
const TWO_DIGIT = new Map([...valueMap(EN_TEENS), ...valueMap(HI_NUMBERS)]);

// Whole-answer parsers bail out early on long inputs: a command is never a speech.
const MAX_SHORT = 12;

function ctx(text) {
  const tokens = tokensOf(text);
  return { tokens, padded: ' ' + tokens.join(' ') + ' ' };
}
function hasC(c, compiled) {
  for (const p of compiled) if (c.padded.includes(p.padded)) return true;
  return false;
}
function matchAt(tokens, i, toks) {
  if (i + toks.length > tokens.length) return false;
  for (let k = 0; k < toks.length; k++) if (tokens[i + k] !== toks[k]) return false;
  return true;
}
/** Greedily remove phrases (longest first), left to right. */
function removePhrases(tokens, compiled) {
  const rest = [];
  let removed = 0;
  let i = 0;
  outer: while (i < tokens.length) {
    for (const p of compiled) {
      if (matchAt(tokens, i, p.toks)) { i += p.toks.length; removed++; continue outer; }
    }
    rest.push(tokens[i]);
    i++;
  }
  return { rest, removed };
}
const without = (tokens, set) => tokens.filter((w) => !set.has(w));
const collapseRepeats = (tokens) => tokens.filter((w, i) => i === 0 || w !== tokens[i - 1]);
function exactIn(tokens, compiled) {
  const key = ' ' + tokens.join(' ') + ' ';
  for (const p of compiled) if (p.padded === key) return true;
  return false;
}
function isBareNo(tokens) {
  return tokens.length > 0 && tokens.every((w) => BARE_NO_S.has(w));
}

/* ========================================================================== */
/* 4. PARSERS                                                                 */
/* ========================================================================== */

/** Whole-word / whole-phrase match after full normalisation (spelling variants equal). */
export function hasPhrase(text, phrase) {
  const p = tokensOf(phrase);
  if (!p.length) return false;
  return (' ' + tokensOf(text).join(' ') + ' ').includes(' ' + p.join(' ') + ' ');
}

export function hasAny(text, phrases) {
  if (typeof phrases === 'string') return hasPhrase(text, phrases);
  if (!Array.isArray(phrases)) return false;
  const padded = ' ' + tokensOf(text).join(' ') + ' ';
  if (padded.length <= 2) return false;
  for (const ph of phrases) {
    const p = tokensOf(ph);
    if (p.length && padded.includes(' ' + p.join(' ') + ' ')) return true;
  }
  return false;
}

/**
 * parseYesNo -> true | false | null
 * Order: don't-know -> null; affirmative phrases removed; negatives decided first; then yes.
 * "sahi nahi" false, "nahi sahi hai" null, "haan nahi" null, "galat nahi" null (double negative).
 */
export function parseYesNo(text) {
  const c = ctx(text);
  if (!c.tokens.length) return null;
  if (hasC(c, DONT_KNOW_C)) return null;

  const t = without(c.tokens, FILLER);
  if (!t.length) return c.tokens.some((w) => JI.has(w)) ? true : null; // bare "ji" = yes; "umm" = null

  const { rest, removed } = removePhrases(t, AFFIRM_C);
  const affirm = removed > 0;
  const negHiPos = [];
  const adjPos = [];
  let negEn = false;
  let wrong = false;
  let particle = false;
  rest.forEach((w, i) => {
    if (NEG_HI_S.has(w) || (rest.length === 1 && NEG_SOLO_S.has(w))) negHiPos.push(i);
    if (NEG_EN_S.has(w)) negEn = true;
    if (WRONG_S.has(w)) wrong = true;
    if (YES_PARTICLE_S.has(w)) particle = true;
    if (YES_ADJ_S.has(w)) adjPos.push(i);
  });
  const anyNeg = negHiPos.length > 0 || negEn || wrong;

  if (!anyNeg) {
    if (t.length > 6) return null;
    if (particle) return true;
    if ((adjPos.length || affirm) && rest.every((w) => YES_VOCAB.has(w))) return true;
    return null;
  }
  if (particle || affirm) return null; // mixed signals
  if (wrong) return negHiPos.length || negEn ? null : false;
  if (adjPos.length) {
    if (negEn) return false; // "not correct", "mat karo"
    if (negHiPos.some((p) => p > adjPos[0])) return false; // "sahi nahi hai"
    return null; // "nahi, sahi hai" — negation only before approval: ambiguous
  }
  return false;
}

/** parseKeep -> boolean: user means "nothing to change". */
export function parseKeep(text, options = {}) {
  const bareNo = options && typeof options === 'object' && options.bareNo !== undefined ? !!options.bareNo : true;
  const c = ctx(text);
  if (!c.tokens.length || c.tokens.length > MAX_SHORT) return false;
  if (parseFieldName(text) !== null) return false; // naming a field always means a change
  const t = without(without(c.tokens, FILLER), COPULA);
  if (!t.length) return false;

  // Bare "no" (optionally with thanks) — only if the caller's question allows it.
  if (t.some((w) => BARE_NO_S.has(w)) && t.every((w) => BARE_NO_S.has(w) || NO_THANKS_S.has(w))) return bareNo;

  const onlyKeep = (tokens) => {
    const { rest, removed } = removePhrases(tokens, KEEP_C);
    return Boolean(removed) && rest.every((w) => KEEP_GLUE_S.has(w)); // "sab sahi nahi" leaves "nahi" -> false
  };
  if (onlyKeep(t)) return true;
  // "No no, nothing no change": skip the opening "no"s only if what follows clearly says nothing.
  // "Nahi sahi" ("not right") stays false.
  for (let i = 1; i < t.length && BARE_NO_S.has(t[i - 1]); i += 1) {
    const after = t.slice(i);
    if (` ${after.join(" ")} `.includes(" change it ")) continue; // "no, change it" asks for a change
    if (removePhrases(after, NOTHING_C).removed && onlyKeep(after)) return true;
  }
  return false;
}

/** parseCommand -> "repeat" | "cancel" | null. Only when the command is the whole answer. */
export function parseCommand(text) {
  const c = ctx(text);
  if (!c.tokens.length || c.tokens.length > MAX_SHORT) return null;
  const polite = collapseRepeats(without(c.tokens, FILLER));
  if (!polite.length) return null;
  if (exactIn(polite, CANCEL_FULL_C)) return 'cancel';
  const core = collapseRepeats(removePhrases(polite, VERB_FILLER_C).rest);
  if (!core.length) return null;
  if (exactIn(core, REPEAT_CORE_C)) return 'repeat';
  if (exactIn(core, CANCEL_CORE_C)) return 'cancel';
  return null;
}

/** parseHomeIntent -> "report" | "status" | "delete" | null. Priority delete > status > report. */
export function parseHomeIntent(text) {
  const c = ctx(text);
  if (!c.tokens.length) return null;
  if (hasC(c, NEG_INTENT_C)) return null; // "delete mat karo", "complaint nahi karni"
  if (hasC(c, DELETE_C)) {
    // "delete nahi" (no verb after) is still a negation
    for (let i = 0; i < c.tokens.length; i++) {
      for (const p of DELETE_C) {
        if (matchAt(c.tokens, i, p.toks) && NAHI_S.has(c.tokens[i + p.toks.length])) return null;
      }
    }
    return 'delete';
  }
  if (hasC(c, MAP_C) && !hasC(c, FILING_C)) return 'map';
  if (hasC(c, STATUS_C)) return 'status';
  if (hasC(c, MY_COMPLAINT_C) && !hasC(c, FILING_C)) return 'status';
  if (hasC(c, REPORT_C)) return 'report';
  return null;
}

/** parseLanguageSwitch -> "hi" | "en" | null. Whole answer only; both named -> null. */
export function parseLanguageSwitch(text) {
  const c = ctx(text);
  if (!c.tokens.length || c.tokens.length > MAX_SHORT) return null;
  const t = removePhrases(without(without(c.tokens, FILLER), COPULA), VERB_FILLER_C).rest;
  let hi = false;
  let en = false;
  for (const w of t) {
    if (LANG_HI_S.has(w)) hi = true;
    else if (LANG_EN_S.has(w)) en = true;
    else if (!LANG_GLUE_S.has(w)) return null; // "english wali gali"
  }
  if (hi && en) return null;
  return hi ? 'hi' : en ? 'en' : null;
}

/** isDontKnow -> boolean. Bare "no/nahi" counts. Phrase checks limited to short answers (≤ 8 words). */
export function isDontKnow(text) {
  const c = ctx(text);
  const t = without(without(c.tokens, FILLER), COPULA);
  if (!t.length) return false;
  if (isBareNo(t)) return true;
  if (c.tokens.length > 8) return false;
  return hasC(c, DONT_KNOW_C);
}

/* ---- digits ---- */

function isAsciiDigits(w) {
  if (!w) return false;
  for (let i = 0; i < w.length; i++) { const k = w.charCodeAt(i); if (k < 48 || k > 57) return false; }
  return true;
}
function hasAsciiDigit(w) {
  for (let i = 0; i < w.length; i++) { const k = w.charCodeAt(i); if (k >= 48 && k <= 57) return true; }
  return false;
}
function isDigitish(w, expand) {
  if (w === undefined) return false;
  return isAsciiDigits(w) || STRONG_DIGIT.has(w) || REPEAT_N.has(w) || (expand && (TENS.has(w) || TWO_DIGIT.has(w)));
}

/**
 * Core digit reader. expand=false is tier 1 (single digits, numerals, double/triple).
 * expand=true adds tier 2 two-digit words; used only as a fallback by phone/complaint parsers.
 */
function digitsFrom(tokens, expand) {
  let out = '';
  let rep = 0; // pending repeat count from "double"/"triple"
  let prevDigit = false; // last meaningful token produced digits (or was a repeater)
  let seenContent = false;
  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i];
    if (isAsciiDigits(w)) {
      out += rep && w.length === 1 ? w.repeat(rep) : w; // repeaters never apply to multi-digit numerals
      rep = 0; prevDigit = true; seenContent = true;
      continue;
    }
    if (hasAsciiDigit(w)) { // "rc12345678": keep digit runs only
      for (let k = 0; k < w.length; k++) { const ch = w[k]; if (ch >= '0' && ch <= '9') out += ch; }
      rep = 0; prevDigit = true; seenContent = true;
      continue;
    }
    const r = REPEAT_N.get(w);
    if (r !== undefined) { rep = Number(r); prevDigit = true; seenContent = true; continue; }
    if (expand) {
      const tens = TENS.get(w);
      if (tens !== undefined) {
        const u = STRONG_DIGIT.get(tokens[i + 1]);
        if (u !== undefined && u !== '0') { out += String(Number(tens) + Number(u)); i++; } else out += tens;
        rep = 0; prevDigit = true; seenContent = true;
        continue;
      }
      const two = TWO_DIGIT.get(w);
      if (two !== undefined) {
        out += two.length === 1 ? '0' + two : two;
        rep = 0; prevDigit = true; seenContent = true;
        continue;
      }
    }
    let d = STRONG_DIGIT.get(w);
    if (d === undefined) {
      const a = AMBIG_DIGIT.get(w);
      if (a !== undefined && (prevDigit || (!seenContent && isDigitish(tokens[i + 1], expand)))) d = a;
    }
    if (d !== undefined) {
      out += rep ? d.repeat(rep) : d;
      rep = 0; prevDigit = true; seenContent = true;
      continue;
    }
    if (FILLER.has(w) || DIGIT_NEUTRAL_S.has(w)) continue; // don't break a run
    rep = 0; prevDigit = false; seenContent = true; // a dangling repeater is dropped
  }
  return out;
}

/** parseDigits -> string of ASCII digits in spoken/typed order (tier 1 only). */
export function parseDigits(text) {
  return digitsFrom(tokensOf(text), false);
}

function stripPhonePrefix(d) {
  if (d.length === 11 && d[0] === '0') return d.slice(1); // 0XXXXXXXXXX
  if (d.length === 12 && d.startsWith('91')) return d.slice(2); // 91 / +91
  if (d.length === 13 && d.startsWith('910')) return d.slice(3); // +91 0XXXXXXXXXX
  if (d.length === 14 && d.startsWith('0091')) return d.slice(4); // 0091
  return d;
}

/** parsePhone -> exactly 10 digits or null. First digit is not validated (testers use fake numbers). */
export function parsePhone(text) {
  const tokens = tokensOf(text);
  if (!tokens.length) return null;
  const p = stripPhonePrefix(digitsFrom(tokens, false));
  if (p.length === 10) return p;
  const q = stripPhonePrefix(digitsFrom(tokens, true)); // tier 2 fallback
  return q.length === 10 ? q : null;
}

/** countPhoneDigits -> number of digits understood after prefix stripping (for "I heard N digits"). */
export function countPhoneDigits(text) {
  if (parsePhone(text) !== null) return 10;
  return stripPhonePrefix(digitsFrom(tokensOf(text), false)).length;
}

/** parseComplaintNumber -> "RC-1234-5678" | null. Spoken/typed "rc", "आर सी", "dash" are ignored. */
export function parseComplaintNumber(text) {
  const tokens = tokensOf(text);
  if (!tokens.length) return null;
  let d = digitsFrom(tokens, false);
  if (d.length !== 8) d = digitsFrom(tokens, true);
  return d.length === 8 ? `RC-${d.slice(0, 4)}-${d.slice(4)}` : null;
}

/* ---- fields and short intents ---- */

/** parseFieldName -> field key of the FIRST field mentioned, or null. */
export function parseFieldName(text) {
  const tokens = tokensOf(text);
  for (let i = 0; i < tokens.length; i++) {
    for (const p of FIELD_C) {
      if (!matchAt(tokens, i, p.toks)) continue;
      // "pata nahi" / "nahi pata" is don't-know, never the address field
      if (p.toks.length === 1 && PATA_S.has(p.toks[0]) && (NAHI_S.has(tokens[i + 1]) || NAHI_S.has(tokens[i - 1]))) continue;
      return p.field;
    }
  }
  return null;
}

function wantsGeneric(text, compiled) {
  const c = ctx(text);
  if (!c.tokens.length) return false;
  if (!hasC(c, compiled)) return false;
  return !c.tokens.some((w) => NEG_ANY_S.has(w)); // "change mat karo", "don't send"
}

export function wantsChange(text) {
  return wantsGeneric(text, CHANGE_C);
}
export function wantsWhatsApp(text) {
  return wantsGeneric(text, WHATSAPP_C);
}
export function wantsCopy(text) {
  return wantsGeneric(text, COPY_C);
}

/** wantsDone: short answers only (≤ 6 words), so "ghar ke paas" / "home ke saamne" never fire. */
export function wantsDone(text) {
  const c = ctx(text);
  const t = without(c.tokens, FILLER);
  if (!t.length || t.length > 6) return false;
  const { rest, removed } = removePhrases(t, DONE_C);
  return removed > 0 && rest.every((w) => DONE_GLUE_S.has(w));
}