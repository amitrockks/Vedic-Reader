import { currentUser } from "../../../../lib/auth/current-user.js";
import { isAdmin } from "../../../../lib/auth/admin.js";
import { getStore } from "../../../../lib/store/file-store.js";
import { funnel } from "../../../../lib/analytics.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Only the addresses in ADMIN_EMAILS get anything. Everyone else gets the same "Not found" as a page that does not exist.
export async function GET() {
  const user = await currentUser();
  if (!isAdmin(user)) return Response.json({ error: "Not found" }, { status: 404 });
  const store = getStore();
  const [overview, d7, d30] = await Promise.all([store.adminOverview({ limit: 100 }), funnel(store, 7), funnel(store, 30)]);
  return Response.json({ ...overview, funnel: { d7, d30 } }, { headers: { "Cache-Control": "no-store" } });
}
