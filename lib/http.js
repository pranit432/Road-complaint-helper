// Small helpers shared by the API routes.

import { cookies } from "next/headers";
import { SESSION_COOKIE, userForToken } from "./auth.js";
import { getDb } from "./db.js";

export const json = (body, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

// Only JSON bodies of a sensible size are accepted. A route that takes a photo passes a larger limit.
export async function readJson(request, maxLength = 10_000) {
  if (!request.headers.get("content-type")?.includes("application/json")) return null;
  try {
    const text = await request.text();
    return text.length <= maxLength ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

export async function sessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export async function currentUser() {
  return userForToken(getDb(), await sessionToken());
}
