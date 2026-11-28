"use client";

import Mic from "../components/Mic.js";
import SettingsSheet from "../components/SettingsSheet.js";
import VoiceTurn from "../components/VoiceTurn.js";
import { useVoiceIO } from "../components/useVoiceIO.js";
import { PAGE } from "../lib/strings.js";

// Each language is named in its own script, so people can find theirs.
const ACTIONS = [
  { intent: "report", key: "report", icon: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12 8v8 M8 12h8" },
  { intent: "status", key: "check", icon: "M9 3h6v3H9z M7 4.5H5V21h14V4.5h-2 M9 13l2 2 4-4" },
  { intent: "delete", key: "remove", icon: "M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v5 M14 11v5" },
];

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
      <div className="top">
        <p className={`chip ${colour}`}><span aria-hidden="true" />{text(chip)}</p>
        <div className="top-end">
        {!io.busy && <SettingsSheet lang={io.lang} />}
        <div className="languages" role="group" aria-label={text("languageLabel")}>
          {LANGUAGES.map(([code, name]) => (
            <button type="button" key={code} lang={code} aria-pressed={io.lang === code} onClick={() => io.chooseLanguage(code)}>
              {name}
            </button>
          ))}
        </div>
        </div>
      </div>

      {!io.support.listen && <p className="banner">{text("needChrome")}</p>}
      {io.lang === "hi" && !io.support.hindiVoice && <p className="banner">{text("noHindiVoice")}</p>}

      {io.busy && io.view ? (
        <VoiceTurn io={io} />
      ) : io.busy ? (
        <div className="home-spacer"><Mic state="processing" lang={io.lang} /></div>
      ) : (
        <section className="home">
          <div className="hero">
            <h1 lang="hi">{PAGE.title.hi}</h1>
            <p className="en" lang="en">{PAGE.title.en}</p>
            <p className="muted" lang="hi">{PAGE.subtitle.hi}</p>
            <p className="muted" lang="en">{PAGE.subtitle.en}</p>
          </div>
          {io.message && <p className="last-message">{io.message}</p>}
          <div className="home-actions">
            {ACTIONS.map(({ intent, key, icon }) => (
              <button type="button" className="action" key={intent} onClick={() => io.run(intent)}>
                <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
                <span>
                  <span lang="hi">{PAGE[key].hi}</span>
                  <span className="sub" lang="en">{PAGE[key].en}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="home-spacer" />
          <Mic state="idle" lang="both" onTap={() => io.run(null)} />
        </section>
      )}

      {io.toastText && <p className="toast" role="status">{io.toastText}</p>}

      <footer>{text("footer")}</footer>
    </main>
  );
}
