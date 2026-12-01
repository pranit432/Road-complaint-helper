"use client";

// One question on screen: text, live transcript, buttons and a typed backup.

import { useEffect, useState } from "react";
import HelpSheet from "./HelpSheet.js";
import MapOptIn from "./MapOptIn.js";
import Mic from "./Mic.js";
import PhotoAsk from "./PhotoAsk.js";
import PhotoPicker from "./PhotoPicker.js";
import { TURN as TEXT, UI } from "../lib/strings.js";

function TypedInput({ options, onSubmit, label, onType }) {
  const [value, setValue] = useState("");
  const lang = options.lang;
  const shared = {
    value,
    autoFocus: true,
    "aria-label": label,
    onChange: (event) => {
      const next = options.pin ? event.target.value.replace(/\D/g, "") : event.target.value;
      setValue(next);
      onType?.(next);
    },
  };
  return (
    <form
      className="typed"
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim()) onSubmit(value.trim());
        setValue("");
        onType?.("");
      }}
    >
      {options.long ? (
        <textarea {...shared} rows={3} maxLength={1000} />
      ) : (
        <input
          {...shared}
          type={options.pin ? "password" : "text"}
          inputMode={options.pin ? "numeric" : options.inputMode ?? "text"}
          maxLength={options.pin ? 4 : 200}
          autoComplete="off"
        />
      )}
      <button type="submit">{TEXT.send[lang]}</button>
    </form>
  );
}

export default function VoiceTurn({ io }) {
  const { view, phase, transcript, micError, answer, leave, startMic, markTyping } = io;
  const [typingFor, setTypingFor] = useState(null);
  const [typed, setTyped] = useState("");
  // The transcript still holds the last answer until the mic opens, so only count it once listening has started.
  const [listened, setListened] = useState(false);
  useEffect(() => { if (phase === "listening") setListened(true); }, [phase]);
  const { prompt, options, id } = view;
  const lang = options.lang;
  const typing = typingFor === id;
  const micState = micError ? "error" : phase === "listening" ? "listening" : phase === "speaking" ? "speaking" : "idle";

  const choose = (choice) => {
    // The action runs inside the tap, so the browser allows new tabs and copying.
    const ok = choice.action?.();
    answer({ type: "choice", value: choice.value, ok });
  };

  const review = options.review?.(lang);

  return (
    <section className="turn">
      {(options.canLeave || (!options.info && !options.paused)) && (
        <div className="turn-top">
          {/* Checking a complaint leaves at once. Elsewhere Home asks "are you sure?" like Cancel, so a stray tap loses nothing. */}
          <button type="button" className="home-btn" onClick={() => (options.canLeave ? leave() : answer({ type: "cancel" }))}>
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11l9-8 9 8 M5 10v10h5v-6h4v6h5V10" /></svg>
            {TEXT.home[lang]}
          </button>
          {!options.pin && !options.info && !options.paused && <HelpSheet lang={lang} />}
        </div>
      )}

      {options.warning && <p className="warning-flag" aria-hidden="true">⚠️</p>}
      <h2 className="prompt" aria-live="polite">{options.heading || prompt}</h2>

      {options.example && !(listened && transcript) && !typed && <p className="example">{TEXT.example[lang]}</p>}

      {options.show && <p className="big-number">{options.show}</p>}

      {options.saved && (
        <div className="saved">
          <p className="big-number">{options.saved.number}</p>
          <pre>{options.saved.letter}</pre>
        </div>
      )}

      {review && (
        <ul className="review">
          {review.map((row) => (
            <li key={row.field}>
              <button type="button" onClick={() => answer({ type: "choice", value: `field:${row.field}` })}>
                <span className="label">{row.label}</span>
                <span className="value">{row.value}</span>
                <span className="tag">{row.tag === UI.found[lang] ? `${row.tag} ` : ""}✎</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {review && <PhotoPicker io={io} />}
      {review && <MapOptIn io={io} />}

      {!options.info && !options.paused && !options.pin && (
        <div className="mic-area">
          <Mic state={micState} lang={lang} onTap={phase === "listening" ? undefined : startMic} />
          {transcript && <p className="transcript">“{transcript}”</p>}
          {micError && <p className="mic-error">{micError}</p>}
        </div>
      )}

      {!options.info && !options.paused && (options.pin || typing ? (
        <TypedInput key={id} options={options} label={options.pin ? TEXT.pin[lang] : TEXT.type[lang]}
          onType={setTyped} onSubmit={(text) => answer({ type: "text", text, typed: true })} />
      ) : (
        <button type="button" className="link" onClick={() => { markTyping(); setTypingFor(id); }}>{TEXT.type[lang]}</button>
      ))}

      {options.paused && (
        <button type="button" className="tap" onClick={() => answer({ type: "retry" })}>{TEXT.retry[lang]}</button>
      )}

      {options.photoAsk && <PhotoAsk io={io} lang={lang} />}

      {options.grid && (
        <div className="grid">
          {options.grid.map((item) => (
            <button type="button" key={item.key} onClick={() => answer({ type: "choice", value: item.key })}>
              <span className="icon" aria-hidden="true">{item.icon}</span>
              {item.name[lang]}
            </button>
          ))}
        </div>
      )}

      {options.choices?.length > 0 && (
        <div className="choices">
          {options.choices.map((choice) => (
            <button type="button" key={choice.value} onClick={() => choose(choice)}>{choice.label}</button>
          ))}
        </div>
      )}

      {!options.info && !options.paused && (
        <nav className="controls">
          {options.canBack && <button type="button" onClick={() => answer({ type: "back" })}>← {TEXT.back[lang]}</button>}
          <button type="button" onClick={() => answer({ type: "cancel" })}>✕ {TEXT.cancel[lang]}</button>
        </nav>
      )}
    </section>
  );
}
