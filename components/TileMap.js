"use client";

// A small slippy map: OpenStreetMap tiles, drag to move, buttons to zoom, numbered markers.

import { useEffect, useRef, useState } from "react";
import { MAX_ZOOM, MIN_ZOOM, TILE, project, unproject } from "../lib/map.js";

const tileUrl = (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;

export default function TileMap({ view, onView, markers, height, labels }) {
  const box = useRef(null);
  const drag = useRef(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const centre = project(view.lat, view.lng, view.zoom);
  const left = centre.x - width / 2;
  const top = centre.y - height / 2;
  const across = 2 ** view.zoom;

  const tiles = [];
  if (width) {
    for (let x = Math.floor(left / TILE); x <= Math.floor((left + width) / TILE); x += 1) {
      for (let y = Math.floor(top / TILE); y <= Math.floor((top + height) / TILE); y += 1) {
        if (y < 0 || y >= across) continue;
        const wrapped = ((x % across) + across) % across;
        tiles.push({ key: `${view.zoom}/${x}/${y}`, src: tileUrl(view.zoom, wrapped, y), x: x * TILE - left, y: y * TILE - top });
      }
    }
  }

  const zoomBy = (step) => onView({ ...view, zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom + step)) });
  const stop = () => { drag.current = null; };

  return (
    <div
      ref={box}
      className="tilemap"
      style={{ height }}
      role="group"
      aria-label={labels.map}
      onPointerDown={(event) => {
        if (event.target.closest("button, a")) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, centre };
      }}
      onPointerMove={(event) => {
        const from = drag.current;
        if (!from) return;
        const next = unproject(from.centre.x - (event.clientX - from.x), from.centre.y - (event.clientY - from.y), view.zoom);
        onView({ ...next, zoom: view.zoom });
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
    >
      {tiles.map((tile) => (
        <img key={tile.key} referrerPolicy="strict-origin-when-cross-origin" src={tile.src} alt="" draggable="false" width={TILE} height={TILE} style={{ left: tile.x, top: tile.y }} />
      ))}
      {width > 0 && markers.map((marker) => {
        const at = project(marker.lat, marker.lng, view.zoom);
        return (
          <button
            type="button"
            key={`${marker.lat},${marker.lng}`}
            className={marker.active ? "marker active" : "marker"}
            style={{ left: at.x - left, top: at.y - top }}
            aria-label={marker.label}
            title={marker.label}
            onClick={marker.onSelect}
          >
            {marker.count}
          </button>
        );
      })}
      <div className="map-zoom">
        <button type="button" aria-label={labels.zoomIn} onClick={() => zoomBy(1)}>+</button>
        <button type="button" aria-label={labels.zoomOut} onClick={() => zoomBy(-1)}>−</button>
      </div>
      {/* Attribution is required by OpenStreetMap. */}
      <a className="map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
    </div>
  );
}
