// Saving, listing and status rules for complaints.

import crypto from "node:crypto";
import { ISSUE_KEYS } from "./issues.js";
import { mapPoint } from "./map.js";
import { decryptBytes, decryptText, encryptBytes, encryptText } from "./field-crypto.js";

// The person's own words and places. Type, status, dates and the rounded map position stay readable.
const PRIVATE_TEXT = ["problem", "city", "place", "landmark", "duration", "location_url"];

export const DAILY_LIMIT = 5;
const MODES = ["rules", "ai", "rules-fallback"];
const IST = "'+5 hours', '+30 minutes'";

const clean = (value, max) => (typeof value === "string" && value.trim() && value.trim().length <= max ? value.trim() : null);
const tooLong = (value, max) => typeof value === "string" && value.trim().length > max;

// Returns the checked fields, or null if anything is invalid.
export function validateComplaint(input) {
  if (!input || typeof input !== "object") return null;
  const point = mapPoint(input.map);
  const data = {
    map_lat: point?.lat ?? null,
    map_lng: point?.lng ?? null,
    issue_type: ISSUE_KEYS.includes(input.issue_type) ? input.issue_type : null,
    language: ["hi", "en"].includes(input.language) ? input.language : null,
    problem: clean(input.problem, 1000),
    city: clean(input.city, 200),
    place: clean(input.place, 200),
    landmark: clean(input.landmark, 200),
    duration: clean(input.duration, 200),
    location_url: clean(input.location_url, 200),
    danger: typeof input.danger === "boolean" ? Number(input.danger) : null,
    extraction_mode: MODES.includes(input.extraction_mode) ? input.extraction_mode : "rules",
  };
  const required = ["issue_type", "language", "problem", "city", "place", "danger"];
  if (required.some((field) => data[field] === null)) return null;
  if (tooLong(input.landmark, 200) || tooLong(input.duration, 200)) return null;
  if (data.location_url && !/^https:\/\/maps\.google\.com\/\?q=-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(data.location_url)) return null;
  return data;
}

const newNumber = () => {
  const digits = String(crypto.randomInt(0, 100_000_000)).padStart(8, "0");
  return `RC-${digits.slice(0, 4)}-${digits.slice(4)}`;
};

// `photo` and `thumb` are an optional pair of already validated JPEGs (Buffers).
export function saveComplaint(db, userId, data, photo = null, thumb = null) {
  const insert = db.transaction(() => {
    // Deleted complaints still count, so deleting cannot reset the limit. A day is an Indian calendar day.
    const { total } = db.prepare(`SELECT COUNT(*) AS total FROM complaints
      WHERE user_id = ? AND date(created_at, ${IST}) = date('now', ${IST})`).get(userId);
    if (total >= DAILY_LIMIT) return null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const number = newNumber();
      if (db.prepare("SELECT 1 FROM complaints WHERE complaint_number = ?").get(number)) continue;
      db.prepare(`INSERT INTO complaints (complaint_number, user_id, issue_type, language, problem, city, place,
        landmark, duration, location_url, danger, extraction_mode, photo, photo_mime, photo_thumb, map_lat, map_lng) VALUES (@number, @userId, @issue_type, @language,
        @problem, @city, @place, @landmark, @duration, @location_url, @danger, @extraction_mode, @photo, @photo_mime, @photo_thumb, @map_lat, @map_lng)`)
        .run({
          ...data,
          ...Object.fromEntries(PRIVATE_TEXT.map((field) => [field, encryptText(data[field], field)])),
          number, userId, photo_mime: photo ? "image/jpeg" : null,
          photo: encryptBytes(photo, "photo"),
          photo_thumb: photo ? encryptBytes(thumb, "photo_thumb") : null,
        });
      return number;
    }
    throw new Error("Could not create a unique complaint number");
  });
  return insert.immediate();
}

