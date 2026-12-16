"use client";
import { useEffect, useState } from "react";
import SiteHeader from "../../components/SiteHeader.js";
import AccountBar from "../../components/AccountBar.js";

const rupees = (paise) => `₹${(paise / 100).toLocaleString("en-IN")}`;
const money = (minor, currency) => (currency === "USD" ? `$${(minor / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}` : rupees(minor));
const when = (ms) => new Date(ms).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

function Stat({ label, value }) {
  return (
    <div className="stat">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}

export default function Admin() {
  const [me, setMe] = useState(undefined);
  const [data, setData] = useState(null);
  const [state, setState] = useState("loading"); // loading | ok | denied | error

  useEffect(() => {
    fetch("/api/me").then((r) => r.json()).then((d) => setMe(d.user ? { ...d.user, admin: d.admin } : null)).catch(() => setMe(null));
    fetch("/api/admin/overview")
      .then(async (r) => {
        if (r.status === 404) return setState("denied");
        if (!r.ok) throw new Error();
        setData(await r.json());
        setState("ok");
      })
      .catch(() => setState("error"));
  }, []);

  return (
    <>
      <SiteHeader><AccountBar me={me} /></SiteHeader>
      <main className="admin">
        <h1>Admin</h1>
        {state === "loading" && <p>Loading…</p>}
        {state === "error" && <p className="msg error" role="alert">Could not load the numbers. Please refresh.</p>}
        {state === "denied" && (
          <p>{me ? "Not found." : <>Not found. <a href="/signin">Sign in</a> with an admin account.</>}</p>
        )}
        {state === "ok" && data && (
          <>
            <section className="stats" aria-label="Totals">
              <Stat label="Accounts" value={data.totals.users} />
              <Stat label="New in 24 hours" value={data.signups.last24h} />
              <Stat label="New in 7 days" value={data.signups.last7d} />
              <Stat label="New in 30 days" value={data.signups.last30d} />
              <Stat label="Readings saved" value={data.totals.readings} />
              <Stat label="Accounts with a reading" value={data.totals.usersWithReadings} />
              <Stat label="Paid orders" value={data.totals.paidPayments} />
              <Stat label="Revenue (INR)" value={rupees(data.totals.revenuePaise)} />
              <Stat label="Revenue (USD)" value={money(data.totals.revenueUsdCents ?? 0, "USD")} />
            </section>

            {data.products.length > 0 && (
              <>
                <h2>Sales by pack</h2>
                <ul className="saved-list">
                  {data.products.map((p) => (
                    <li key={`${p.product}:${p.currency}`}><span style={{ flex: "1 1 200px" }}>{p.product}</span><span>{p.count} sold</span><span>{money(p.amountPaise, p.currency)}</span></li>
                  ))}
                </ul>
              </>
            )}

            <h2>Newest accounts</h2>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr><th>Email</th><th>Name</th><th>Signed up</th><th>Readings</th><th>Credits (reading / question)</th></tr>
                </thead>
                <tbody>
                  {data.recentUsers.map((u) => (
                    <tr key={u.id}>
                      <td>{u.email ?? "—"}</td>
                      <td>{u.name ?? "—"}</td>
                      <td>{when(u.createdAt)}</td>
                      <td>{u.readings}</td>
                      <td>{u.balance.reading} / {u.balance.question}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="saved-when">Shows the newest 100 accounts. Revenue counts paid orders only. These are people's email addresses, so keep this page private.</p>
          </>
        )}
      </main>
    </>
  );
}
