"use client";
import { useEffect, useState } from "react";
import SiteHeader from "../../../components/SiteHeader.js";

// The link only shows a button; signing in needs a click. Mail scanners that open links can't use up the token.
export default function Verify() {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setToken(new URLSearchParams(window.location.search).get("token") ?? ""), []);

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/email/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      window.location.href = "/";
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="narrow">
        <h1>Finish signing in</h1>
        {error && <p className="msg error" role="alert">{error} <a href="/signin">Back to sign in</a></p>}
        <button type="button" onClick={confirm} disabled={busy || !token}>{busy ? "Signing in…" : "Sign in"}</button>
      </main>
    </>
  );
}
