import { currentUser, publicUser } from "../../../lib/auth/current-user.js";
import { isAdmin } from "../../../lib/auth/admin.js";
import { emailSignInOn } from "../../../lib/auth/email.js";
import { googleConfigured } from "../../../lib/auth/google.js";
import { loginRequired, partsAtOnce, paywallOn, previewParts, teaserOn } from "../../../lib/billing/gate.js";
import { getBilling } from "../../../lib/billing/index.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  return Response.json({ user: publicUser(user), admin: isAdmin(user), google: googleConfigured(), email: emailSignInOn(), paywall: paywallOn(), loginRequired: loginRequired(), teaser: teaserOn(), partsAtOnce: partsAtOnce(), previewParts: previewParts(), balance: user ? await getBilling().balance(user.id) : null });
}
