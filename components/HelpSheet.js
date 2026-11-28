"use client";

// A small "?" button that opens a sheet listing the voice commands. Nothing is shown until it is tapped.

import { useEffect, useRef, useState } from "react";
import { SETTINGS, TURN } from "../lib/strings.js";

export default function HelpSheet({ lang }) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button type="button" className="gear" aria-label={TURN.help[lang]} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span aria-hidden="true">?</span>
      </button>
      {open && (
        <div className="sheet-wrap">
          <div className="sheet-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="help-title">
            <div className="sheet-head">
              <h2 id="help-title">{TURN.helpTitle[lang]}</h2>
              <button type="button" ref={closeRef} onClick={() => setOpen(false)}>{SETTINGS.close[lang]}</button>
            </div>
            <ul className="help-list">
              <li>{TURN.hintRepeat[lang]}</li>
              <li>{TURN.hintCancel[lang]}</li>
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
