"use client";

// A small gear button that opens a settings sheet. Shown on Home only.

import { useEffect, useRef, useState } from "react";
import VoicePicker from "./VoicePicker.js";
import { cancelSpeech } from "../lib/speech.js";

const TEXT = {
  open: { en: "Settings", hi: "सेटिंग" },
  close: { en: "Close", hi: "बंद करें" },
  title: { en: "Voice settings", hi: "आवाज़ की सेटिंग" },
  hindi: { en: "Hindi voice", hi: "हिंदी आवाज़" },
  english: { en: "English voice", hi: "अंग्रेज़ी आवाज़" },
};

export default function SettingsSheet({ lang }) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef(null);

  const close = () => {
    cancelSpeech();
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event) => event.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button type="button" className="gear" aria-label={TEXT.open[lang]} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
        </svg>
      </button>

      {open && (
        <div className="sheet-wrap">
          <div className="sheet-backdrop" onClick={close} aria-hidden="true" />
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="settings-title">
            <div className="sheet-head">
              <h2 id="settings-title">{TEXT.title[lang]}</h2>
              <button type="button" ref={closeRef} onClick={close}>{TEXT.close[lang]}</button>
            </div>
            <VoicePicker code="hi" uiLang={lang} label={TEXT.hindi[lang]} />
            <VoicePicker code="en" uiLang={lang} label={TEXT.english[lang]} />
          </div>
        </div>
      )}
    </>
  );
}
