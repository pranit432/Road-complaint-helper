import { json } from "../../../lib/http.js";

export const dynamic = "force-dynamic";

// Says only whether a key is set. It never returns the key.
export function GET() {
  return json({ aiEnabled: Boolean(process.env.GEMINI_API_KEY) });
}
