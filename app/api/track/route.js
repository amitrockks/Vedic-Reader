import { sameOrigin } from "../../../lib/auth/csrf.js";
import { clientIp } from "../../../lib/auth/current-user.js";
import { getStore } from "../../../lib/store/file-store.js";
import { record } from "../../../lib/analytics.js";

export const runtime = "nodejs";

// Counts one page view for the funnel. It never stores who you are, and it never fails loudly: tracking must not break the page.
export async function POST(request) {
  if (!sameOrigin(request)) return new Response(null, { status: 204 });
  try {
    const b = await request.json().catch(() => ({}));
    await record(getStore(), { event: String(b.event ?? ""), src: String(b.src ?? ""), ip: clientIp(request) });
  } catch (e) {
    console.error("track", e);
  }
  return new Response(null, { status: 204 });
}