// List responses never carry the image itself, only whether there is one.
export function listComplaints(db, userId) {
  return db.prepare(`SELECT complaint_number, issue_type, language, problem, city, place, landmark, duration,
    location_url, danger, status, created_at, photo IS NOT NULL AS has_photo FROM complaints
    WHERE user_id = ? AND deleted_at IS NULL ORDER BY id DESC`).all(userId)
    .map(({ has_photo: hasPhoto, ...row }) => ({
      ...row,
      ...Object.fromEntries(PRIVATE_TEXT.map((field) => [field, decryptText(row[field], field)])),
      hasPhoto: Boolean(hasPhoto),
    }));
}

// Deleting also removes the image itself, not just the row from view.
export function softDeleteAll(db, userId) {
  return db.prepare(`UPDATE complaints SET deleted_at = CURRENT_TIMESTAMP, photo = NULL, photo_mime = NULL, photo_thumb = NULL,
    map_lat = NULL, map_lng = NULL
    WHERE user_id = ? AND deleted_at IS NULL`).run(userId).changes;
}

// The photo (or its thumbnail), only for the owner of a complaint that is not deleted. Otherwise null.
// Complaints saved before thumbnails existed have none, so the thumbnail request falls back to the full photo.
export function getPhoto(db, userId, number, size = "full") {
  if (!userId) return null;
  const row = db.prepare(`SELECT photo, photo_thumb FROM complaints WHERE complaint_number = ? AND user_id = ?
    AND deleted_at IS NULL AND photo IS NOT NULL`).get(number, userId);
  if (!row) return null;
  return size === "thumb" && row.photo_thumb ? decryptBytes(row.photo_thumb, "photo_thumb") : decryptBytes(row.photo, "photo");
}

// What anyone may see on the problem map: a rounded position, problem types and counts. Nothing else.
// One account counts once per type in one spot, so a single person cannot make a hotspot.
export function mapAreas(db, limit = 500) {
  const rows = db.prepare(`SELECT map_lat AS lat, map_lng AS lng, issue_type AS type, COUNT(DISTINCT user_id) AS count
    FROM complaints WHERE deleted_at IS NULL AND map_lat IS NOT NULL AND map_lng IS NOT NULL
    GROUP BY map_lat, map_lng, issue_type ORDER BY count DESC`).all();
  const areas = new Map();
  for (const { lat, lng, type, count } of rows) {
    const key = `${lat},${lng}`;
    const area = areas.get(key) ?? { lat, lng, total: 0, types: [] };
    area.total += count;
    area.types.push({ type, count });
    areas.set(key, area);
  }
  return [...areas.values()].sort((a, b) => b.total - a.total).slice(0, limit);
}

const formatDate = (date) =>
  date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

// Lookup without signing in shows only the type, status and date.
export function lookupComplaint(db, number) {
  const row = db.prepare("SELECT issue_type, status, created_at FROM complaints WHERE complaint_number = ? AND deleted_at IS NULL").get(number);
  if (!row) return null;
  return { issue_type: row.issue_type, status: row.status, date: formatDate(new Date(`${row.created_at.replace(" ", "T")}Z`)) };
}

// The browser asks for an action; only the server writes status text.
export function updateStatus(db, userId, number, action, now = new Date()) {
  const row = db.prepare("SELECT * FROM complaints WHERE complaint_number = ? AND user_id = ? AND deleted_at IS NULL").get(number, userId);
  if (!row) return { ok: false, reason: "not_found" };
  if (action === "opened") {
    if (!row.sent_confirmed_at) {
      db.prepare("UPDATE complaints SET status = ?, shared_at = ? WHERE id = ?")
        .run(`Opened in WhatsApp on ${formatDate(now)}`, now.toISOString(), row.id);
    }
  } else if (action === "sent") {
    if (!row.shared_at) return { ok: false, reason: "not_opened" };
    if (!row.sent_confirmed_at) {
      db.prepare("UPDATE complaints SET status = ?, sent_confirmed_at = ? WHERE id = ?")
        .run(`Sent by you on ${formatDate(now)}`, now.toISOString(), row.id);
    }
  } else return { ok: false, reason: "invalid" };
  return { ok: true, status: db.prepare("SELECT status FROM complaints WHERE id = ?").get(row.id).status };
}
