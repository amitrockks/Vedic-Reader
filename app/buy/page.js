"use client";
import { useEffect, useState } from "react";
import SiteHeader from "../../components/SiteHeader.js";
import AccountBar from "../../components/AccountBar.js";

const rupees = (paise) => `₹${(paise / 100).toLocaleString("en-IN")}`;
const describe = (grants) => grants.map((g) => `${g.amount} ${g.unit === "reading" ? "full reading" : "follow-up question"}${g.amount > 1 ? "s" : ""}`).join(" + ");

function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = "https://checkout.razorpay.com/v1/checkout.js";
    el.onload = resolve;
    el.onerror = () => reject(new Error("Could not load the payment window. Check your connection and try again."));
    document.head.appendChild(el);
  });
}

export default function Buy() {
  const [me, setMe] = useState(undefined);
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const [m, b] = await Promise.all([fetch("/api/me").then((r) => r.json()), fetch("/api/billing").then((r) => r.json())]);
    setMe(m.user ? { ...m.user, balance: m.balance, admin: m.admin } : null);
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
      if (order.razorpay) {
        await loadCheckout();
        await new Promise((resolve, reject) => {
          const rz = new window.Razorpay({
            key: order.keyId,
            order_id: order.providerRef,
            amount: order.amountPaise,
            currency: order.currency,
            name: "Vedic Reader",
            description: order.title,
            prefill: { email: me?.email ?? "" },
            theme: { color: "#8c1c2b" },
            handler: (resp) => post("/api/billing/verify", resp).then(resolve, reject),
            modal: { ondismiss: () => resolve(null) },
          });
          rz.on("payment.failed", () => reject(new Error("The payment did not go through. You were not charged.")));
          rz.open();
        }).then((done) => done && setMessage(`Added ${describe(product.grants)}.`));
        await load();
      } else {
        // No payment provider configured (development): confirm the test order straight away.
        await post("/api/billing/dev-pay", { providerRef: order.providerRef });
        await load();
        setMessage(`Added ${describe(product.grants)} (test payment, no money taken).`);
      }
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
        <p className="saved-when">By buying you agree to the <a href="/terms">terms</a> and the <a href="/refunds">refund policy</a>: all sales are final, except if you were charged but did not receive your credits, or were charged twice.</p>
        {info?.testMode && <p className="saved-when">Test mode: no real money is taken.{info.fake ? " Credits are added straight away." : " Use Razorpay's test card or UPI details."}</p>}
      </main>
    </>
  );
}
