"use client";

// Lets a person pick which Google voice speaks one language, and hear it.
// Voices are shown only as "Female" or "Male". The real voice name stays internal.

import { useEffect, useId, useState } from "react";
import { countVoices, getSavedVoice, listVoices, saveVoice, speakTest } from "../lib/speech.js";

const TEXT = {
  hear: { en: "Hear it", hi: "सुनें" },
  sample: { en: "Hello. This is how I will speak.", hi: "नमस्ते। मैं ऐसे बोलूँगा।" },
  noHindi: {
    en: "No Hindi voice on this device. Text stays on screen.",
    hi: "इस डिवाइस पर हिंदी आवाज़ नहीं है। सवाल स्क्रीन पर लिखे रहेंगे।",
  },
};
const GENDER = { Female: { en: "Female", hi: "महिला" }, Male: { en: "Male", hi: "पुरुष" } };

// "Female" is checked first because "Female" contains "male". No gender in the name counts as Female.
const genderOf = (name) => (/female/i.test(name) ? "Female" : /male/i.test(name) ? "Male" : "Female");

// Gives each voice a label. A label used more than once is numbered: "Female 1", "Female 2".
function labelled(voices, uiLang) {
  const kinds = voices.map((voice) => genderOf(voice.name));
  const seen = {};
  return voices.map((voice, i) => {
    const kind = kinds[i];
    const total = kinds.filter((k) => k === kind).length;
    seen[kind] = (seen[kind] ?? 0) + 1;
    return { name: voice.name, kind, label: total > 1 ? `${GENDER[kind][uiLang]} ${seen[kind]}` : GENDER[kind][uiLang] };
  });
}

// `code` is the language being spoken ("hi" or "en"); `uiLang` is the language of the labels.
export default function VoicePicker({ code, label, uiLang }) {
  const id = useId();
  const [options, setOptions] = useState([]);
  const [value, setValue] = useState("");
  const [noVoiceAtAll, setNoVoiceAtAll] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      const found = labelled(await listVoices(code), uiLang);
      const total = found.length ? 1 : await countVoices(code);
      if (!live) return;
      setOptions(found);
      setNoVoiceAtAll(total === 0);
      if (!found.length) return;
      // Default: the saved voice, else the first Female voice, else the first voice.
      const saved = getSavedVoice(code);
      const pick = found.find((o) => o.name === saved) ?? found.find((o) => o.kind === "Female") ?? found[0];
      // Stored so what the picker shows is what the app speaks.
      if (pick.name !== saved) saveVoice(code, pick.name);
      setValue(pick.name);
    })();
    return () => { live = false; };
  }, [code, uiLang]);

  const change = (event) => {
    setValue(event.target.value);
    saveVoice(code, event.target.value);
  };

  // No Google voice here: no picker. pickVoice still chooses the best voice automatically.
  if (options.length === 0) {
    return code === "hi" && noVoiceAtAll ? <p className="voice-picker muted">{TEXT.noHindi[uiLang]}</p> : null;
  }

  return (
    <div className="voice-picker">
      <label htmlFor={id}>{label}</label>
      <div className="voice-row">
        <select id={id} value={value} onChange={change}>
          {options.map((option) => (
            <option key={option.name} value={option.name}>{option.label}</option>
          ))}
        </select>
        <button type="button" onClick={() => speakTest(code, TEXT.sample[code])}>{TEXT.hear[uiLang]}</button>
      </div>
    </div>
  );
}
