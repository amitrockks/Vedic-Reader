"use client";

export default function AccountBar({ me }) {
  if (me === undefined) return <span className="account" aria-hidden="true" />;
  if (!me) return <nav className="account"><a href="/signin">Sign in</a></nav>;
  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  }
  return (
    <nav className="account" aria-label="Account">
      <a href="/readings">My readings</a>
      <span className="account-email" title={me.email ?? ""}>{me.name || me.email}</span>
      <button type="button" className="link" onClick={signOut}>Sign out</button>
    </nav>
  );
}
