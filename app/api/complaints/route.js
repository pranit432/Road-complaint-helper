import { listComplaints, saveComplaint, softDeleteAll, validateComplaint } from "../../../lib/complaints.js";
import { getDb } from "../../../lib/db.js";
import { currentUser, json, readJson } from "../../../lib/http.js";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  if (!user) return json({ error: "auth" }, 401);
  return json({ complaints: listComplaints(getDb(), user.id) });
}

export async function POST(request) {
  const user = await currentUser();
  if (!user) return json({ ok: false, reason: "auth" }, 401);
  const data = validateComplaint(await readJson(request));
  if (!data) return json({ ok: false, reason: "invalid" }, 400);
  const number = saveComplaint(getDb(), user.id, data);
  return number ? json({ ok: true, number }, 201) : json({ ok: false, reason: "limit" }, 429);
}

export async function DELETE() {
  const user = await currentUser();
  if (!user) return json({ error: "auth" }, 401);
  return json({ ok: true, removed: softDeleteAll(getDb(), user.id) });
}
