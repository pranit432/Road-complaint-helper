// Built-in, rule-based detail extraction. A field it cannot find is null: it never guesses.
// It runs on the server and, if the server cannot be reached, in the browser.

import { normalize } from "./parse.js";

const CITY_LIST = `
Agra:आगरा Ahmedabad:अहमदाबाद Ajmer:अजमेर Aligarh:अलीगढ़ Allahabad:इलाहाबाद Prayagraj:प्रयागराज Amravati Amritsar:अमृतसर
Asansol Aurangabad:औरंगाबाद Bareilly:बरेली Belgaum Belagavi Bengaluru:बेंगलुरु Bangalore:बैंगलोर Bhavnagar Bhilai
Bhiwandi Bhopal:भोपाल Bhubaneswar:भुवनेश्वर Bikaner:बीकानेर Chandigarh:चंडीगढ़ Chennai:चेन्नई Coimbatore Cuttack
Dehradun:देहरादून Delhi:दिल्ली Dhanbad:धनबाद Durgapur Erode Faridabad:फरीदाबाद Firozabad Gaya:गया Ghaziabad:गाज़ियाबाद
Gorakhpur:गोरखपुर Guntur Gurgaon:गुड़गांव Gurugram:गुरुग्राम Guwahati:गुवाहाटी Gwalior:ग्वालियर Hubli Hyderabad:हैदराबाद
Indore:इंदौर Jabalpur:जबलपुर Jaipur:जयपुर Jalandhar:जालंधर Jalgaon Jammu:जम्मू Jamnagar Jamshedpur:जमशेदपुर
Jhansi:झांसी Jodhpur:जोधपुर Kakinada Kalyan Kannur Kanpur:कानपुर Kochi:कोच्चि Kolhapur Kolkata:कोलकाता Kollam
Kota:कोटा Kozhikode Kurnool Lucknow:लखनऊ Ludhiana:लुधियाना Madurai Malegaon Mangaluru Mangalore Manipal:मणिपाल
Mathura:मथुरा Meerut:मेरठ Moradabad:मुरादाबाद Mumbai:मुंबई Muzaffarpur:मुज़फ्फरपुर Mysuru Mysore:मैसूर Nagpur:नागपुर
Nanded Nashik:नासिक Navi_Mumbai:नवी_मुंबई Nellore Noida:नोएडा Patna:पटना Puducherry Pune:पुणे Raipur:रायपुर Rajkot
Ranchi:रांची Rourkela Saharanpur:सहारनपुर Salem Sangli Shimla:शिमला Siliguri Solapur Srinagar:श्रीनगर Surat:सूरत Thane:ठाणे
Thiruvananthapuram Thrissur Tiruchirappalli Tirunelveli Tiruppur Udaipur:उदयपुर Udupi:उडुपी Ujjain:उज्जैन Vadodara:वडोदरा
Varanasi:वाराणसी Vijayawada Visakhapatnam Warangal`;

const CITIES = CITY_LIST.trim()
  .split(/\s+/)
  .flatMap((entry) => entry.split(":"))
  .map((name) => normalize(name.replaceAll("_", " ")))
  .sort((a, b) => b.length - a.length);

const set = (words) => new Set(words.split(/\s+/).map(normalize));

// Words that end a name when reading outwards from a marker.
const BOUNDARY = set(`
  hai hain he tha thi the mein me main par pe pr se ka ki ko aur ya lekin yahan wahan yaha waha bahut bada badi
  is are was in on at of to from and or but there here since for a an the this that near opposite behind my our
  light streetlight batti pothole gaddha gadda kachra kooda garbage paani pani tooti toota tuta tuti kharab band
  broken damaged khula khuli gira gir gaya gayi bhara problem dikkat road ke
  है हैं था थी थे में पर पे से का की को और या लेकिन यहां वहां बहुत बड़ा बड़ी के
  बत्ती लाइट गड्ढा कचरा कूड़ा पानी टूटी टूटा खराब बंद खुला गिरा भरा समस्या
`);

const PLACE_WORDS = set("gali road marg chowk nagar sector colony गली रोड मार्ग चौक नगर सेक्टर कॉलोनी");
const NAME_FILLERS = set("wali wala wale main वाली वाला वाले मेन");

const MARKERS_AFTER = [["ke", "paas"], ["ke", "pas"], ["ke", "saamne"], ["ke", "samne"], ["ke", "peeche"], ["ke", "piche"],
  ["के", "पास"], ["के", "सामने"], ["के", "पीछे"]].map((m) => m.map(normalize));
const MARKERS_BEFORE = [["next", "to"], ["in", "front", "of"], ["near"], ["opposite"], ["behind"], ["beside"]];

