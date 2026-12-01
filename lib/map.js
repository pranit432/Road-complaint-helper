// Problem map maths and privacy rules. Used by the server and the browser.

// Three decimal places is a grid of roughly 100 metres. The browser rounds before sending,
// and the server rounds again, so an exact position is never stored for the map.
export const roundCoord = (value) => Math.round(value * 1000) / 1000;

// Returns { lat, lng } rounded, or null for anything that is not a real position.
export function mapPoint(input) {
  const { lat, lng } = input ?? {};
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) return null;
  return { lat: roundCoord(lat), lng: roundCoord(lng) };
}

// Totals for the summary line: all reports, and the most common type.
export function summarise(areas) {
  const byType = new Map();
  for (const area of areas) {
    for (const { type, count } of area.types) byType.set(type, (byType.get(type) ?? 0) + count);
  }
  const total = areas.reduce((sum, area) => sum + area.total, 0);
  const top = [...byType].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { total, areas: areas.length, top };
}

// ---------- Web Mercator, the layout used by map tiles ----------

export const TILE = 256;
export const MIN_ZOOM = 3;
export const MAX_ZOOM = 18;

export function project(lat, lng, zoom) {
  const size = TILE * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * size, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size };
}

export function unproject(x, y, zoom) {
  const size = TILE * 2 ** zoom;
  const n = Math.PI * (1 - (2 * y) / size);
  return { lat: (Math.atan(Math.sinh(n)) * 180) / Math.PI, lng: (x / size) * 360 - 180 };
}

const INDIA = { lat: 22.5, lng: 79, zoom: 4 };

// The closest view that still shows every area.
export function fitView(areas, width, height) {
  if (!areas.length) return INDIA;
  const lats = areas.map((a) => a.lat);
  const lngs = areas.map((a) => a.lng);
  const [north, south, east, west] = [Math.max(...lats), Math.min(...lats), Math.max(...lngs), Math.min(...lngs)];
  let zoom = 15;
  for (; zoom > MIN_ZOOM; zoom -= 1) {
    const topLeft = project(north, west, zoom);
    const bottomRight = project(south, east, zoom);
    if (bottomRight.x - topLeft.x <= width - 64 && bottomRight.y - topLeft.y <= height - 64) break;
  }
  const middle = {
    x: (project(north, west, zoom).x + project(south, east, zoom).x) / 2,
    y: (project(north, west, zoom).y + project(south, east, zoom).y) / 2,
  };
  return { ...unproject(middle.x, middle.y, zoom), zoom };
}
