"use client";

import ComplaintsScreen from "../components/ComplaintsScreen.js";
import LatestCard from "../components/LatestCard.js";
import Mic from "../components/Mic.js";
import ProblemMap from "../components/ProblemMap.js";
import SettingsSheet from "../components/SettingsSheet.js";
import VoiceTurn from "../components/VoiceTurn.js";
import { useVoiceIO } from "../components/useVoiceIO.js";
import { PAGE } from "../lib/strings.js";

// Each language is named in its own script, so people can find theirs.
const ACTIONS = [
  { intent: "report", key: "report", icon: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12 8v8 M8 12h8" },
  { intent: "status", key: "check", icon: "M9 3h6v3H9z M7 4.5H5V21h14V4.5h-2 M9 13l2 2 4-4" },
  { intent: "map", key: "map", icon: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z M9 4v14 M15 6v14" },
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
  // "My complaints" opens the list when signed in. Signed out, it still offers the look-up by number.
  const onAction = (intent) => {
    if (intent === "map") io.setScreen("map");
    else if (intent === "status" && io.complaints.state === "ready") io.setScreen("complaints");
    else io.run(intent);
  };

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
        <VoiceTurn key={io.view.id} io={io} />
      ) : io.busy ? (
        <div className="home-spacer"><Mic state="processing" lang={io.lang} /></div>
      ) : io.screen === "complaints" ? (
        <ComplaintsScreen io={io} />
      ) : io.screen === "map" ? (
        <ProblemMap io={io} />
      ) : (
        <section className="home">
          <div className="hero">
            <h1>{text("title")}</h1>
            <p className="muted">{text("subtitle")}</p>
          </div>
          {io.message && <p className="last-message">{io.message}</p>}
          <div className="home-actions">
            {ACTIONS.map(({ intent, key, icon }) => (
              <button type="button" className="action" key={intent} onClick={() => onAction(intent)}>
                <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
                <span>{text(key)}</span>
              </button>
            ))}
          </div>
          <LatestCard io={io} />
          <div className="home-spacer" />
          <Mic state="idle" lang={io.lang} onTap={() => io.run(null)} />
        </section>
      )}

      {io.toastText && <p className="toast" role="status">{io.toastText}</p>}

      <footer>{text("footer")}</footer>
    </main>
  );
}
