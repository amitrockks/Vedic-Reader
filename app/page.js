"use client";

import { useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import NorthIndianChart from "../components/NorthIndianChart.js";
import { CORE_PLANETS, PLANETS, SIGNS, buildChart, validateChart } from "../lib/chart.js";

const FIRST_MESSAGE = "Please give me the full reading of my chart.";

function useBuilt(input, name) {
  return useMemo(() => {
    if (!input) return null;
    const chart = buildChart({ name, ...input });
    return { chart, ...validateChart(chart) };
  }, [input, name]);
}

function ChartEditor({ name, input, setInput, extractNotes }) {
  const built = useBuilt(input, name);
  const used = new Set(input.planets.map((p) => p.planet));
  const missing = Object.keys(PLANETS).filter((c) => !used.has(c));
  const update = (planet, patch) =>
    setInput({ ...input, planets: input.planets.map((p) => (p.planet === planet ? { ...p, ...patch } : p)) });

  return (
    <section className="card">
      <NorthIndianChart chart={built.chart} title={name === "D1" ? "Lagna chart (D1)" : "Navamsa chart (D9)"} />
      <div className="editor">
        <label>
          Lagna sign
          <select value={input.lagnaSign} onChange={(e) => setInput({ ...input, lagnaSign: Number(e.target.value) })}>
            {SIGNS.map((s, i) => (
              <option key={s} value={i + 1}>{i + 1} – {s}</option>
            ))}
          </select>
        </label>
        <ul className="planet-list">
          {input.planets.map((p) => (
            <li key={p.planet}>
              <span>{PLANETS[p.planet]}{p.degree != null ? ` ${p.degree}°` : ""}{p.retrograde ? " ℞" : ""}</span>
              <select value={p.house} onChange={(e) => update(p.planet, { house: Number(e.target.value) })} aria-label={`House of ${PLANETS[p.planet]}`}>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i} value={i + 1}>House {i + 1} ({SIGNS[((input.lagnaSign - 1 + i) % 12)]})</option>
                ))}
              </select>
              <button type="button" className="ghost" onClick={() => setInput({ ...input, planets: input.planets.filter((x) => x.planet !== p.planet) })} aria-label={`Remove ${PLANETS[p.planet]}`}>×</button>
            </li>
          ))}
        </ul>
        {missing.length > 0 && (
          <select value="" onChange={(e) => e.target.value && setInput({ ...input, planets: [...input.planets, { planet: e.target.value, house: 1, degree: null, retrograde: false }] })}>
            <option value="">+ Add a planet…</option>
            {missing.map((c) => <option key={c} value={c}>{PLANETS[c]}</option>)}
          </select>
        )}
        {[...built.errors, ...built.warnings, ...extractNotes].map((m, i) => (
          <p key={i} className={built.errors.includes(m) ? "msg error" : "msg warn"}>{m}</p>
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  const [birth, setBirth] = useState({ date: "", time: "", place: "" });
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(null); // "extract" | "reply" | null
  const [error, setError] = useState("");
  const [charts, setCharts] = useState(null); // { D1: input, D9: input }
  const [notes, setNotes] = useState({ D1: [], D9: [] });
  const [confirmed, setConfirmed] = useState(false);
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const endRef = useRef(null);

  const d1 = useBuilt(charts?.D1, "D1");
  const d9 = useBuilt(charts?.D9, "D9");
  const canConfirm = d1 && d9 && d1.errors.length === 0 && d9.errors.length === 0;

  async function extract(e) {
    e.preventDefault();
    setError("");
    setBusy("extract");
    try {
      const body = new FormData();
      body.append("image", file);
      const res = await fetch("/api/extract", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const byName = Object.fromEntries(data.charts.map((c) => [c.name, c]));
      if (!byName.D1 || !byName.D9) throw new Error("I could not find both a D1 and a D9 chart in that image.");
      setCharts({ D1: pick(byName.D1), D9: pick(byName.D9) });
      setNotes({ D1: [...byName.D1.errors, ...byName.D1.warnings], D9: [...byName.D9.errors, ...byName.D9.warnings] });
      setConfirmed(false);
      setMessages([]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }
  const pick = (c) => ({ lagnaSign: c.lagnaSign, planets: c.planets });

  async function stream(url, payload, onText) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    if (!res.ok) throw new Error((await res.json()).error);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
      onText(text);
    }
  }

  async function ask(history) {
    setBusy("reply");
    setError("");
    const payload = { d1: charts.D1, d9: charts.D9, birth, messages: history };
    const withReply = (t) => setMessages([...history, { role: "assistant", content: t }]);
    try {
      withReply("");
      await stream("/api/chat", payload, withReply);
    } catch (err) {
      setMessages(history);
      setError(err.message);
    } finally {
      setBusy(null);
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }

  const startReading = () => {
    setConfirmed(true);
    ask([{ role: "user", content: FIRST_MESSAGE }]);
  };

  const send = (e) => {
    e.preventDefault();
    if (!question.trim() || busy) return;
    const history = [...messages, { role: "user", content: question.trim() }];
    setQuestion("");
    ask(history);
  };

  return (
    <main>
      <h1>Kundali Reader</h1>
      <p className="lede">Upload your Lagna (D1) and Navamsa (D9) charts and your birth details. You check the parsed chart, then get an in-depth reading and can ask follow-up questions.</p>

      <form className="card" onSubmit={extract}>
        <div className="grid">
          <label>Date of birth<input type="date" required value={birth.date} onChange={(e) => setBirth({ ...birth, date: e.target.value })} /></label>
          <label>Time of birth (optional, 24-hour)<input type="text" inputMode="numeric" placeholder="e.g. 14:30" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" title="Use 24-hour HH:MM, e.g. 14:30" value={birth.time} onChange={(e) => setBirth({ ...birth, time: e.target.value })} /></label>
          <label>Place of birth<input type="text" required placeholder="City, country" value={birth.place} onChange={(e) => setBirth({ ...birth, place: e.target.value })} /></label>
        </div>
        <label>Chart image (D1 and D9, North Indian style)<input type="file" accept="image/png,image/jpeg,image/webp" required onChange={(e) => setFile(e.target.files[0])} /></label>
        <button type="submit" disabled={busy === "extract"}>{busy === "extract" ? "Reading your chart…" : charts ? "Read the image again" : "Read my chart"}</button>
      </form>

      {error && <p className="msg error" role="alert">{error}</p>}

      {charts && (
        <>
          <h2>Is this your chart?</h2>
          <p className="lede">Compare this with your original. Fix any planet that is in the wrong house, then confirm.</p>
          <div className="charts">
            <ChartEditor name="D1" input={charts.D1} setInput={(v) => setCharts({ ...charts, D1: v })} extractNotes={notes.D1} />
            <ChartEditor name="D9" input={charts.D9} setInput={(v) => setCharts({ ...charts, D9: v })} extractNotes={notes.D9} />
          </div>
          {!confirmed && (
            <button type="button" onClick={startReading} disabled={!canConfirm || busy}>
              {canConfirm ? "Yes, this is my chart – give me the reading" : "Fix the errors above to continue"}
            </button>
          )}
        </>
      )}

      {messages.length > 0 && (
        <section className="chat">
          {messages.slice(1).map((m, i) => (
            <div key={i} className={`bubble ${m.role}`}>
              {m.role === "assistant" ? <ReactMarkdown>{m.content || "…"}</ReactMarkdown> : m.content}
            </div>
          ))}
          <div ref={endRef} />
          <form className="ask" onSubmit={send}>
            <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask a follow-up about your chart…" maxLength={2000} disabled={Boolean(busy)} />
            <button type="submit" disabled={Boolean(busy) || !question.trim()}>Ask</button>
          </form>
          <p className="fine">Readings are for guidance and reflection, not certainty about health, money or relationships.</p>
        </section>
      )}
    </main>
  );
}
