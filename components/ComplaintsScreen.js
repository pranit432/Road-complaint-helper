"use client";

// My complaints: every complaint the signed-in user has saved, newest first.
// The phone number is never shown. Sharing reuses the report flow's letter and WhatsApp/copy code.

import { useState } from "react";
import { getIssue } from "../lib/issues.js";
import { LABELS, PAGE, SETTINGS, TURN, UI, statusText, t, yesNoText } from "../lib/strings.js";

// Stored times are UTC; people see Indian time in the language they chose.
export const formatDate = (stored, lang) =>
  new Date(`${stored.replace(" ", "T")}Z`).toLocaleDateString(`${lang}-IN`, { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export function StatusPill({ status, lang }) {
  return <span className="pill">{statusText(status, lang)}</span>;
}

const FIELDS = ["problem", "city", "place", "landmark", "duration", "danger", "location_url"];

function Row({ row, lang, open, onToggle, onShare, onZoom, note }) {
  const type = getIssue(row.issue_type).name[lang];
  const value = (field) => (field === "danger" ? yesNoText(Boolean(row.danger), lang) : row[field]);
  return (
    <li className="complaint">
      <button type="button" className="complaint-head" aria-expanded={open} onClick={onToggle}>
        {row.hasPhoto && (
          <img className="thumb" src={`/api/complaints/${row.complaint_number}/photo?size=thumb`} alt={PAGE.photoAlt[lang]} loading="lazy" width="64" height="64" />
        )}
        <span className="complaint-text">
          <span className="complaint-number">{row.complaint_number}</span>
          <span className="complaint-line">{type} · {row.place}</span>
          <span className="complaint-meta">
            <span>{formatDate(row.created_at, lang)}</span>
            <StatusPill status={row.status} lang={lang} />
          </span>
          <span className="complaint-more">
            {PAGE.details[lang]}
            <svg aria-hidden="true" className={open ? "chevron open" : "chevron"} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
          </span>
        </span>
      </button>
      {open && (
        <div className="complaint-body">
          {row.hasPhoto && (
            <button type="button" className="photo-open" onClick={() => onZoom(row.complaint_number)}>
              <img className="photo-large" src={`/api/complaints/${row.complaint_number}/photo`} alt={PAGE.photoAlt[lang]} loading="lazy" />
            </button>
          )}
          <dl>
            {FIELDS.filter((field) => value(field) !== null && value(field) !== "").map((field) => (
              <div key={field}>
                <dt>{LABELS[field][lang]}</dt>
                <dd>
                  {field === "location_url" ? <a href={row.location_url} target="_blank" rel="noopener noreferrer">{row.location_url}</a> : value(field)}
                </dd>
              </div>
            ))}
          </dl>
          <div className="complaint-actions">
            <button type="button" onClick={() => onShare(row, "whatsapp")}>{UI.whatsapp[lang]}</button>
            <button type="button" onClick={() => onShare(row, "copy")}>{UI.copy[lang]}</button>
          </div>
          {note && <p className="complaint-note" role="status">{note}</p>}
        </div>
      )}
    </li>
  );
}

export default function ComplaintsScreen({ io }) {
  const { lang, complaints, loadComplaints, shareComplaint, setScreen, run } = io;
  const [openNumber, setOpenNumber] = useState(null);
  const [zoomed, setZoomed] = useState(null); // complaint number whose full photo is open in the overlay
  const [note, setNote] = useState({ number: null, text: "" });

  const share = async (row, how) => {
    const key = await shareComplaint(row, how);
    setNote({ number: row.complaint_number, text: t(key, lang) });
  };
  const report = () => {
    setScreen("home");
    run("report");
  };

  return (
    <section className="complaints">
      <div className="turn-top">
        <button type="button" className="home-btn" onClick={() => setScreen("home")}>
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5 M11 5l-7 7 7 7" /></svg>
          {TURN.back[lang]}
        </button>
      </div>
      <h1 className="screen-title">{PAGE.check[lang]}</h1>

      {complaints.state === "loading" && <p className="muted" role="status">{PAGE.loading[lang]}</p>}

      {complaints.state === "error" && (
        <div className="empty">
          <p role="alert">{PAGE.loadFailed[lang]}</p>
          <button type="button" onClick={loadComplaints}>{TURN.retry[lang]}</button>
        </div>
      )}

      {(complaints.state === "signed-out" || (complaints.state === "ready" && complaints.list.length === 0)) && (
        <div className="empty">
          <p>{PAGE.noComplaintsYet[lang]}</p>
          <button type="button" className="primary" onClick={report}>{PAGE.report[lang]}</button>
        </div>
      )}

      {complaints.state === "ready" && complaints.list.length > 0 && (
        <ul className="complaint-list">
          {complaints.list.map((row) => (
            <Row
              key={row.complaint_number}
              row={row}
              lang={lang}
              open={openNumber === row.complaint_number}
              onToggle={() => setOpenNumber(openNumber === row.complaint_number ? null : row.complaint_number)}
              onShare={share}
              onZoom={setZoomed}
              note={note.number === row.complaint_number ? note.text : ""}
            />
          ))}
        </ul>
      )}
      {zoomed && (
        <div className="sheet-wrap" onKeyDown={(event) => event.key === "Escape" && setZoomed(null)}>
          <div className="sheet-backdrop" onClick={() => setZoomed(null)} aria-hidden="true" />
          <div className="sheet lightbox" role="dialog" aria-modal="true" aria-label={PAGE.photoAlt[lang]}>
            <img src={`/api/complaints/${zoomed}/photo`} alt={PAGE.photoAlt[lang]} />
            <button type="button" autoFocus onClick={() => setZoomed(null)}>{SETTINGS.close[lang]}</button>
          </div>
        </div>
      )}
    </section>
  );
}
