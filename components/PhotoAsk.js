"use client";

// "Show a photo" on the first question. Choosing a photo is the consent to send it to the AI.

import { useEffect, useRef } from "react";
import { PAGE } from "../lib/strings.js";

export default function PhotoAsk({ io, lang }) {
  const input = useRef(null);
  // Resizing takes a moment. If the question has changed by then, the photo must not answer the new one.
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => { onScreen.current = false; };
  }, []);

  const open = () => {
    io.markTyping(); // Stops speaking and listening while the camera or file picker is open.
    input.current?.click();
  };

  return (
    <div className="photo">
      <button type="button" className="photo-add" onClick={open}>📷 {PAGE.showPhoto[lang]}</button>
      <p className="muted photo-hint">{PAGE.showPhotoHint[lang]}</p>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file && (await io.addPhoto(file)) && onScreen.current) io.answer({ type: "choice", value: "__photo" });
        }}
      />
      {io.photo.error && <p className="mic-error" role="alert">{PAGE[io.photo.error][lang]}</p>}
    </div>
  );
}
