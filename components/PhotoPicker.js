"use client";

// Optional photo on the review screen. The photo lives in memory only (see useVoiceIO), never in the draft.

import { useRef } from "react";
import { PAGE } from "../lib/strings.js";

export default function PhotoPicker({ io }) {
  const { lang, photo, addPhoto, removePhoto } = io;
  const input = useRef(null);
  return (
    <div className="photo">
      <p className="muted photo-hint">{PAGE.photoHint[lang]}</p>
      {photo.preview ? (
        <div className="photo-row">
          <img className="thumb" src={photo.preview} alt={PAGE.photoAlt[lang]} />
          <button type="button" onClick={removePhoto}>{PAGE.removePhoto[lang]}</button>
        </div>
      ) : (
        <button type="button" className="photo-add" onClick={() => input.current?.click()}>{PAGE.addPhoto[lang]}</button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) addPhoto(file);
        }}
      />
      {photo.error && <p className="mic-error" role="alert">{PAGE[photo.error][lang]}</p>}
    </div>
  );
}
