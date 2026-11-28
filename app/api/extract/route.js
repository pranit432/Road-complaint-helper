import { extract } from "../../../lib/gemini.js";
import { json, readJson } from "../../../lib/http.js";
import { ISSUE_KEYS } from "../../../lib/issues.js";
import { allow, clientIp } from "../../../lib/ratelimit.js";

export const dynamic = "force-dynamic";
const MINUTE = 60_000;

export async function POST(request) {
  const body = await readJson(request);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text || text.length > 1000 || !["hi", "en"].includes(body.language) || !ISSUE_KEYS.includes(body.issueType)) {
    return json({ error: "invalid" }, 400);
  }
  if (!allow(`extract:${clientIp(request)}`, 60, MINUTE)) return json({ error: "rate" }, 429);

  // ?mode=rules on the page forces built-in extraction.
  const forceRules = body.forceRules === true;
  const result = await extract(
    { text, language: body.language, issueType: body.issueType },
    {
      apiKey: forceRules ? "" : process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL,
      withinLimit: () => allow(`ai:${clientIp(request)}`, 10, MINUTE) && allow("ai:all", 60, MINUTE),
    },
  );
  return json(result);
}
