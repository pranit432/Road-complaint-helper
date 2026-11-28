"use client";

import VoiceTurn from "../components/VoiceTurn.js";
import { useVoiceIO } from "../components/useVoiceIO.js";
import { PAGE } from "../lib/strings.js";

// Each language is named in its own script, so people can find theirs.
const LANGUAGES = [["en", "English"], ["hi", "हिंदी"]];

function modeChip({ enabled, forced, last }) {
  if (forced) return ["yellow", "chipForced"];
  if (!enabled) return ["yellow", "chipNoKey"];
  if (last === "rules-fallback") return ["yellow", "chipFallback"];
  // A key being set does not prove it works, so "on" waits for a successful reply.
  return ["green", last === "ai" ? "chipOn" : "chipConfigured"];
}

export default function Home() {
  const io = useVoiceIO();
  const [colour, chip] = modeChip(io.ai);
  const text = (key) => PAGE[key][io.lang];

  return (
    <main lang={io.lang}>
      <div className="languages" role="group" aria-label={text("languageLabel")}>
        {LANGUAGES.map(([code, name]) => (
          <button type="button" key={code} lang={code} aria-pressed={io.lang === code} onClick={() => io.chooseLanguage(code)}>
            {name}
          </button>
        ))}
      </div>

      <header>
        <h1>{text("title")}</h1>
        <p className="subtitle">{text("subtitle")}</p>
        <p className={`chip ${colour}`}><span aria-hidden="true" />{text(chip)}</p>
      </header>

      {!io.support.listen && <p className="banner">{text("needChrome")}</p>}
      {io.lang === "hi" && !io.support.hindiVoice && <p className="banner">{text("noHindiVoice")}</p>}

      {io.busy && io.view ? (
        <VoiceTurn io={io} />
      ) : io.busy ? (
        <p className="indicator" role="status">…</p>
      ) : (
        <section className="home">
          {io.message && <p className="last-message">{io.message}</p>}
          <button type="button" className="mic-start" onClick={() => io.run(null)}>
            <span aria-hidden="true">🎤</span>
            {text("tapAndSpeak")}
          </button>
          <div className="home-actions">
            <button type="button" onClick={() => io.run("report")}>{text("report")}</button>
            <button type="button" onClick={() => io.run("status")}>{text("check")}</button>
            <button type="button" onClick={() => io.run("delete")}>{text("remove")}</button>
          </div>
        </section>
      )}

      {io.toastText && <p className="toast" role="status">{io.toastText}</p>}

      <footer>{text("footer")}</footer>
    </main>
  );
}
