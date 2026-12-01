"use client";

// The public problem map: where people chose to show reports, and what kind. No personal details.

import { useCallback, useEffect, useRef, useState } from "react";
import TileMap from "./TileMap.js";
import { getIssue } from "../lib/issues.js";
import { fitView, summarise } from "../lib/map.js";
import { cancelSpeech, speak } from "../lib/speech.js";
import { PAGE, TURN } from "../lib/strings.js";

export const MAP_HEIGHT = 340;

// Made-up points for demos, shown only with ?sample=map and always under a "sample data" banner.
// They are never saved to the database.
const area = (lat, lng, ...types) => ({ lat, lng, types: types.map(([type, count]) => ({ type, count })), total: types.reduce((sum, t) => sum + t[1], 0) });
const SAMPLE = [
  area(18.52, 73.856, ["pothole", 4], ["streetlight", 1]),
  area(18.531, 73.844, ["garbage", 3]),
  area(18.508, 73.871, ["waterlogging", 2], ["drain", 1]),
  area(18.516, 73.838, ["pothole", 1]),
];

export default function ProblemMap({ io }) {
  const { lang, setScreen } = io;
  const [data, setData] = useState({ state: "loading", areas: [], sample: false });
  const [view, setView] = useState(null);
  const [selected, setSelected] = useState(0);
  const frame = useRef(null);
  const text = (key) => PAGE[key][lang];

  const load = useCallback(async () => {
    setData({ state: "loading", areas: [], sample: false });
    const sample = new URLSearchParams(window.location.search).get("sample") === "map";
    try {
      let areas = SAMPLE;
      if (!sample) {
        const response = await fetch("/api/map", { signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Error(`Map request failed: ${response.status}`);
        areas = (await response.json()).areas;
      }
      const sorted = [...areas].sort((a, b) => b.total - a.total);
      setView(fitView(sorted, frame.current?.clientWidth || 320, MAP_HEIGHT));
      setSelected(0);
      setData({ state: "ready", areas: sorted, sample });
    } catch {
      setData({ state: "error", areas: [], sample });
    }
  }, []);

  useEffect(() => {
    load();
    return cancelSpeech;
  }, [load]);

  const { total, areas: count, top } = summarise(data.areas);
  const summary = data.areas.length
    ? text("mapSummary").replace("{total}", total).replace("{areas}", count).replace("{type}", getIssue(top).name[lang])
    : text("mapEmpty");
  const describe = (item) => item.types.map(({ type, count: n }) => `${getIssue(type).name[lang]} (${n})`).join(", ");

  const show = (index) => {
    setSelected(index);
    const item = data.areas[index];
    setView((current) => ({ lat: item.lat, lng: item.lng, zoom: Math.max(current.zoom, 15) }));
  };

  return (
    <section className="complaints map-screen" ref={frame}>
      <div className="turn-top">
        <button type="button" className="home-btn" onClick={() => setScreen("home")}>
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5 M11 5l-7 7 7 7" /></svg>
          {TURN.back[lang]}
        </button>
      </div>
      <h1 className="screen-title">{text("map")}</h1>
      {data.sample && <p className="banner">{text("mapSample")}</p>}
      <p className="muted map-about">{text("mapAbout")}</p>

      {data.state === "loading" && <p className="muted" role="status">{text("loading")}</p>}
      {data.state === "error" && (
        <div className="empty">
          <p role="alert">{text("loadFailed")}</p>
          <button type="button" onClick={load}>{TURN.retry[lang]}</button>
        </div>
      )}

      {data.state === "ready" && (
        <>
          <p className="map-summary" role="status">{summary}</p>
          <button type="button" onClick={() => speak(summary, lang)}>🔊 {text("mapHear")}</button>
        </>
      )}

      {data.state === "ready" && data.areas.length > 0 && view && (
        <>
          <TileMap
            view={view}
            onView={setView}
            height={MAP_HEIGHT}
            labels={{ zoomIn: text("mapZoomIn"), zoomOut: text("mapZoomOut"), map: text("map") }}
            markers={data.areas.map((item, index) => ({
              lat: item.lat, lng: item.lng, count: item.total, active: index === selected,
              label: describe(item), onSelect: () => setSelected(index),
            }))}
          />
          <h2 className="map-heading">{text("mapAreas")}</h2>
          <ul className="complaint-list">
            {data.areas.slice(0, 10).map((item, index) => (
              <li key={`${item.lat},${item.lng}`}>
                <button type="button" className="map-area" aria-pressed={index === selected} onClick={() => show(index)}>
                  <span className="map-count">{item.total}</span>
                  <span>
                    <span className="complaint-number">{text("mapArea").replace("{n}", index + 1)}</span>
                    <span className="complaint-line">{describe(item)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