const NUMBER = "(?:\\d+|[०-९]+|ek|do|teen|tin|char|chaar|paanch|panch|chhe|chah|saat|aath|nau|das|kai|kuch|one|two|three|four|five|six|seven|eight|nine|ten|a|an|few|several|couple of|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस|कई|कुछ)";
const UNIT_HI = "(?:din|dino|dinon|hafta|hafte|haftey|hafto|haftey|mahina|mahine|mahino|mahinon|saal|ghante|दिन|दिनों|हफ्ता|हफ्ते|हफ़्ते|महीना|महीने|महीनों|साल|घंटे)";
const UNIT_EN = "(?:hour|hours|day|days|week|weeks|month|months|year|years)";
const START = "(?<![\\p{L}\\p{M}\\p{N}])";
const END = "(?![\\p{L}\\p{M}\\p{N}])";
const DURATION = [
  `${NUMBER}\\s+${UNIT_HI}(?:\\s+(?:se|से))?`,
  `(?:kal|parso|parson|kaafi din|bahut din|कल|परसों|काफी दिन|बहुत दिन|कई दिन)\\s+(?:se|से)`,
  `(?:(?:since|for|from)\\s+(?:the\\s+(?:last|past)\\s+)?)?${NUMBER}\\s+${UNIT_EN}(?:\\s+ago)?`,
  `since\\s+(?:yesterday|last\\s+(?:night|week|month))`,
].map((p) => new RegExp(`${START}${p}${END}`, "iu"));

function findDuration(text) {
  for (const pattern of DURATION) {
    const match = text.match(pattern);
    if (match) return match[0].trim();
  }
  return null;
}

// Split into clauses, keeping each word as spoken plus a normalised copy for matching.
function clauses(text) {
  return text
    .split(/[,.;!?।\n]+/)
    .map((clause) => clause.split(/\s+/).filter(Boolean).map((raw) => ({ raw, word: normalize(raw) })))
    .filter((tokens) => tokens.length);
}

const matchesAt = (tokens, i, marker) => marker.every((m, k) => tokens[i + k]?.word === m);
const join = (tokens) => tokens.map((t) => t.raw).join(" ");

function nameBefore(tokens, end, limit) {
  let start = end;
  while (start > 0 && end - start < limit && !BOUNDARY.has(tokens[start - 1].word)) start -= 1;
  return start;
}

function findLandmark(allClauses) {
  for (const tokens of allClauses) {
    for (let i = 0; i < tokens.length; i += 1) {
      const after = MARKERS_AFTER.find((m) => matchesAt(tokens, i, m));
      if (after) {
        const start = nameBefore(tokens, i, 4);
        if (start < i) return { tokens: tokens.slice(start, i + after.length) };
      }
      const before = MARKERS_BEFORE.find((m) => matchesAt(tokens, i, m));
      if (before) {
        let end = i + before.length;
        if (["the", "a", "an"].includes(tokens[end]?.word)) end += 1;
        const first = end;
        while (end < tokens.length && end - first < 4 && (!BOUNDARY.has(tokens[end].word) || tokens[end].word === "road")) end += 1;
        if (end > first) return { tokens: tokens.slice(i, end) };
      }
    }
  }
  return null;
}

function findPlace(allClauses, landmark) {
  const used = new Set(landmark?.tokens ?? []);
  for (const tokens of allClauses) {
    for (let i = 0; i < tokens.length; i += 1) {
      if (!PLACE_WORDS.has(tokens[i].word) || used.has(tokens[i])) continue;
      let start = i;
      while (start > 0 && i - start < 3 && !used.has(tokens[start - 1])) {
        const word = tokens[start - 1].word;
        if (BOUNDARY.has(word) && !NAME_FILLERS.has(word)) break;
        start -= 1;
      }
      let end = i + 1;
      while (end < tokens.length && /^[\d०-९]+[a-z]?$/u.test(tokens[end].word)) end += 1;
      const named = tokens.slice(start, i).some((t) => !NAME_FILLERS.has(t.word));
      if (named || end > i + 1) return join(tokens.slice(start, end));
    }
  }
  return null;
}

function findCity(allClauses) {
  for (const tokens of allClauses) {
    for (const city of CITIES) {
      const parts = city.split(" ");
      for (let i = 0; i + parts.length <= tokens.length; i += 1) {
        if (!matchesAt(tokens, i, parts)) continue;
        const next = tokens[i + parts.length]?.word;
        // "Delhi Road" is a road, not the city; "Gaya" is also the Hindi word "went".
        if (next && PLACE_WORDS.has(next)) continue;
        if ((city === "gaya" || city === normalize("गया")) && !["shehar", "city", "mein", "me", "में", "शहर"].includes(next)) continue;
        return join(tokens.slice(i, i + parts.length)).replace(/[,.]$/, "");
      }
    }
  }
  return null;
}

export function extractLocal(text) {
  const value = String(text ?? "").trim();
  const parts = clauses(value);
  const landmark = findLandmark(parts);
  return {
    problem: value || null,
    city: findCity(parts),
    place: findPlace(parts, landmark),
    landmark: landmark ? join(landmark.tokens) : null,
    duration: findDuration(value),
  };
}
