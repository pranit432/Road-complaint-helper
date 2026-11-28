import { cookies } from "next/headers";
import { SESSION_COOKIE, SESSION_DAYS, authenticate, createSessionToken, endSession, maskPhone } from "../../../lib/auth.js";
import { getDb } from "../../../lib/db.js";
import { currentUser, json, readJson, sessionToken } from "../../../lib/http.js";
import { clientIp } from "../../../lib/ratelimit.js";

export const dynamic = "force-dynamic";
const STATUS = { invalid: 400, wrong_pin: 401, locked: 423, rate: 429 };

export async function POST(request) {
  const body = await readJson(request);
  const db = getDb();
  const result = authenticate(db, { phone: body?.phone, pin: body?.pin }, clientIp(request));
  if (!result.ok) return json(result, STATUS[result.reason] ?? 400);

  const secure = new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
  (await cookies()).set(SESSION_COOKIE, createSessionToken(db, result.userId), {
    httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return json({ ok: true, created: result.created });
}

export async function GET() {
  const user = await currentUser();
  return json({ user: user ? { phone: maskPhone(user.phone) } : null });
}

export async function DELETE() {
  endSession(getDb(), await sessionToken());
  (await cookies()).delete(SESSION_COOKIE);
  return json({ ok: true });
}
