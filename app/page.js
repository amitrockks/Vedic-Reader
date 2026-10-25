"use client";

import { useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import NorthIndianChart from "../components/NorthIndianChart.js";
import { PLANETS, SIGNS, buildChart, validateChart } from "../lib/chart.js";

const FIRST_MESSAGE = "Please give me the full reading of my chart.";
const TIME_PATTERN = "([01][0-9]|2[0-3]):[0-5][0-9]";

function useBuilt(input, name) {
  return useMemo(() => {
    if (!input) return null;
    const chart = buildChart({ name, ...input });
    return { chart, ...validateChart(chart) };
  }, [input, name]);
}

const chartTitle = (name) => (name === "D1" ? "Lagna chart (D1)" : "Navamsa chart (D9)");

/** Read-only chart for charts calculated from birth data. */
function ChartView({ name, input }) {
  const built = useBuilt(input, name);
  return (
    <section className="card">
      <NorthIndianChart chart={built.chart} title={chartTitle(name)} />
    </section>
  );
}

/** Editable chart for charts read from an image, so the user can fix misreads. */
function ChartEditor({ name, input, setInput, extractNotes }) {
  const built = useBuilt(input, name);
  const used = new Set(input.planets.map((p) => p.planet));
  const missing = Object.keys(PLANETS).filter((c) => !used.has(c));
  const update = (planet, patch) =>
    setInput({ ...input, planets: input.planets.map((p) => (p.planet === planet ? { ...p, ...patch } : p)) });

  return (
    <section className="card">
      <NorthIndianChart chart={built.chart} title={chartTitle(name)} />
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

function PositionsTable({ details }) {
  return (
    <details className="card">
      <summary>Exact positions (sidereal, Lahiri)</summary>
      <table className="positions">
        <thead>
          <tr><th>Body</th><th>Sign</th><th>Position</th><th>Nakshatra</th></tr>
        </thead>
        <tbody>
          {details.map((d) => (
            <tr key={d.name}>
              <td>{d.name}{d.retrograde ? " ℞" : ""}</td>
              <td>{d.sign}</td>
              <td>{d.degree}°{String(d.minute).padStart(2, "0")}′</td>
              <td>{d.nakshatra} ({d.pada})</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

export default function Home() {
  const [mode, setMode] = useState("birth"); // "birth" = calculate from birth details, "image" = read a chart image
  const [birth, setBirth] = useState({ date: "", time: "", place: "" });
  const [places, setPlaces] = useState(null); // null = not searched yet
  const [chosen, setChosen] = useState(null);
  const [manual, setManual] = useState({ lat: "", lon: "", tz: "Asia/Kolkata" });
  const [nodeType, setNodeType] = useState("mean");
  const [gender, setGender] = useState("unspecified");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(null); // "search" | "compute" | "extract" | "reply" | null
  const [error, setError] = useState("");
  const [charts, setCharts] = useState(null); // { D1: input, D9: input }
  const [notes, setNotes] = useState({ D1: [], D9: [] });
  const [computed, setComputed] = useState(null); // present only when calculated from birth data
  const [confirmed, setConfirmed] = useState(false);
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const endRef = useRef(null);

  const d1 = useBuilt(charts?.D1, "D1");
  const d9 = useBuilt(charts?.D9, "D9");
  const canConfirm = d1 && d9 && d1.errors.length === 0 && d9.errors.length === 0;

  function switchMode(next) {
    if (next === mode) return;
    setMode(next);
    setCharts(null);
    setComputed(null);
    setConfirmed(false);
    setMessages([]);
    setError("");
  }

  async function findPlace() {
    setError("");
    setBusy("search");
    setChosen(null);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(birth.place)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPlaces(data.places);
      if (data.places.length === 1) setChosen(data.places[0]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  function applyManualPlace() {
    const latitude = Number(manual.lat);
    const longitude = Number(manual.lon);
    if (manual.lat.trim() === "" || manual.lon.trim() === "" || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return setError("Enter the latitude and longitude as numbers, for example 13.08 and 80.27.");
    }
    if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return setError("Latitude must be within 90 and longitude within 180.");
    setError("");
    setChosen({ label: `Custom location (${latitude}, ${longitude})`, latitude, longitude, timezone: manual.tz.trim() || "Asia/Kolkata" });
  }

  async function calculate() {
    setError("");
    setBusy("compute");
    try {
      const res = await fetch("/api/compute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: birth.date, time: birth.time, place: chosen, nodeType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setCharts({ D1: data.d1, D9: data.d9 });
      setComputed(data);
      setNotes({ D1: [], D9: [] });
      setConfirmed(false);
      setMessages([]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  async function extract() {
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
      const pick = (c) => ({ lagnaSign: c.lagnaSign, planets: c.planets });
      setCharts({ D1: pick(byName.D1), D9: pick(byName.D9) });
      setComputed(null);
      setNotes({ D1: [...byName.D1.errors, ...byName.D1.warnings], D9: [...byName.D9.errors, ...byName.D9.warnings] });
      setConfirmed(false);
      setMessages([]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  function submit(e) {
    e.preventDefault();
    if (mode === "image") return extract();
    if (!chosen) return setError("Search for the place of birth and pick the right match from the list.");
    return calculate();
  }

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
    const payload = {
      d1: charts.D1,
      d9: charts.D9,
      birth: {
        date: birth.date,
        time: birth.time,
        place: (chosen?.label ?? birth.place).slice(0, 120),
        ...(computed ? { utc: computed.birth.utc } : {}),
      },
      ...(computed ? { positions: computed.positions } : {}),
      gender,
      messages: history,
    };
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

  const birthMode = mode === "birth";

  return (
    <main>
      <h1>Kundali Reader</h1>
      <p className="lede">Get an in-depth Vedic reading of your Lagna (D1) and Navamsa (D9) charts. Calculate them from your birth details, or upload a chart image.</p>

      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={birthMode} className="tab" onClick={() => switchMode("birth")}>From birth details</button>
        <button type="button" role="tab" aria-selected={!birthMode} className="tab" onClick={() => switchMode("image")}>From a chart image</button>
      </div>

      <form className="card" onSubmit={submit}>
        <div className="grid">
          <label>
            Gender (optional)
            <select value={gender} onChange={(e) => setGender(e.target.value)}>
              <option value="unspecified">Prefer not to say</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </label>
          <label>Date of birth<input type="date" required value={birth.date} onChange={(e) => setBirth({ ...birth, date: e.target.value })} /></label>
          <label>
            {birthMode ? "Time of birth (24-hour)" : "Time of birth (optional, 24-hour)"}
            <input
              type="text"
              inputMode="numeric"
              placeholder="e.g. 14:30"
              pattern={TIME_PATTERN}
              title="Use 24-hour HH:MM, e.g. 14:30"
              required={birthMode}
              value={birth.time}
              onChange={(e) => setBirth({ ...birth, time: e.target.value })}
            />
          </label>
          <label>
            {birthMode ? "Place of birth" : "Place of birth (optional)"}
            <input
              type="text"
              placeholder="City, or City, State"
              required={birthMode && !chosen}
              value={birth.place}
              onChange={(e) => {
                setBirth({ ...birth, place: e.target.value });
                setChosen(null);
                setPlaces(null);
              }}
              onKeyDown={(e) => {
                if (birthMode && e.key === "Enter") {
                  e.preventDefault();
                  if (birth.place.trim().length > 1) findPlace();
                }
              }}
            />
          </label>
        </div>

        {birthMode && (
          <>
            <button type="button" className="secondary" onClick={findPlace} disabled={busy === "search" || birth.place.trim().length < 2}>
              {busy === "search" ? "Searching…" : "Find place"}
            </button>
            {places && places.length === 0 && <p className="msg warn">No place found. Try just the city name (for example “Chennai”), or enter its coordinates below.</p>}
            {places && places.length > 0 && (
              <fieldset className="place-list">
                <legend>Pick the right place</legend>
                {places.map((p, i) => (
                  <label key={i} className="place">
                    <input type="radio" name="place" checked={chosen === p} onChange={() => setChosen(p)} />
                    <span>{p.label} <small>({p.latitude.toFixed(2)}, {p.longitude.toFixed(2)} · {p.timezone})</small></span>
                  </label>
                ))}
              </fieldset>
            )}
            <details className="advanced" open={chosen?.label.startsWith("Custom")}>
              <summary>Can’t find your place? Enter coordinates</summary>
              <div className="grid">
                <label>Latitude (north is +)<input type="text" inputMode="decimal" placeholder="e.g. 13.08" value={manual.lat} onChange={(e) => setManual({ ...manual, lat: e.target.value })} /></label>
                <label>Longitude (east is +)<input type="text" inputMode="decimal" placeholder="e.g. 80.27" value={manual.lon} onChange={(e) => setManual({ ...manual, lon: e.target.value })} /></label>
                <label>Time zone<input type="text" placeholder="Asia/Kolkata" value={manual.tz} onChange={(e) => setManual({ ...manual, tz: e.target.value })} /></label>
              </div>
              <button type="button" className="secondary" onClick={applyManualPlace}>Use these coordinates</button>
              <p className="fine">Find coordinates by right-clicking the place in Google Maps. For India the time zone is Asia/Kolkata.</p>
              {chosen?.label.startsWith("Custom") && <p className="fine">Using {chosen.label}, {chosen.timezone}.</p>}
            </details>
            <details className="advanced">
              <summary>Advanced</summary>
              <label>
                Rahu / Ketu
                <select value={nodeType} onChange={(e) => setNodeType(e.target.value)}>
                  <option value="mean">Mean node (most common)</option>
                  <option value="true">True node</option>
                </select>
              </label>
              <p className="fine">Use the same setting as the chart site you normally compare with. Everything else uses the Lahiri ayanamsa.</p>
            </details>
          </>
        )}

        {!birthMode && (
          <label>Chart image (D1 and D9, North Indian style)<input type="file" accept="image/png,image/jpeg,image/webp" required onChange={(e) => setFile(e.target.files[0])} /></label>
        )}

        <button type="submit" disabled={busy === "extract" || busy === "compute"}>
          {birthMode
            ? busy === "compute" ? "Calculating…" : charts ? "Recalculate" : "Calculate my chart"
            : busy === "extract" ? "Reading your chart…" : charts ? "Read the image again" : "Read my chart"}
        </button>
      </form>

      {error && <p className="msg error" role="alert">{error}</p>}

      {charts && computed && (
        <>
          <h2>Your charts</h2>
          <p className="lede">
            Calculated for {birth.date} {birth.time} ({computed.birth.zone}, UTC{computed.birth.offset}) at {chosen?.label}.
            {" "}Lahiri ayanamsa {computed.ayanamsa}°, {computed.nodeType} node.
          </p>
          <div className="charts">
            <ChartView name="D1" input={charts.D1} />
            <ChartView name="D9" input={charts.D9} />
          </div>
          <PositionsTable details={computed.details} />
          {!confirmed && (
            <button type="button" onClick={startReading} disabled={Boolean(busy)}>Give me the reading</button>
          )}
        </>
      )}

      {charts && !computed && (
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
