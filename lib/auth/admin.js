// Who may open /admin: the email addresses listed in ADMIN_EMAILS (comma separated). Nobody if it is not set.
export const adminEmails = (env = process.env) =>
  new Set(String(env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean));

export const isAdmin = (user, env = process.env) => Boolean(user?.email) && adminEmails(env).has(String(user.email).toLowerCase());
