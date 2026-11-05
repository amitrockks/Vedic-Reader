import { currentUser } from "../../../../lib/auth/current-user.js";
import { isAdmin } from "../../../../lib/auth/admin.js";
import { getStore } from "../../../../lib/store/file-store.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Only the addresses in ADMIN_EMAILS get anything. Everyone else gets the same "Not found" as a page that does not exist.
export async function GET() {
  const user = await currentUser();
  if (!isAdmin(user)) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(await getStore().adminOverview({ limit: 100 }), { headers: { "Cache-Control": "no-store" } });
}
