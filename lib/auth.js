// Phone number + 4-digit PIN. Phone numbers are not verified.

import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { allow } from "./ratelimit.js";

export const SESSION_COOKIE = "rch_session";
export const SESSION_DAYS = 7;
const MAX_WRONG = 5;
const LOCK_MINUTES = [10, 60, 24 * 60]; // each further lock lasts longer
const HOUR = 60 * 60 * 1000;

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

export function authenticate(db, { phone, pin }, ip, now = new Date()) {
  if (!/^\d{10}$/.test(phone ?? "") || !/^\d{4}$/.test(pin ?? "")) return { ok: false, reason: "invalid" };
  if (!allow(`auth:${ip}`, 20, HOUR / 4, now.getTime()) || !allow("auth:all", 300, HOUR / 4, now.getTime())) {
    return { ok: false, reason: "rate" };
  }

  const user = db.prepare("SELECT * FROM users WHERE phone = ?").get(phone);
  if (!user) {
    const time = now.getTime();
    if (!allow(`signup:${ip}`, 3, HOUR, time) || !allow("signup:all", 100, HOUR, time)) return { ok: false, reason: "rate" };
    const { lastInsertRowid } = db.prepare("INSERT INTO users (phone, pin_hash) VALUES (?, ?)").run(phone, bcrypt.hashSync(pin, 10));
    return { ok: true, created: true, userId: Number(lastInsertRowid) };
  }

  if (user.locked_until && new Date(user.locked_until) > now) {
    return { ok: false, reason: "locked", minutes: Math.ceil((new Date(user.locked_until) - now) / 60000) };
  }

  if (!bcrypt.compareSync(pin, user.pin_hash)) {
    const wrong = user.failed_attempts + 1;
    if (wrong >= MAX_WRONG) {
      const minutes = LOCK_MINUTES[Math.min(user.lock_count, LOCK_MINUTES.length - 1)];
      db.prepare("UPDATE users SET failed_attempts = 0, lock_count = lock_count + 1, locked_until = ? WHERE id = ?")
        .run(new Date(now.getTime() + minutes * 60000).toISOString(), user.id);
      return { ok: false, reason: "locked", minutes };
    }
    db.prepare("UPDATE users SET failed_attempts = ? WHERE id = ?").run(wrong, user.id);
    return { ok: false, reason: "wrong_pin", triesLeft: MAX_WRONG - wrong };
  }

  db.prepare("UPDATE users SET failed_attempts = 0, lock_count = 0, locked_until = NULL WHERE id = ?").run(user.id);
  return { ok: true, created: false, userId: user.id };
}

// Only a hash of the session token is stored.
export function createSessionToken(db, userId, now = new Date()) {
  const token = crypto.randomBytes(32).toString("hex");
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now.toISOString());
  db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)")
    .run(hashToken(token), userId, new Date(now.getTime() + SESSION_DAYS * 24 * HOUR).toISOString());
  return token;
}

export function userForToken(db, token, now = new Date()) {
  if (!token) return null;
  return db.prepare(`SELECT users.id, users.phone FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.token = ? AND sessions.expires_at > ?`).get(hashToken(token), now.toISOString()) ?? null;
}

export function endSession(db, token) {
  if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(hashToken(token));
}

export const maskPhone = (phone) => `******${phone.slice(-4)}`;
