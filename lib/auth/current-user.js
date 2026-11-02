import { cookies } from "next/headers";
import { getStore } from "../store/file-store.js";
import { SESSION_COOKIE, cookieOptions, readSession, signSession } from "./session.js";

export const appUrl = (request) => (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || new URL(request.url).origin).replace(/\/$/, "");
export const clientIp = (request) => (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";

/** The signed-in account for this request, or null. */
export async function currentUser() {
  const id = await readSession((await cookies()).get(SESSION_COOKIE)?.value);
  return id ? getStore().getUser(id) : null;
}

export async function startSession(userId) {
  (await cookies()).set(SESSION_COOKIE, await signSession(userId), cookieOptions());
}
export async function endSession() {
  (await cookies()).set(SESSION_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
}
export const publicUser = (u) => (u ? { id: u.id, email: u.email ?? null, name: u.name ?? null } : null);
