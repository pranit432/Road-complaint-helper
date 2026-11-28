// Saving, listing and status rules for complaints.

import crypto from "node:crypto";
import { ISSUE_KEYS } from "./issues.js";

export const DAILY_LIMIT = 5;
const MODES = ["rules", "ai", "rules-fallback"];
const IST = "'+5 hours', '+30 minutes'";

const clean = (value, max) => (typeof value === "string" && value.trim() && value.trim().length <= max ? value.trim() : null);
const tooLong = (value, max) => typeof value === "string" && value.trim().length > max;

// Returns the checked fields, or null if anything is invalid.
export function validateComplaint(input) {
  if (!input || typeof input !== "object") return null;
  const data = {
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

export function saveComplaint(db, userId, data) {
  const insert = db.transaction(() => {
    // Deleted complaints still count, so deleting cannot reset the limit. A day is an Indian calendar day.
    const { total } = db.prepare(`SELECT COUNT(*) AS total FROM complaints
      WHERE user_id = ? AND date(created_at, ${IST}) = date('now', ${IST})`).get(userId);
    if (total >= DAILY_LIMIT) return null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const number = newNumber();
      if (db.prepare("SELECT 1 FROM complaints WHERE complaint_number = ?").get(number)) continue;
      db.prepare(`INSERT INTO complaints (complaint_number, user_id, issue_type, language, problem, city, place,
        landmark, duration, location_url, danger, extraction_mode) VALUES (@number, @userId, @issue_type, @language,
        @problem, @city, @place, @landmark, @duration, @location_url, @danger, @extraction_mode)`)
        .run({ ...data, number, userId });
      return number;
    }
    throw new Error("Could not create a unique complaint number");
  });
  return insert.immediate();
}

export function listComplaints(db, userId) {
  return db.prepare(`SELECT complaint_number, issue_type, language, problem, city, place, landmark, duration,
    location_url, danger, status, created_at FROM complaints
    WHERE user_id = ? AND deleted_at IS NULL ORDER BY id DESC`).all(userId);
}

export function softDeleteAll(db, userId) {
  return db.prepare("UPDATE complaints SET deleted_at = CURRENT_TIMESTAMP WHERE user_id = ? AND deleted_at IS NULL").run(userId).changes;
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
