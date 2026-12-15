"use client";
import { useEffect, useState } from "react";
import SiteHeader from "../../components/SiteHeader.js";
import AccountBar from "../../components/AccountBar.js";
import StoreIcon from "../../components/StoreIcon.js";

const rupees = (paise) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const describe = (grants) => grants.map((g) => `${g.amount} ${g.unit === "reading" ? "full reading" : "follow-up question"}${g.amount > 1 ? "s" : ""}`).join(" + ");

// What each pack is for, in plain words. Titles, prices and amounts always come from the server.
const BLURB = {
  reading: "Unlocks the full written reading of your Lagna (D1) and Navamsa (D9) charts.",
  questions_5: "Ask a handful of follow-up questions about your reading.",
  questions_20: "Room to explore your chart in depth, at the lowest price per question.",
};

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

export default function Store() {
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

  const best = info?.products?.reduce((a, p) => {
    const q = p.grants.find((g) => g.unit === "question");
    if (!q) return a;
    const per = p.amountPaise / q.amount;
    return !a || per < a.per ? { id: p.id, per } : a;
  }, null);

  return (
    <>
      <SiteHeader><AccountBar me={me} paywall /></SiteHeader>
      <main className="store">
        <h1 className="store-title"><StoreIcon size={30} /> Store</h1>
        <p className="lede">Your first reading is free to try, and Kundali matching is free. Credits are for unlocking the full reading and asking follow-up questions. One-time payments in rupees: no subscription, nothing to cancel.</p>

        {me && me.balance && info?.paywall && (
          <p className="store-balance">Your balance: <strong>{me.balance.reading} {me.balance.reading === 1 ? "reading" : "readings"}</strong> and <strong>{me.balance.question} {me.balance.question === 1 ? "question" : "questions"}</strong></p>
        )}
        {info && !info.paywall && <p className="msg">Credits are switched off on this site: everything is free for now.</p>}
        {error && <p className="msg error" role="alert">{error}</p>}
        {message && <p className="msg" role="status">{message}</p>}

        {info?.products && (
          <ul className="packs">
            {info.products.map((p) => {
              const q = p.grants.find((g) => g.unit === "question");
              return (
                <li key={p.id} className={`pack${best?.id === p.id ? " pack-best" : ""}`}>
                  {best?.id === p.id && <span className="pack-flag">Best value</span>}
                  <h2>{p.title}</h2>
                  <p className="pack-price">{rupees(p.amountPaise)}</p>
                  <p className="pack-what">{describe(p.grants)}</p>
                  {q && <p className="saved-when">₹{(p.amountPaise / q.amount / 100).toFixed(2)} per question</p>}
                  <p className="pack-blurb">{BLURB[p.id] ?? ""}</p>
                  {me ? (
                    <button type="button" disabled={Boolean(busy)} onClick={() => buy(p)}>{busy === p.id ? "Adding…" : info.testMode ? "Buy (test)" : "Buy"}</button>
                  ) : me === null ? (
                    <a className="pack-signin" href="/signin">Sign in to buy</a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        <ul className="trust">
          <li>Secure payment by Razorpay. We never see or store your card or bank details.</li>
          <li>Credits are added to your account as soon as the payment succeeds.</li>
          <li>Sign in with Google: we never see your password.</li>
        </ul>
        <p className="saved-when">Prices are in Indian rupees. By buying you agree to the <a href="/terms">terms</a> and the <a href="/refunds">refund policy</a>: all sales are final, except if you were charged but did not receive your credits, or were charged twice. Questions? <a href="/privacy">Privacy policy</a>.</p>
        {info?.testMode && <p className="saved-when">Test mode: no real money is taken.{info.fake ? " Credits are added straight away." : " Use Razorpay's test card or UPI details."}</p>}
      </main>
    </>
  );
}
