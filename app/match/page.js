"use client";
import { useEffect, useState } from "react";
import SiteHeader from "../../components/SiteHeader.js";
import AccountBar from "../../components/AccountBar.js";
import BirthFields from "../../components/BirthFields.js";

const empty = { date: "", time: "", place: "", chosen: null };
const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export default function Match() {
  const [me, setMe] = useState(undefined);
  const [groom, setGroom] = useState(empty);
  const [bride, setBride] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    fetch("/api/me").then((r) => r.json()).then((d) => setMe(d.user ? { ...d.user, balance: d.balance, admin: d.admin } : null)).catch(() => setMe(null));
  }, []);

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!groom.chosen || !bride.chosen) return setError("Search for each birth place and pick the right match from the list.");
    setBusy(true);
    try {
      const person = (p) => ({ date: p.date, time: p.time, place: { label: p.chosen.label, latitude: p.chosen.latitude, longitude: p.chosen.longitude, timezone: p.chosen.timezone } });
      const res = await fetch("/api/match", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ groom: person(groom), bride: person(bride) }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setResult(d);
      setTimeout(() => document.getElementById("match-result")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const warnings = result ? [...result.warnings.groom, ...result.warnings.bride] : [];

  return (
    <>
      <SiteHeader><AccountBar me={me} /></SiteHeader>
      <main>
        <section className="intro">
          <h1>Kundali matching</h1>
          <p className="lede">Enter both birth details to get the traditional 36-point Ashtakoota (Guna Milan) score, with the Nadi, Bhakoot and Mangal dosha checks. It is free and calculated from the Moon in each chart.</p>
        </section>

        <form className="form" onSubmit={submit}>
          <BirthFields id="groom" title="Groom (or Person 1)" value={groom} onChange={setGroom} />
          <BirthFields id="bride" title="Bride (or Person 2)" value={bride} onChange={setBride} />
          <p className="fine">The traditional scoring is directional, so the first person is treated as the groom and the second as the bride. If you are matching two people of any other combination, either order is a reasonable choice.</p>
          {error && <p className="msg error" role="alert">{error}</p>}
          <div className="actions">
            <button type="submit" disabled={busy}>{busy ? "Matching…" : "Match the charts"}</button>
          </div>
        </form>

        {result && (
          <section id="match-result" className="match-result" aria-live="polite">
            <div className="match-score">
              <p className="match-total"><span>{fmt(result.total)}</span> / 36</p>
              <div>
                <h2>{result.verdict.band}</h2>
                <p>{result.verdict.text}</p>
              </div>
            </div>

            <div className="match-people">
              <p><strong>Groom:</strong> Moon in {result.groom.signName}, {result.groom.nakshatra} pada {result.groom.pada}</p>
              <p><strong>Bride:</strong> Moon in {result.bride.signName}, {result.bride.nakshatra} pada {result.bride.pada}</p>
            </div>

            <div className="table-wrap">
              <table className="match-table">
                <thead>
                  <tr><th scope="col">Part</th><th scope="col">Groom</th><th scope="col">Bride</th><th scope="col">Points</th></tr>
                </thead>
                <tbody>
                  {result.kootas.map((k) => (
                    <tr key={k.key}>
                      <th scope="row">{k.name}<small>{k.note}</small></th>
                      <td>{k.groom}</td>
                      <td>{k.bride}</td>
                      <td className={k.score === 0 ? "match-zero" : undefined}>{fmt(k.score)} / {k.max}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr><th scope="row" colSpan={3}>Total</th><td>{fmt(result.total)} / 36</td></tr>
                </tfoot>
              </table>
            </div>

            <h2>Doshas</h2>
            <ul className="match-notes">
              {result.notes.map((n) => (<li key={n.key} className={n.present ? "match-flag" : undefined}>{n.text}</li>))}
            </ul>

            {warnings.length > 0 && (
              <div className="msg warn">
                <p>Check the birth time: the Moon is close to a sign or star boundary, so a small error could change the score.</p>
                {warnings.map((w, i) => <p key={i}>{w}</p>)}
              </div>
            )}

            <p className="fine">Point tables differ slightly between almanacs; this uses the common North Indian (Parashari) scheme. The score is one traditional input for reflection. It is not a prediction or a verdict on any relationship, and a full chart reading looks at much more.</p>
            <p><a className="btn-link" href="/">Get a full reading of your own chart</a></p>
          </section>
        )}
      </main>
    </>
  );
}
