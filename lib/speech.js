// Browser speech: speaking and listening. No keys, and no audio is stored by the app.

const recogniserClass = () => (typeof window === "undefined" ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null);
const LOCALE = { hi: "hi-IN", en: "en-IN" };
const RATE = { en: 1.05, hi: 0.96 };

export const canListen = () => Boolean(recogniserClass());
export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;


function pickVoice(lang) {            // lang: "hi-IN" or "en-IN"
  const voices = speechSynthesis.getVoices().filter(v => v.lang.replace("_","-").startsWith(lang.slice(0,2)));
  const saved = getSavedVoice(lang.slice(0, 2));
  if (saved) { const m = voices.find(v => v.name === saved); if (m) return m; }
  const score = v => {
    const n = v.name.toLowerCase();
    let s = 0;
    if (/natural|neural|online/.test(n)) s += 5;          // Edge/Windows neural voices
    if (/google/.test(n)) s += 3;                          // Chrome's Google voices
    if (/swara|madhur|neerja|prabhat|lekha|kajal|rishi/.test(n)) s += 3;
    if (v.lang.replace("_","-") === lang) s += 2;          // exact region match
    if (v.localService === false) s += 1;                  // network voices usually sound better
    return s;
  };
  return voices.sort((a, b) => score(b) - score(a))[0] || null;
}


// Voices load asynchronously in Chrome.
export function loadVoices(timeoutMs = 2000) {
  if (!canSpeak()) return Promise.resolve([]);
  const ready = window.speechSynthesis.getVoices();
  if (ready.length) return Promise.resolve(ready);
  return new Promise((resolve) => {
    const done = () => resolve(window.speechSynthesis.getVoices());
    window.speechSynthesis.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, timeoutMs);
  });
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel();
}

let speechRun = 0;

// Speaks sentence by sentence, so long text is not cut off. Resolves when finished or stopped.
export async function speak(text, lang) {
  if (!canSpeak()) return;
  stopSpeaking();
  const run = ++speechRun;
  // Wait for the voice list (voiceschanged, max 1.5 s) so even the first line uses the chosen voice.
  await loadVoices(1500);
  if (run !== speechRun) return;
  const voice = pickVoice(LOCALE[lang]);
  for (const sentence of text.split(/(?<=[.?!।])\s+/).filter(Boolean)) {
    if (run !== speechRun) return;
    await new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(sentence);
      utterance.lang = LOCALE[lang];
      utterance.rate = RATE[lang];
      // Without a matching voice, utterance.lang above lets the browser choose.
      if (voice) utterance.voice = voice;
      // Some browsers never report the end, so a timer moves on.
      const timer = setTimeout(resolve, 2500 + sentence.length * 110);
      utterance.onend = utterance.onerror = () => {
        clearTimeout(timer);
        resolve();
      };
      window.speechSynthesis.speak(utterance);
    });
  }
}

export const cancelSpeech = () => {
  speechRun += 1;
  stopSpeaking();
};

// Starts one recognition. onResult gets { type: "text" | "silence" | "error" }.
export function listen(lang, { onStart, onInterim, onResult }) {
  const Recogniser = recogniserClass();
  if (!Recogniser) {
    onResult({ type: "error", error: "unsupported" });
    return () => {};
  }
  const recognition = new Recogniser();
  recognition.lang = LOCALE[lang];
  recognition.interimResults = true;
  recognition.continuous = false;

  let finalText = "";
  let interim = "";
  let finished = false;
  let watchdog;
  const finish = (result) => {
    if (finished) return;
    finished = true;
    clearTimeout(watchdog);
    onResult(result);
  };

  recognition.onstart = () => {
    clearTimeout(watchdog);
    onStart?.();
  };
  recognition.onresult = (event) => {
    finalText = "";
    interim = "";
    for (const result of event.results) {
      if (result.isFinal) finalText += result[0].transcript;
      else interim += result[0].transcript;
    }
    onInterim?.(`${finalText} ${interim}`.trim());
  };
  recognition.onerror = (event) =>
    finish(event.error === "no-speech" ? { type: "silence" } : { type: "error", error: event.error });
  recognition.onend = () => {
    const text = (finalText || interim).trim();
    finish(text ? { type: "text", text } : { type: "silence" });
  };

  try {
    recognition.start();
    // If the browser will not open the microphone by itself, ask the user to tap.
    watchdog = setTimeout(() => {
      finish({ type: "error", error: "blocked" });
      recognition.abort();
    }, 5000);
  } catch {
    finish({ type: "error", error: "blocked" });
  }

  return () => {
    finished = true;
    clearTimeout(watchdog);
    recognition.abort();
  };
}


const VOICE_KEY = "rch_voice";   // saved as { hi: "voice name", en: "voice name" }

export function getSavedVoice(lang) {            // lang: "hi" | "en"
  try { return JSON.parse(localStorage.getItem(VOICE_KEY))?.[lang] || null; } catch { return null; }
}

export function saveVoice(lang, name) {
  try {
    const all = JSON.parse(localStorage.getItem(VOICE_KEY)) || {};
    if (name) all[lang] = name; else delete all[lang];
    localStorage.setItem(VOICE_KEY, JSON.stringify(all));
  } catch {}
}

// Only Google voices are offered in settings. Other voices are still used by pickVoice's automatic ranking.
export async function listVoices(lang) {         // lang: "hi" | "en"
  const all = await loadVoices();
  return all.filter((v) => v.name.startsWith("Google") && v.lang.replace("_", "-").toLowerCase().startsWith(lang));
}

// How many voices of any kind this device has for a language.
export async function countVoices(lang) {
  const all = await loadVoices();
  return all.filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith(lang)).length;
}

export async function speakTest(lang, text) {
  await loadVoices();
  speechSynthesis.cancel();
  const tag = lang === "hi" ? "hi-IN" : "en-IN";
  const u = new SpeechSynthesisUtterance(text);
  const v = pickVoice(tag);
  u.lang = tag; if (v) u.voice = v; u.rate = RATE[lang];
  speechSynthesis.speak(u);
}
