"use client";

// Connects the conversation flow to speech, the screen and the API.

import { useCallback, useEffect, useRef, useState } from "react";
import { createSession } from "../lib/flow.js";
import { MIC_ERRORS, PAGE } from "../lib/strings.js";
import { cancelSpeech, canListen, canSpeak, listen, loadVoices, speak } from "../lib/speech.js";
import { resizePhoto } from "./photo-resize.js";
import { mapPoint } from "../lib/map.js";
import { buildLetter } from "../lib/letter.js";
import { clearDraft, loadDraft, saveDraft } from "../lib/storage.js";

const LANGUAGE_KEY = "rch_lang";
const MAX_MAP_ERROR_M = 1000;

function rememberLanguage(code) {
  try {
    localStorage.setItem(LANGUAGE_KEY, code);
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
}

async function api(path, { method = "GET", body } = {}) {
  const response = await fetch(path, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  return { status: response.status, data: await response.json() };
}

function expect(result, ...allowed) {
  if (!allowed.includes(result.status)) throw new Error(`Request failed: ${result.status}`);
  return result.data;
}

// Returns false when the browser blocks the new tab, for example after a spoken request.
function openWhatsAppTab(letter) {
  const tab = window.open(`https://wa.me/?text=${encodeURIComponent(letter)}`, "_blank");
  if (!tab) return false;
  tab.opener = null;
  return true;
}

async function copyText(letter) {
  try {
    await navigator.clipboard.writeText(letter);
    return true;
  } catch {
    return false;
  }
}

// Sends a letter to WhatsApp. With a photo it uses the phone's share sheet, which can attach files;
// otherwise (or where that is not supported) it opens the usual wa.me text link.
async function shareToWhatsApp(letter, number, hasPhoto, notify) {
  if (hasPhoto && number) {
    try {
      if (typeof navigator.canShare === "function" && navigator.share) {
        const response = await fetch(`/api/complaints/${number}/photo`);
        if (response.ok) {
          const file = new File([await response.blob()], "photo.jpg", { type: "image/jpeg" });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], text: letter });
            return true;
          }
        }
      }
    } catch (error) {
      if (error?.name === "AbortError") return false; // the person closed the share sheet
    }
    notify("photoUnsupported");
  }
  return openWhatsAppTab(letter);
}

