"use client";
import StoreIcon from "./StoreIcon.js";

const StoreLink = () => (
  <a href="/store" className="store-link"><StoreIcon /> Store</a>
);

export default function AccountBar({ me, paywall = false }) {
  if (me === undefined) return <span className="account" aria-hidden="true" />;
  if (!me) return <nav className="account"><a href="/match">Matching</a><StoreLink /><a href="/signin">Sign in</a></nav>;
  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  }
  return (
    <nav className="account" aria-label="Account">
      {me.admin && <a href="/admin">Admin</a>}
      <a href="/match">Matching</a>
      <StoreLink />
      <a href="/readings">My readings</a>
      {paywall && me.balance && (
        <a href="/store" className="credits" title="Buy more credits">{me.balance.reading} {me.balance.reading === 1 ? "reading" : "readings"} · {me.balance.question} {me.balance.question === 1 ? "question" : "questions"}</a>
      )}
      <span className="account-email" title={me.email ?? ""}>{me.name || me.email}</span>
      <button type="button" className="link" onClick={signOut}>Sign out</button>
    </nav>
  );
}
