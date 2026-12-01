import { suggestType } from "../../../lib/ai-extract.js";
import { json, readJson } from "../../../lib/http.js";
import { MAX_PHOTO_BYTES, validatePhoto } from "../../../lib/photo.js";
import { allow, clientIp } from "../../../lib/ratelimit.js";

export const dynamic = "force-dynamic";
const MINUTE = 60_000;

// Looks at a photo and suggests a problem type. The photo is not saved here.
export async function POST(request) {
  const ip = clientIp(request);
  if (!allow(`photo-type:${ip}`, 10, MINUTE) || !allow("photo-type:all", 60, MINUTE)) return json({ error: "rate" }, 429);
  const body = await readJson(request, Math.ceil((MAX_PHOTO_BYTES * 4) / 3) + 1000);
  if (!validatePhoto(body?.image).ok) return json({ error: "invalid" }, 400);
  return json(await suggestType(body.image, {
    env: process.env,
    withinLimit: () => allow(`ai:${ip}`, 10, MINUTE) && allow("ai:all", 60, MINUTE),
  }));
}