export function useVoiceIO() {
  const [lang, setLang] = useState("en");
  const [view, setView] = useState(null); // the current question, or null on the home screen
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState("idle"); // speaking | listening | idle
  const [transcript, setTranscript] = useState("");
  const [micError, setMicError] = useState("");
  const [message, setMessage] = useState("");
  const [toast, setToast] = useState(false);
  const [ai, setAi] = useState({ enabled: false, forced: false, last: null });
  const [complaints, setComplaints] = useState({ state: "loading", list: [] }); // loading | ready | signed-out | error
  const [photo, setPhoto] = useState({ preview: null, error: null }); // what the screen shows
  const [notice, setNotice] = useState("");
  const [screen, setScreen] = useState("home"); // home | complaints | map
  const [mapChoice, setMapChoice] = useState("off"); // off | finding | added | failed
  const [support, setSupport] = useState({ listen: true, hindiVoice: true });

  const mapRef = useRef(null); // rounded { lat, lng }, only after the person chose the public map
  const mapRequest = useRef(0); // lets a late location answer be ignored after removing or cancelling
  const photoRef = useRef(null); // { base64 }. Memory only: never in localStorage and never in the draft.
  const savedRef = useRef({ number: null, hasPhoto: false }); // the complaint just saved, for sharing its photo
  const aiRef = useRef(ai);
  const turnRef = useRef(null);
  const sessionRef = useRef(null);
  const busyRef = useRef(false);
  const leaveRef = useRef(null); // set while a spoken message can be left with Home
  const langRef = useRef(lang);
  aiRef.current = ai;
  langRef.current = lang;

  useEffect(() => {
    try {
      if (localStorage.getItem(LANGUAGE_KEY) === "hi") setLang("hi");
    } catch {
      // Storage is blocked; stay with English.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = PAGE.title[lang];
  }, [lang]);

  useEffect(() => {
    const forced = new URLSearchParams(window.location.search).get("mode") === "rules";
    api("/api/config")
      .then(({ data }) => setAi((current) => ({ ...current, enabled: Boolean(data.aiEnabled), forced })))
      .catch(() => setAi((current) => ({ ...current, forced })));
    loadVoices().then((voices) => {
      setSupport({ listen: canListen(), hindiVoice: canSpeak() && voices.some((v) => v.lang.startsWith("hi")) });
    });
    return cancelSpeech;
  }, []);

  const showNotice = useCallback((key) => {
    setNotice(key);
    setTimeout(() => setNotice(""), 6000);
  }, []);

  const removePhoto = useCallback(() => {
    setPhoto((current) => {
      if (current.preview) URL.revokeObjectURL(current.preview);
      return { preview: null, error: null };
    });
    photoRef.current = null;
  }, []);

  const removeFromMap = useCallback(() => {
    mapRequest.current += 1;
    mapRef.current = null;
    setMapChoice("off");
  }, []);

  const addToMap = useCallback(() => {
    if (!navigator.geolocation) return setMapChoice("failed");
    const request = ++mapRequest.current;
    setMapChoice("finding");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== mapRequest.current) return;
        // A position that could be kilometres off would put the problem in the wrong place.
        const point = coords.accuracy <= MAX_MAP_ERROR_M ? mapPoint({ lat: coords.latitude, lng: coords.longitude }) : null;
        mapRef.current = point;
        setMapChoice(point ? "added" : "failed");
      },
      () => {
        if (request === mapRequest.current) setMapChoice("failed");
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }, []);

  const addPhoto = useCallback(async (file) => {
    try {
      const { base64, blob, thumbBase64 } = await resizePhoto(file);
      setPhoto((current) => {
        if (current.preview) URL.revokeObjectURL(current.preview);
        return { preview: URL.createObjectURL(blob), error: null };
      });
      photoRef.current = { base64, thumbBase64 };
      return true;
    } catch (error) {
      setPhoto((current) => ({ ...current, error: error.code ?? "photoNotImage" }));
      return false;
    }
  }, []);

  // The signed-in user's complaints, newest first. Used by the Home card and the My complaints screen.
  const loadComplaints = useCallback(async () => {
    let next;
    try {
      const result = await api("/api/complaints");
      if (result.status === 401) next = { state: "signed-out", list: [] };
      else if (result.status === 200) next = { state: "ready", list: result.data.complaints };
      else next = { state: "error", list: [] };
    } catch {
      next = { state: "error", list: [] };
    }
    setComplaints(next);
    return next;
  }, []);

  // On first load, and again whenever a task finishes (saved, deleted, back home).
  useEffect(() => {
    if (!busy) loadComplaints();
  }, [busy, loadComplaints]);

  // Share a saved complaint from the list. Returns the key of the line to show.
  const shareComplaint = useCallback(async (row, how) => {
    const letter = buildLetter(row, row.complaint_number);
    if (how === "copy") return (await copyText(letter)) ? "copied" : "copyBlocked";
    if (!(await shareToWhatsApp(letter, row.complaint_number, row.hasPhoto, showNotice))) return "waBlocked";
    // Same as the report flow: opening WhatsApp marks the complaint "Opened in WhatsApp".
    await api(`/api/complaints/${row.complaint_number}`, { method: "PATCH", body: { action: "opened" } }).catch(() => {});
    loadComplaints();
    return "waOpened";
  }, [loadComplaints, showNotice]);

  const stopListening = () => {
    turnRef.current?.stopMic?.();
    if (turnRef.current) turnRef.current.stopMic = null;
  };

  // Ends the current turn with a spoken, typed or tapped answer.
  const answer = useCallback((value) => {
    const turn = turnRef.current;
    if (!turn) return;
    stopListening();
    cancelSpeech();
    turnRef.current = null;
    setPhase("idle");
    turn.resolve(value);
  }, []);

  const startMic = useCallback(() => {
    const turn = turnRef.current;
    if (!turn || turn.options.pin || turn.options.paused) return;
    stopListening();
    cancelSpeech();
    setMicError("");
    setTranscript("");
    turn.stopMic = listen(turn.options.listenLang ?? turn.options.lang, {
      onStart: () => setPhase("listening"),
      onInterim: setTranscript,
      onResult: (result) => {
        if (turnRef.current !== turn) return;
        setPhase("idle");
        if (result.type === "error") {
          const text = MIC_ERRORS[result.error] ?? MIC_ERRORS.other;
          setMicError(text[turn.options.lang]);
          return;
        }
        // Phone numbers stay on screen only until the next step.
        if (result.type === "text") setTranscript(turn.options.private ? "" : result.text);
        answer(result);
      },
    });
  }, [answer]);

  const stopForTyping = useCallback(() => {
    stopListening();
    cancelSpeech();
    setPhase("idle");
  }, []);

  const buildIO = useCallback(() => {
    // Shows a question, speaks it, then opens the microphone only after speaking ends.
    const turn = (prompt, options) =>
      new Promise((resolve) => {
        const current = { resolve, options, stopMic: null };
        turnRef.current = current;
        setView({ prompt, options, id: Math.random() });
        setMicError("");
        setPhase("speaking");
        speak(prompt, options.lang).then(() => {
          if (turnRef.current !== current) return;
          setPhase("idle");
          if (!canListen() && !options.pin && !options.paused) setMicError(MIC_ERRORS.unsupported[options.lang]);
          else if (!current.stopMic && !current.typing) startMic();
        });
      });

    return {
      get aiConfigured() {
        return aiRef.current.enabled && !aiRef.current.forced;
      },
      turn,
      pause: (text, language, extra) => turn(text, { ...extra, lang: language, paused: true }),
      // Resolves when the message has been spoken, or at once if Home is tapped.
      say: (text, language, extra) =>
        new Promise((resolve) => {
          setMessage(text);
          setView({ prompt: text, options: { ...extra, lang: language, info: true }, id: Math.random() });
          const leave = () => {
            leaveRef.current = null;
            cancelSpeech();
            setMessage("");
            resolve({ type: "home" });
          };
          leaveRef.current = leave;
          speak(text, language).then(() => {
            if (leaveRef.current === leave) leaveRef.current = null;
            resolve();
          });
        }),
      onLanguage: (code) => {
        langRef.current = code;
        setLang(code);
        rememberLanguage(code);
      },
      saveDraft,
      // The photo lives only as long as the draft does.
      clearDraft: () => {
        clearDraft();
        removePhoto();
        removeFromMap();
      },
      onDraft: saveDraft,
      extract: async (input) => {
        const data = expect(await api("/api/extract", { method: "POST", body: { ...input, forceRules: aiRef.current.forced } }), 200);
        setAi((current) => ({ ...current, last: data.mode }));
        if (data.mode === "rules-fallback") {
          setToast(true);
          setTimeout(() => setToast(false), 6000);
        }
        return data;
      },
      location: () =>
        new Promise((resolve) => {
          if (!navigator.geolocation) return resolve(null);
          navigator.geolocation.getCurrentPosition(
            ({ coords }) => resolve(`https://maps.google.com/?q=${coords.latitude.toFixed(5)},${coords.longitude.toFixed(5)}`),
            () => resolve(null),
            { timeout: 10000 },
          );
        }),
      // Show and speak: only a problem type comes back, or null when the AI cannot tell.
      suggestType: async () => {
        const attached = photoRef.current;
        if (!attached) return null;
        const language = langRef.current;
        setView({ prompt: PAGE.photoLooking[language], options: { lang: language, info: true }, id: Math.random() });
        return expect(await api("/api/photo-type", { method: "POST", body: { image: attached.base64 } }), 200).type;
      },
      me: async () => expect(await api("/api/auth"), 200).user,
      auth: async (phone, pin) => (await api("/api/auth", { method: "POST", body: { phone, pin } })).data,
      save: async (draft) => {
        const attached = photoRef.current;
        const report = { ...draft, map: mapRef.current };
        const result = await api("/api/complaints", { method: "POST", body: attached ? { ...report, photo: attached.base64, photoThumb: attached.thumbBase64 } : report });
        // The server refused the photo: drop it and let the person retry without it. The draft is kept.
        if (result.status === 400 && /^(photo|thumb)_/.test(String(result.data?.reason))) {
          removePhoto();
          showNotice("photoInvalid");
          return { ok: false, reason: "photo" };
        }
        const data = expect(result, 201, 401, 429);
        if (data.mapSkipped) showNotice("mapSkipped");
        if (data.ok) savedRef.current = { number: data.number, hasPhoto: Boolean(attached) };
        return data;
      },
      list: async () => expect(await api("/api/complaints"), 200).complaints,
      remove: async () => expect(await api("/api/complaints", { method: "DELETE" }), 200),
      lookup: async (number) => {
        const result = await api(`/api/complaints/${number}`);
        return result.status === 404 ? null : expect(result, 200);
      },
      setStatus: async (number, action) => expect(await api(`/api/complaints/${number}`, { method: "PATCH", body: { action } }), 200),
      openWhatsApp: (letter) => shareToWhatsApp(letter, savedRef.current.number, savedRef.current.hasPhoto, showNotice),
      copy: copyText,
    };
  }, [startMic, removePhoto, removeFromMap, showNotice]);

  // Runs one task: "report", "status", "delete", or null to ask by voice first.
  const run = useCallback(
    async (intent) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setMessage("");
      sessionRef.current ??= createSession(buildIO(), langRef.current);
      const session = sessionRef.current;
      session.lang = langRef.current;
      try {
        const task = intent ?? (await session.homeIntent());
        if (task === "report") await session.report(loadDraft());
        else if (task === "status") {
          const stayed = await session.status();
          // After reading out the latest complaint, show them all, unless Home was tapped.
          if (stayed && (await loadComplaints()).state === "ready") setScreen("complaints");
        }
        else if (task === "delete") await session.remove();
        else if (task === "map") setScreen("map");
      } catch (error) {
        if (error?.constructor?.name !== "Cancelled") console.error(error);
      } finally {
        turnRef.current = null;
        busyRef.current = false;
        setBusy(false);
        setView(null);
        setPhase("idle");
        setTranscript("");
        setMicError("");
      }
    },
    [buildIO, loadComplaints],
  );

  // The on-screen language switch. A question being asked is repeated in the new language.
  const chooseLanguage = useCallback(
    (code) => {
      if (code === langRef.current) return;
      langRef.current = code;
      setLang(code);
      rememberLanguage(code);
      setMessage("");
      if (sessionRef.current) sessionRef.current.lang = code;
      answer({ type: "switch", lang: code });
    },
    [answer],
  );

  // The Home button on screens where leaving needs no confirmation.
  const leave = useCallback(() => {
    if (leaveRef.current) leaveRef.current();
    else answer({ type: "home" });
  }, [answer]);

  const markTyping = useCallback(() => {
    if (turnRef.current) turnRef.current.typing = true;
    stopForTyping();
  }, [stopForTyping]);

  const toastText = toast ? PAGE.toastFallback[lang] : notice ? PAGE[notice][lang] : "";

  return { mapChoice, addToMap, removeFromMap, photo, addPhoto, removePhoto, complaints, loadComplaints, shareComplaint, screen, setScreen, lang, chooseLanguage, toastText, view, busy, phase, transcript, micError, message, ai, support, run, answer, leave, startMic, markTyping };
}
