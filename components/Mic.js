// The mic control. It only renders `state`; speech logic lives in lib/speech.js.
// state: idle | speaking | listening | processing | error

const LABELS = {
  idle: ["बोलने के लिए दबाएँ", "Tap and speak"],
  speaking: ["सुनिए…", "Listen…"],
  listening: ["सुन रहे हैं…", "Listening…"],
  processing: ["समझ रहे हैं…", "Understanding…"],
  error: ["आवाज़ नहीं आई — दबाकर बोलें", "No sound — tap to speak"],
};

const MicIcon = () => (
  <svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z M5 11a7 7 0 0 0 14 0 M12 18v3" />
  </svg>
);

const SpeakerIcon = () => (
  <svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 9v6h4l5 4V5L8 9H4z M16.5 8.5a5 5 0 0 1 0 7 M19 6a8.5 8.5 0 0 1 0 12" />
  </svg>
);

export default function Mic({ state = "idle", lang = "both", dark = false, onTap, label }) {
  const pair = LABELS[state] ?? LABELS.idle;
  const main = lang === "en" ? pair[1] : pair[0];
  const second = lang === "both" ? pair[1] : "";

  return (
    <div className={`mic mic-${state}${dark ? " mic-dark" : ""}`}>
      <div className="mic-stage">
        {state === "speaking" && [0, 1, 2].map((i) => <span key={i} className="mic-ring rch-anim" style={{ animationDelay: `${i * 0.8}s` }} aria-hidden="true" />)}
        {state === "listening" && <><span className="mic-glow" aria-hidden="true" /><span className="mic-outline" aria-hidden="true" /></>}
        {state === "processing" && <><span className="mic-track" aria-hidden="true" /><span className="mic-arc rch-anim" aria-hidden="true" /></>}
        {state === "error" && <span className="mic-warn" aria-hidden="true" />}
        <span className={state === "error" ? "mic-shake rch-anim" : "mic-shake"}>
          <button type="button" className="mic-button" aria-label={`${pair[0]} — ${pair[1]}`} onClick={onTap}>
            {state === "listening" ? (
              <span className="mic-bars" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((i) => <span key={i} className="mic-bar rch-anim" />)}
              </span>
            ) : state === "speaking" ? <SpeakerIcon /> : <MicIcon />}
          </button>
        </span>
      </div>
      <span className="mic-label" role="status" aria-live="polite">{label ?? main}</span>
      {second && !label && <span className="mic-label2">{second}</span>}
    </div>
  );
}
