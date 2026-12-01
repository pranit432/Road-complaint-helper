import { listComplaints, saveComplaint, softDeleteAll, validateComplaint } from "../../../lib/complaints.js";
import { getDb } from "../../../lib/db.js";
import { validatePhoto, validateThumb } from "../../../lib/photo.js";
import { currentUser, json, readJson } from "../../../lib/http.js";
import { allow, clientIp } from "../../../lib/ratelimit.js";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  if (!user) return json({ error: "auth" }, 401);
  return json({ complaints: listComplaints(getDb(), user.id) });
}

export async function POST(request) {
  const user = await currentUser();
  if (!user) return json({ ok: false, reason: "auth" }, 401);
  // Room for one photo of up to 1 MB as base64. A bigger one gets a specific "too big" reason from validatePhoto.
  const body = await readJson(request, 4_000_000);
  const data = validateComplaint(body);
  if (!data) return json({ ok: false, reason: "invalid" }, 400);
  let photo = null;
  let thumb = null;
  if (body.photo !== undefined && body.photo !== null) {
    // A photo always comes with its thumbnail. Both must be valid, or the request is rejected.
    const checked = validatePhoto(body.photo);
    if (!checked.ok) return json({ ok: false, reason: checked.reason }, 400);
    const checkedThumb = validateThumb(body.photoThumb);
    if (!checkedThumb.ok) return json({ ok: false, reason: checkedThumb.reason }, 400);
    photo = checked.bytes;
    thumb = checkedThumb.bytes;
  } else if (body.photoThumb !== undefined && body.photoThumb !== null) {
    return json({ ok: false, reason: "photo_empty" }, 400);
  }
  // Slows down making fake hotspots with several accounts. It cannot stop it: accounts are not verified.
  const day = 24 * 60 * 60 * 1000;
  let mapSkipped = false;
  if (data.map_lat !== null && !(allow(`mapadd:${clientIp(request)}`, 5, day) && allow("mapadd:all", 200, day))) {
    data.map_lat = null;
    data.map_lng = null;
    mapSkipped = true;
  }
  const number = saveComplaint(getDb(), user.id, data, photo, thumb);
  return number ? json({ ok: true, number, mapSkipped }, 201) : json({ ok: false, reason: "limit" }, 429);
}

export async function DELETE() {
  const user = await currentUser();
  if (!user) return json({ error: "auth" }, 401);
  return json({ ok: true, removed: softDeleteAll(getDb(), user.id) });
}
