import { aiConfig } from "../../../lib/ai-extract.js";
import { json } from "../../../lib/http.js";

export const dynamic = "force-dynamic";

// Says only whether a key is set. It never returns the key.
export function GET() {
  return json({ aiEnabled: aiConfig(process.env) !== null });
}
