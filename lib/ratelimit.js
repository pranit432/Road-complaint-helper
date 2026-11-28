// Simple in-memory limits. They reset when the server restarts and assume one server.

const hits = new Map();

export function allow(key, limit, windowMs, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((time) => now - time < windowMs);
  const ok = recent.length < limit;
  if (ok) recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [name, times] of hits) if (now - times.at(-1) > 60 * 60 * 1000) hits.delete(name);
  }
  return ok;
}

export const resetLimits = () => hits.clear();

// Forwarding headers come from the host's proxy. Without a proxy a client can fake them,
// so important limits also have a total cap that does not depend on the address.
export function clientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return request.headers.get("x-real-ip") || forwarded || "unknown";
}
