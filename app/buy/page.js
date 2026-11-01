"use client";
import { useEffect, useState } from "react";
import SiteHeader from "../../components/SiteHeader.js";
import AccountBar from "../../components/AccountBar.js";

const rupees = (paise) => `₹${(paise / 100).toLocaleString("en-IN")}`;
const describe = (grants) => grants.map((g) => `${g.amount} ${g.unit === "reading" ? "full reading" : "follow-up question"}${g.amount > 1 ? "s" : ""}`).join(" + ");

export default function Buy() {
  const [me, setMe] = useState(undefined);
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const [m, b] = await Promise.all([fetch("/api/me").then((r) => r.json()), fetch("/api/billing").then((r) => r.json())]);
    setMe(m.user ? { ...m.user, balance: m.balance } : null);
    setInfo(b);
  }
  useEffect(() => { load().catch(() => setError("Could not load prices. Please refresh.")); }, []);

  async function buy(product) {
    setBusy(product.id);
    setError("");
    setMessage("");
    try {
      const post = async (url, body) => {
        const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error);
        return d;
      };
      const order = await post("/api/billing/checkout", { product: product.id });
      // Test mode: no real payment page yet, so the order is confirmed straight away.
      await post("/api/billing/dev-pay", { providerRef: order.providerRef });
      await load();
      setMessage(`Added ${describe(product.grants)} (test payment, no money taken).`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      <SiteHeader><AccountBar me={me} paywall /></SiteHeader>
      <main className="narrow">
        <h1>Buy credits</h1>
        {info && !info.paywall && <p className="msg">Credits are switched off on this site: everything is free for now.</p>}
        {me === null && <p><a href="/signin">Sign in</a> to buy credits.</p>}
        {error && <p className="msg error" role="alert">{error}</p>}
        {message && <p className="msg" role="status">{message}</p>}
        {me && info && (
          <ul className="saved-list">
            {info.products.map((p) => (
              <li key={p.id}>
                <span style={{ flex: "1 1 260px" }}><strong>{p.title}</strong><br /><span className="saved-when">{describe(p.grants)}</span></span>
                <span>{rupees(p.amountPaise)}</span>
                <button type="button" disabled={Boolean(busy)} onClick={() => buy(p)}>{busy === p.id ? "Adding…" : info.testMode ? "Buy (test)" : "Buy"}</button>
              </li>
            ))}
          </ul>
        )}
        {info?.testMode && <p className="saved-when">Test mode: buying adds credits without taking any money. Real payments arrive in the next step.</p>}
      </main>
    </>
  );
}
