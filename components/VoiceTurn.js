"use client";

// One question on screen: text, live transcript, buttons and a typed backup.

import { useState } from "react";
import Mic from "./Mic.js";

const TEXT = {
  listening: { en: "Listening…", hi: "सुन रहे हैं…" },
  speaking: { en: "Speaking…", hi: "बोल रहे हैं…" },
  tap: { en: "Tap to speak", hi: "बोलने के लिए टैप करें" },
  type: { en: "Type instead", hi: "टाइप करें" },
  send: { en: "OK", hi: "ठीक" },
  back: { en: "Back", hi: "पीछे" },
  home: { en: "Home", hi: "होम" },
  cancel: { en: "Cancel", hi: "रद्द करें" },
  retry: { en: "Try again", hi: "फिर कोशिश करें" },
  pin: { en: "4-digit PIN", hi: "4 अंकों का पिन" },
};

function TypedInput({ options, onSubmit, label }) {
  const [value, setValue] = useState("");
  const lang = options.lang;
  const shared = {
    value,
    autoFocus: true,
    "aria-label": label,
    onChange: (event) => setValue(options.pin ? event.target.value.replace(/\D/g, "") : event.target.value),
  };
  return (
    <form
      className="typed"
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim()) onSubmit(value.trim());
        setValue("");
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
  const { view, phase, transcript, micError, answer, startMic, markTyping } = io;
  const [typingFor, setTypingFor] = useState(null);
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
      {!options.info && !options.paused && (
        // Leaving a report asks "are you sure?" first, exactly like Cancel, so nothing is lost by a stray tap.
        <button type="button" className="home-btn" onClick={() => answer({ type: "cancel" })}>
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11l9-8 9 8 M5 10v10h5v-6h4v6h5V10" /></svg>
          {TEXT.home[lang]}
        </button>
      )}
      {options.warning && <p className="warning-flag" aria-hidden="true">⚠️</p>}
      <h2 className="prompt" aria-live="polite">{options.heading || prompt}</h2>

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
                <span className="tag">{row.tag} ✎</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {!options.info && !options.paused && !options.pin && (
        <div className="mic-area">
          <Mic state={micState} lang={lang} onTap={phase === "listening" ? undefined : startMic} />
          {transcript && <p className="transcript">“{transcript}”</p>}
          {micError && <p className="mic-error">{micError}</p>}
        </div>
      )}

      {!options.info && !options.paused && (options.pin || typing ? (
        <TypedInput key={id} options={options} label={options.pin ? TEXT.pin[lang] : TEXT.type[lang]}
          onSubmit={(text) => answer({ type: "text", text, typed: true })} />
      ) : (
        <button type="button" className="link" onClick={() => { markTyping(); setTypingFor(id); }}>{TEXT.type[lang]}</button>
      ))}

      {options.paused && (
        <button type="button" className="tap" onClick={() => answer({ type: "retry" })}>{TEXT.retry[lang]}</button>
      )}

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
