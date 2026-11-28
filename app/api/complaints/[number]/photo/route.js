import { getPhoto } from "../../../../../lib/complaints.js";
import { getDb } from "../../../../../lib/db.js";
import { currentUser } from "../../../../../lib/http.js";

export const dynamic = "force-dynamic";
const FORMAT = /^RC-\d{4}-\d{4}$/;
const notFound = () => new Response(null, { status: 404, headers: { "cache-control": "no-store" } });

// Only the signed-in owner can see a photo. Everyone else gets the same 404, so nothing reveals that it exists.
export async function GET(request, { params }) {
  const user = await currentUser();
  const { number } = await params;
  if (!user || !FORMAT.test(number)) return notFound();
  const size = new URL(request.url).searchParams.get("size") === "thumb" ? "thumb" : "full";
  const photo = getPhoto(getDb(), user.id, number, size);
  if (!photo) return notFound();
  return new Response(photo, {
    headers: { "content-type": "image/jpeg", "cache-control": "private, no-store", "x-content-type-options": "nosniff" },
  });
}
