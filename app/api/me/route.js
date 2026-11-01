import { currentUser, publicUser } from "../../../lib/auth/current-user.js";
import { googleConfigured } from "../../../lib/auth/google.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ user: publicUser(await currentUser()), google: googleConfigured() });
}
