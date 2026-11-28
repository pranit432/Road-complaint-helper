"use client";

// Home card: the most recent complaint, with a link to all of them. Not shown when there is none.

import { getIssue } from "../lib/issues.js";
import { PAGE } from "../lib/strings.js";
import { StatusPill, formatDate } from "./ComplaintsScreen.js";

export default function LatestCard({ io }) {
  const { complaints, lang, setScreen } = io;
  if (complaints.state !== "ready" || complaints.list.length === 0) return null;
  const latest = complaints.list[0];
  return (
    <section className="latest" aria-label={PAGE.latestTitle[lang]}>
      <p className="latest-title">{PAGE.latestTitle[lang]}</p>
      <p className="latest-number">{latest.complaint_number}</p>
      <p className="latest-line">{getIssue(latest.issue_type).name[lang]} · {latest.place}</p>
      <div className="latest-meta">
        <span>{formatDate(latest.created_at, lang)}</span>
        <StatusPill status={latest.status} lang={lang} />
      </div>
      <button type="button" className="see-all" onClick={() => setScreen("complaints")}>{PAGE.seeAll[lang]}</button>
    </section>
  );
}
