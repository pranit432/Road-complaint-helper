import { mapAreas } from "../../../lib/complaints.js";
import { getDb } from "../../../lib/db.js";
import { json } from "../../../lib/http.js";
import { allow, clientIp } from "../../../lib/ratelimit.js";

export const dynamic = "force-dynamic";

// Public. Returns only rounded places, problem types and counts.
export async function GET(request) {
  if (!allow(`map:${clientIp(request)}`, 30, 60_000) || !allow("map:all", 600, 60_000)) return json({ error: "rate" }, 429);
  return json({ areas: mapAreas(getDb()) });
}
