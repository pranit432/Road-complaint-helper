// Browser speech: speaking and listening. No keys, and no audio is stored by the app.

const recogniserClass = () => (typeof window === "undefined" ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null);
const LOCALE = { hi: "hi-IN", en: "en-IN" };

export const canListen = () => Boolean(recogniserClass());
export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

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
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").startsWith(lang));
  for (const sentence of text.split(/(?<=[.?!।])\s+/).filter(Boolean)) {
    if (run !== speechRun) return;
    await new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(sentence);
      utterance.lang = LOCALE[lang];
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
