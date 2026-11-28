import { lookupComplaint, updateStatus } from "../../../../lib/complaints.js";
import { getDb } from "../../../../lib/db.js";
import { currentUser, json, readJson } from "../../../../lib/http.js";
import { allow, clientIp } from "../../../../lib/ratelimit.js";

export const dynamic = "force-dynamic";
const MINUTE = 60_000;
const FORMAT = /^RC-\d{4}-\d{4}$/;

export async function GET(request, { params }) {
  // Limited so that numbers cannot be guessed quickly.
  if (!allow(`lookup:${clientIp(request)}`, 10, MINUTE) || !allow("lookup:all", 200, MINUTE)) return json({ error: "rate" }, 429);
  const { number } = await params;
  const found = FORMAT.test(number) ? lookupComplaint(getDb(), number) : null;
  return found ? json(found) : json({ error: "not_found" }, 404);
}

export async function PATCH(request, { params }) {
  const user = await currentUser();
  if (!user) return json({ error: "auth" }, 401);
  const { number } = await params;
  const body = await readJson(request);
  const result = updateStatus(getDb(), user.id, number, body?.action);
  if (result.ok) return json(result);
  return json(result, result.reason === "not_found" ? 404 : 400);
}
