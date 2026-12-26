"use client";
import { useEffect, useState } from "react";
import SiteHeader from "../../components/SiteHeader.js";
import AccountBar from "../../components/AccountBar.js";
import Chart3D from "../../components/Chart3D.js";
import { chart3dFrom } from "../../lib/chart3d.js";
import { EXAMPLE_CHART } from "../../lib/chart3d-example.js";
import { HANDOFF_KEY } from "../../lib/open3d.js";

export default function Chart3DPage() {
  const [me, setMe] = useState(undefined);
  const [chart, setChart] = useState(null);
  const [isExample, setIsExample] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/me").then((r) => r.json()).then((d) => setMe(d.user ? { ...d.user, admin: d.admin } : null)).catch(() => setMe(null));

    const useExample = (why = "") => { setChart(EXAMPLE_CHART); setIsExample(true); if (why) setError(why); };
    const id = new URLSearchParams(window.location.search).get("reading");
    if (id) {
      fetch(`/api/readings/${encodeURIComponent(id)}`)
        .then(async (r) => {
          const d = await r.json();
          if (!r.ok) throw new Error(r.status === 401 ? "Sign in to open your saved readings." : "That saved reading was not found.");
          const v = d.reading.data;
          const c = chart3dFrom({ computed: v.computed, charts: v.charts, label: d.reading.title });
          if (!c) throw new Error("That reading does not have a complete chart to show in 3D.");
          setChart(c);
        })
        .catch((e) => useExample(`${e.message} Showing the example chart instead.`));
      return;
    }
    try {
      const raw = sessionStorage.getItem(HANDOFF_KEY);
      const v = raw ? JSON.parse(raw) : null;
      const c = v ? chart3dFrom(v) : null;
      if (c) { setChart(c); return; }
    } catch {}
    useExample();
  }, []);

  return (
    <>
      <SiteHeader><AccountBar me={me} /></SiteHeader>
      <main className="k3d">
        <header className="k3d-head">
          <h1>3D Kundali</h1>
          {chart && <span className="k3d-chip">{chart.label}</span>}
        </header>
        {error && <p className="msg error" role="alert">{error}</p>}
        {isExample && (
          <p className="k3d-banner">This is an example chart. <a href="/">Calculate your own chart</a>, then choose “View in 3D”.</p>
        )}
        {chart?.approx && (
          <p className="k3d-banner">This chart was read from your image, so planets sit within their sign at the printed degree. Where no degree was printed they are placed in the middle of the sign.</p>
        )}
        {chart ? <Chart3D chart={chart} /> : <p className="k3d-status-line">Loading your chart…</p>}
        <p className="k3d-foot">
          Sidereal (Lahiri) positions, with whole-sign houses counted from the ascendant. Aspects follow standard Parashari graha drishti (Rahu and Ketu: seventh only; traditions differ).
          This view is for exploring where the planets sit. It is the same chart as your reading, not a separate kind of reading.
        </p>
      </main>
    </>
  );
}
