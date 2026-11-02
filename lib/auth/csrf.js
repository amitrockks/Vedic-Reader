// State-changing requests must come from our own pages. Browsers always send Origin on cross-site POSTs.
export function sameOrigin(request, env = process.env) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const allowed = new Set([new URL(request.url).origin]);
  for (const u of [env.APP_URL, env.RENDER_EXTERNAL_URL]) if (u) allowed.add(new URL(u).origin);
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (host) for (const proto of ["http", "https"]) allowed.add(`${proto}://${host}`);
  return allowed.has(origin);
}
