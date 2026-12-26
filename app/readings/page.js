"use client";
import { useEffect, useState } from "react";
import SiteHeader from "../../components/SiteHeader.js";
import AccountBar from "../../components/AccountBar.js";

export default function Readings() {
  const [me, setMe] = useState(undefined);
  const [list, setList] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/me").then((r) => r.json()).then((d) => setMe(d.user ? { ...d.user, admin: d.admin } : null)).catch(() => setMe(null));
    fetch("/api/readings")
      .then(async (r) => {
        if (r.status === 401) return setList("signed-out");
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setList(d.readings);
      })
      .catch((e) => setError(e.message));
  }, []);

  async function remove(id) {
    if (!window.confirm("Delete this saved reading?")) return;
    const res = await fetch(`/api/readings/${id}`, { method: "DELETE" });
    if (res.ok) setList((l) => l.filter((x) => x.id !== id));
    else setError("Could not delete it. Please try again.");
  }

  return (
    <>
      <SiteHeader><AccountBar me={me} /></SiteHeader>
      <main className="narrow">
        <h1>My readings</h1>
        {error && <p className="msg error" role="alert">{error}</p>}
        {list === "signed-out" && <p><a href="/signin">Sign in</a> to see your saved readings.</p>}
        {Array.isArray(list) && list.length === 0 && <p>No saved readings yet. Readings you create while signed in are saved here. <a href="/">Create one</a></p>}
        {Array.isArray(list) && list.length > 0 && (
          <ul className="saved-list">
            {list.map((r) => (
              <li key={r.id}>
                <a href={`/?reading=${r.id}`}>{r.title}</a>
                <span className="saved-when">{new Date(r.updatedAt).toLocaleDateString()}</span>
                <a href={`/chart-3d?reading=${r.id}`} className="saved-3d">View in 3D</a>
                <button type="button" className="link" onClick={() => remove(r.id)}>Delete</button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
