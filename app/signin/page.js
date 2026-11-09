"use client";
import { useEffect, useState } from "react";
import SiteHeader from "../../components/SiteHeader.js";
import GoogleButton from "../../components/GoogleButton.js";

const ERRORS = {
  google_off: "Google sign-in is not set up yet.",
  google_failed: "Google sign-in did not complete. Please try again.",
};

export default function SignIn() {
  const [google, setGoogle] = useState(false);
  const [emailOn, setEmailOn] = useState(false);
  const [ready, setReady] = useState(false); // which sign-in options exist is only known once /api/me answers
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [devLink, setDevLink] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const e = new URLSearchParams(window.location.search).get("error");
    if (e) setError(ERRORS[e] ?? "Sign-in failed.");
    fetch("/api/me").then((r) => r.json()).then((d) => { setGoogle(d.google); setEmailOn(d.email !== false); setReady(true); if (d.user) window.location.href = "/"; }).catch(() => setReady(true));
  }, []);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setDevLink(d.devLink ?? "");
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="narrow">
        <h1>Sign in</h1>
        <p className="lede">Sign in to keep your readings and open them again from any device.</p>
        {error && <p className="msg error" role="alert">{error}</p>}
        {!ready && <p className="fine" role="status">Loading…</p>}
        {ready && google && <p><GoogleButton /></p>}
        {ready && google && emailOn && !sent && <div className="signin-or" aria-hidden="true">or</div>}
        {ready && !google && !emailOn && <p className="msg error" role="alert">Sign-in is not available right now. Please try again later.</p>}
        {!ready || !emailOn ? null : sent ? (
          <div className="msg" role="status">
            <p>If that address can receive email, a sign-in link is on its way. It works once and expires in 15 minutes.</p>
            {devLink && <p>Development mode (no email server set up): <a href={devLink} data-testid="dev-link">open sign-in link</a></p>}
          </div>
        ) : (
          <form className="form" onSubmit={submit}>
            <label>Email address<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <button type="submit" disabled={busy}>{busy ? "Sending…" : "Email me a sign-in link"}</button>
          </form>
        )}
      </main>
    </>
  );
}
