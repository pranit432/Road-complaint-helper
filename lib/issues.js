// All issue data lives here: names, keywords and safety warnings.
// Safety warnings come only from this file, never from a model.

import { normalize } from "./parse.js";

const issue = (key, icon, en, hi, keywords, warnEn, warnHi) => ({
  key,
  icon,
  name: { en, hi },
  keywords,
  warning: { en: warnEn, hi: warnHi },
});

export const ISSUES = [
  issue("pothole", "🕳️", "Pothole or damaged road", "गड्ढा या टूटी सड़क",
    ["pothole", "potholes", "road broken", "broken road", "damaged road", "gaddha", "gadda", "gaddhe", "khadda", "sadak tooti", "tooti sadak", "road tooti", "गड्ढा", "गड्ढे", "गढ्ढा", "टूटी सड़क", "सड़क टूटी", "पॉटहोल"],
    "Keep out of traffic. Warn others only from a safe place.",
    "ट्रैफिक से दूर रहें। सुरक्षित जगह से ही दूसरों को सावधान करें।"),
  issue("streetlight", "💡", "Broken streetlight", "खराब स्ट्रीट लाइट",
    ["streetlight", "street light", "light", "batti", "bijli ka khamba", "बत्ती", "लाइट", "स्ट्रीट लाइट", "स्ट्रीटलाइट"],
    "Do not touch exposed or fallen wires.",
    "खुले या गिरे हुए तारों को न छुएं।"),
  issue("garbage", "🗑️", "Garbage or debris", "कचरा या मलबा",
    ["garbage", "trash", "waste", "debris", "kachra", "kooda", "kuda", "malba", "कचरा", "कूड़ा", "मलबा"],
    "Do not touch sharp, medical or chemical waste.",
    "नुकीले, मेडिकल या केमिकल कचरे को न छुएं।"),
  issue("waterlogging", "🌊", "Waterlogging", "जलभराव",
    ["waterlogging", "water logging", "waterlogged", "paani bhara", "pani bhara", "paani bhar gaya", "pani bhar gaya", "jalbharav", "जलभराव", "पानी भरा", "पानी भर गया"],
    "Do not walk or drive through it. Stay away from wires and poles.",
    "पानी में पैदल या गाड़ी से न जाएं। तारों और खंभों से दूर रहें।"),
  issue("manhole", "⭕", "Open or broken manhole or drain cover", "खुला या टूटा मैनहोल या ढक्कन",
    ["manhole", "man hole", "drain cover", "dhakkan", "मैनहोल", "ढक्कन"],
    "Stay away from the opening. Do not try to cover or enter it.",
    "खुले हिस्से से दूर रहें। उसे ढकने या उसमें उतरने की कोशिश न करें।"),
  issue("drain", "🚱", "Blocked drain or sewage overflow", "बंद नाली या सीवर का पानी",
    ["drain", "drainage", "sewage", "sewer", "gutter", "naali", "nali", "naala", "नाली", "नाला", "सीवर", "गटर"],
    "Avoid contact with the water. Do not enter the drain.",
    "गंदे पानी को न छुएं। नाली में न उतरें।"),
  issue("pipe_leak", "🚰", "Water pipe leak", "पानी का पाइप लीक",
    ["pipe", "leak", "leaking", "pipe leak", "paani beh raha", "pani beh raha", "पाइप", "लीक", "पानी बह रहा"],
    "Stay away if the road is sinking or wires are nearby.",
    "सड़क धंस रही हो या पास में तार हों तो दूर रहें।"),
  issue("signal", "🚦", "Broken traffic signal or road sign", "खराब ट्रैफिक सिग्नल या बोर्ड",
    ["traffic light", "traffic signal", "signal", "road sign", "sign board", "board", "लाल बत्ती", "ट्रैफिक लाइट", "ट्रैफिक सिग्नल", "सिग्नल", "बोर्ड"],
    "Do not stand in traffic or try to repair it.",
    "ट्रैफिक में खड़े न हों और उसे ठीक करने की कोशिश न करें।"),
  issue("tree", "🌳", "Fallen tree or blocked road", "गिरा पेड़ या बंद रास्ता",
    ["tree", "fallen tree", "road blocked", "blocked road", "ped gira", "ped gir gaya", "ped", "rasta band", "पेड़", "रास्ता बंद"],
    "Stay away, especially if wires are touching it.",
    "दूर रहें, खासकर अगर तार उसे छू रहे हों।"),
  issue("footpath", "🚶", "Damaged footpath, divider or speed breaker", "टूटा फुटपाथ, डिवाइडर या स्पीड ब्रेकर",
    ["footpath", "foot path", "pavement", "divider", "speed breaker", "speedbreaker", "फुटपाथ", "डिवाइडर", "स्पीड ब्रेकर"],
    "Avoid the damaged part and stay out of traffic.",
    "टूटे हिस्से से बचें और ट्रैफिक से दूर रहें।"),
  issue("other", "⚠️", "Other road problem", "सड़क की कोई और समस्या",
    ["other", "something else", "kuch aur", "कुछ और", "अन्य"],
    "Move to a safe place and keep away from the hazard.",
    "सुरक्षित जगह पर जाएं और खतरे से दूर रहें।"),
];

export const ISSUE_KEYS = ISSUES.map((i) => i.key);
export const getIssue = (key) => ISSUES.find((i) => i.key === key) ?? ISSUES.at(-1);

const EMERGENCY = {
  en: "Contact emergency services or the responsible local authority now.",
  hi: "अभी आपातकालीन सेवा या ज़िम्मेदार स्थानीय विभाग से संपर्क करें।",
};
export const dangerWarning = (key, lang) => `${getIssue(key).warning[lang]} ${EMERGENCY[lang]}`;

const PATTERNS = ISSUES.flatMap((i) =>
  [...i.keywords, i.name.en, i.name.hi].map((phrase) => ({ key: i.key, phrase: normalize(phrase) })),
).sort((a, b) => b.phrase.length - a.phrase.length);

// Longer phrases are matched first and removed, so "traffic light" is not also a streetlight.
export function matchIssues(text) {
  let rest = ` ${normalize(text)} `;
  const found = new Set();
  for (const { key, phrase } of PATTERNS) {
    const needle = ` ${phrase} `;
    while (rest.includes(needle)) {
      found.add(key);
      rest = rest.replace(needle, " | ");
    }
  }
  return ISSUE_KEYS.filter((k) => found.has(k));
}
