"use client";

// Optional, on the review screen. Tapping it is the consent to appear on the public problem map.

import { PAGE } from "../lib/strings.js";

export default function MapOptIn({ io }) {
  const { lang, mapChoice, addToMap, removeFromMap } = io;
  const text = (key) => PAGE[key][lang];
  return (
    <div className="photo">
      <p className="muted photo-hint">{text("mapAddHint")}</p>
      {mapChoice === "added" ? (
        <div className="photo-row">
          <p className="map-added" role="status">✓ {text("mapAdded")}</p>
          <button type="button" onClick={removeFromMap}>{text("removePhoto")}</button>
        </div>
      ) : (
        <button type="button" className="photo-add" disabled={mapChoice === "finding"} onClick={addToMap}>
          📍 {text(mapChoice === "finding" ? "mapFinding" : "mapAdd")}
        </button>
      )}
      {mapChoice === "failed" && <p className="mic-error" role="alert">{text("mapFailed")}</p>}
    </div>
  );
}
