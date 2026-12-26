"use client";
import { open3d } from "../lib/open3d.js";
import { chart3dFrom } from "../lib/chart3d.js";

import { useEffect, useMemo, useRef, useState } from "react";
import AccountBar from "../components/AccountBar.js";
import SignInPanel from "../components/SignInPanel.js";
import { formatTimeInput, padTimeInput } from "../lib/time-input.js";
import ReactMarkdown from "react-markdown";
import NorthIndianChart from "../components/NorthIndianChart.js";
import Progress from "../components/Progress.js";
import Reading from "../components/Reading.js";
import Steps from "../components/Steps.js";
import { PLANETS, SIGNS, buildChart, validateChart } from "../lib/chart.js";

const FIRST_MESSAGE = "Please give me the full reading of my chart.";
const TIME_PATTERN = "([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?";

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
    <section className="cloth">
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
    <section className="editor-card">
      <div className="cloth">
        <NorthIndianChart chart={built.chart} title={chartTitle(name)} />
      </div>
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
    <details className="positions-box">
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

// Split a saved reading back into its four parts (sections 1-2, 3-5, 6-8, 9-10), so a preview that is reopened can be completed.
function partsFromText(text) {
  const out = ["", "", "", ""];
  for (const block of String(text ?? "").split(/\n(?=## \d+\. )/)) {
    const m = block.match(/^## (\d+)\./);
    if (!m) continue;
    const n = Number(m[1]);
    const i = n <= 2 ? 0 : n <= 5 ? 1 : n <= 8 ? 2 : 3;
    out[i] = out[i] ? `${out[i]}\n\n${block.trim()}` : block.trim();
  }
  return out;
}

// Short stable id for "the same chart", so re-reading it updates one saved reading instead of adding copies.
function chartKey(parts) {
  let h = 5381;
  for (const ch of JSON.stringify(parts)) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

function ErrorNote({ error, code }) {
  return (
    <p className="msg error" role="alert">
      {error}
      {code === "signin" && <> <a href="/signin">Sign in</a></>}
      {code === "payment" && <> <a href="/store">Buy credits</a></>}
    </p>
  );
}

function Spinner() {
  return <span className="spin" aria-hidden="true" />;
}

const INTERRUPTED = "[The reading was interrupted.";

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
  const [editing, setEditing] = useState(false); // reopen the form after charts exist
  const [asideChart, setAsideChart] = useState("D1");
  const endRef = useRef(null);
  const [me, setMe] = useState(undefined); // undefined = not checked yet, null = signed out
  const [googleOn, setGoogleOn] = useState(false);
  const [emailOn, setEmailOn] = useState(false);
  const [errorCode, setErrorCode] = useState(""); // "signin" | "payment" | "limit" from the server
  const [paywall, setPaywall] = useState(false);
  const [previewN, setPreviewN] = useState(0); // free preview parts (0 = none: the reading is paid for as a whole)
  const [unlocking, setUnlocking] = useState(false); // writing the parts after the preview
  const [full, setFull] = useState(true); // the whole reading is available (false while only the free preview exists)
  const partsAtOnce = useRef(4); // how many parts of a reading are written at the same time (set by the server)
  const [teaser, setTeaser] = useState(false); // signed-out visitors get the first part of the reading free
  const [teaserMode, setTeaserMode] = useState(false); // this reading is the signed-out first part
  const [gated, setGated] = useState(false); // sign-in required for readings (credits on, or REQUIRE_LOGIN)
  const [saved, setSaved] = useState(""); // "", "saving", "saved", "failed"

  useEffect(() => {
    if (!error) setErrorCode("");
  }, [error]);

  function refreshMe() {
    return fetch("/api/me")
      .then((r) => r.json())
      .then((d) => { setMe(d.user ? { ...d.user, balance: d.balance, admin: d.admin } : null); setGoogleOn(d.google); setEmailOn(Boolean(d.email)); setPaywall(d.paywall); setGated(Boolean(d.loginRequired)); setTeaser(Boolean(d.teaser)); if (d.partsAtOnce) partsAtOnce.current = d.partsAtOnce; setPreviewN(d.previewParts || 0); })
      .catch(() => setMe(null));
  }
  useEffect(() => { refreshMe(); }, []);

  // Signing in leaves the page, so keep the birth details for the trip and calculate again when the person returns.
  const [autoCalc, setAutoCalc] = useState(false);
  useEffect(() => {
    if (me === undefined) return;
    try {
      if (me === null) {
        if (mode === "birth" && charts && chosen) sessionStorage.setItem("kr_pending", JSON.stringify({ birth, chosen, gender, nodeType }));
        return;
      }
      const raw = sessionStorage.getItem("kr_pending");
      if (!raw || charts) return;
      sessionStorage.removeItem("kr_pending");
      const v = JSON.parse(raw);
      if (!v?.birth || !v?.chosen) return;
      setMode("birth"); setBirth(v.birth); setChosen(v.chosen); setGender(v.gender ?? "unspecified"); setNodeType(v.nodeType ?? "mean");
      setAutoCalc(true);
    } catch {}
  }, [me, charts, chosen, birth, gender, nodeType, mode]);
  useEffect(() => {
    if (autoCalc) { setAutoCalc(false); calculate(); }
  }, [autoCalc]);

  // Open a saved reading from "My readings" (?reading=<id>)
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("reading");
    if (!id) return;
    fetch(`/api/readings/${encodeURIComponent(id)}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(r.status === 401 ? "Sign in to open your saved readings." : "That saved reading was not found.");
        const v = d.reading.data;
        setMode(v.mode ?? "birth");
        setBirth(v.birth);
        setChosen(v.chosen ?? null);
        setGender(v.gender ?? "unspecified");
        setNodeType(v.nodeType ?? "mean");
        setNotes(v.notes ?? { D1: [], D9: [] });
        setCharts(v.charts);
        setComputed(v.computed ?? null);
        setConfirmed(true);
        setMessages(v.messages);
        setFull(v.full ?? true);
        partTexts.current = partsFromText(v.messages?.[1]?.content);
        setPartStates(["done", "done", "done", "done"]);
        setSaved("saved");
        window.history.replaceState(null, "", "/");
      })
      .catch((err) => setError(err.message));
  }, []);

  // Save the finished reading (and later follow-ups) to the signed-in account. Failures never interrupt reading.
  async function saveToAccount(msgs, isFull = full) {
    if (!me || !charts || msgs.length < 2 || !msgs[1].content) return;
    setSaved("saving");
    const place = chosen?.label ?? birth.place;
    try {
      const res = await fetch("/api/readings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: chartKey({ d1: charts.D1, d9: charts.D9, gender, born: [birth.date, birth.time] }),
          title: `Born ${birth.date}${birth.time ? ` ${birth.time}` : ""}${place ? ` · ${place}` : ""}`,
          data: { mode, birth, chosen, gender, nodeType, notes, charts, computed, messages: msgs, full: isFull },
        }),
      });
      setSaved(res.ok ? "saved" : "failed");
    } catch {
      setSaved("failed");
    }
  }

  const can3d = !!charts && !!chart3dFrom({ computed, charts });
  const view3d = () => open3d({ computed, charts, label: computed ? `Born ${born}${chosen?.label ? ` · ${chosen.label}` : ""}` : "Chart read from your image" });
  const d1 = useBuilt(charts?.D1, "D1");
  const d9 = useBuilt(charts?.D9, "D9");
  const canConfirm = d1 && d9 && d1.errors.length === 0 && d9.errors.length === 0;

  const showForm = !charts || editing;
  const inReading = messages.length > 0;
  const step = showForm ? 1 : inReading ? 3 : 2;
  const birthMode = mode === "birth";

  function resetResults() {
    setCharts(null);
    setComputed(null);
    setConfirmed(false);
    setMessages([]);
    setEditing(false);
    setError("");
    setSaved("");
    setTeaserMode(false);
  }

  function switchMode(next) {
    if (next === mode) return;
    setMode(next);
    resetResults();
  }

  function startOver() {
    resetResults();
    setBirth({ date: "", time: "", place: "" });
    setPlaces(null);
    setChosen(null);
    setFile(null);
    window.scrollTo({ top: 0 });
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
      setEditing(false);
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
      if (!res.ok) throw Object.assign(new Error(data.error), { code: data.code });
      const byName = Object.fromEntries(data.charts.map((c) => [c.name, c]));
      if (!byName.D1 || !byName.D9) throw new Error("I could not find both a D1 and a D9 chart in that image.");
      const pick = (c) => ({ lagnaSign: c.lagnaSign, planets: c.planets });
      setCharts({ D1: pick(byName.D1), D9: pick(byName.D9) });
      setComputed(null);
      setNotes({ D1: [...byName.D1.errors, ...byName.D1.warnings], D9: [...byName.D9.errors, ...byName.D9.warnings] });
      setConfirmed(false);
      setMessages([]);
      setEditing(false);
    } catch (err) {
      setError(err.message);
      setErrorCode(err.code ?? "");
    } finally {
      setBusy(null);
    }
  }

  function needSignIn() {
    setError("Please sign in first. It takes a few seconds, and your readings are saved to your account.");
    setErrorCode("signin");
    document.getElementById("signin-panel")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function submit(e) {
    e.preventDefault();
    if (mode === "image") {
      // Reading a chart image uses the AI, so it needs an account. Calculating charts from birth details does not.
      if (gated && me === null) return needSignIn();
      return extract();
    }
    if (!chosen) return setError("Search for the place of birth and pick the right match from the list.");
    return calculate();
  }

  async function stream(url, payload, onText) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    if (!res.ok) {
      const d = await res.json();
      throw Object.assign(new Error(d.error), { code: d.code });
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
      if (text.includes(INTERRUPTED)) break; // the server's note that the AI stopped part-way
      onText(text);
    }
    if (text.includes(INTERRUPTED)) {
      await reader.cancel().catch(() => {});
      throw Object.assign(new Error("The AI stopped part-way through this section."), { code: "interrupted" });
    }
    return res.headers.get("X-Cache"); // "hit" when the server reused a saved answer
  }

  function chartPayload(history, part, fresh) {
    return {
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
      ...(part ? { part } : {}),
      ...(fresh ? { fresh: true } : {}),
    };
  }

  async function ask(history) {
    setBusy("reply");
    setError("");
    const payload = chartPayload(history);
    const withReply = (t) => setMessages([...history, { role: "assistant", content: t }]);
    try {
      withReply("");
      let finalText = "";
      await stream("/api/chat", payload, (t) => { finalText = t; withReply(t); });
      saveToAccount([...history, { role: "assistant", content: finalText }]);
      if (paywall) refreshMe();
    } catch (err) {
      if (history.length === 1) {
        setMessages([]); // a failed first reading goes back to the "give me the reading" button
        setConfirmed(false);
      } else {
        // Drop the unanswered question so the next one doesn't create two user turns in a row, and give it back to the box.
        setMessages(history.slice(0, -1));
        setQuestion(history[history.length - 1].content);
      }
      setError(err.message);
      setErrorCode(err.code ?? "");
    } finally {
      setBusy(null);
      if (history.length > 1) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }

  // The full reading is written as 4 requests at the same time and stitched together in order.
  const PARTS = [1, 2, 3, 4];
  const partTexts = useRef(["", "", "", ""]);
  const [failedParts, setFailedParts] = useState([]);
  const [fromCache, setFromCache] = useState(false); // the whole reading was reused from an earlier one
  const [partStates, setPartStates] = useState(["waiting", "waiting", "waiting", "waiting"]);
  const setPart = (part, state) => setPartStates((prev) => prev.map((v, i) => (i === part - 1 ? state : v)));

  const publish = () => {
    const text = partTexts.current.filter(Boolean).join("\n\n");
    setMessages([{ role: "user", content: FIRST_MESSAGE }, { role: "assistant", content: text }]);
  };

  async function writeParts(parts, fresh = false) {
    setBusy("reply");
    setError("");
    setFailedParts([]);
    const first = [{ role: "user", content: FIRST_MESSAGE }];
    const failed = [];
    const hits = [];
    // Parts are written PARTS_AT_ONCE at a time (default all four). With fewer, the others start a little later, which keeps
    // the AI's per-minute limit from being hit. If the daily limit is used up, the remaining parts are not tried.
    let next = 0;
    let stopped = false;
    const runPart = async (part) => {
      setPart(part, "waiting");
      try {
        let cache;
        // A section cut off part-way is thrown away and written again (up to twice) rather than kept half-finished.
        for (let attempt = 0; ; attempt++) {
          partTexts.current[part - 1] = "";
          publish();
          let began = false;
          try {
            cache = await stream("/api/chat", chartPayload(first, part, fresh), (t) => {
              partTexts.current[part - 1] = t;
              if (!began && t) {
                began = true;
                setPart(part, "writing");
              }
              publish();
            });
            break;
          } catch (err) {
            partTexts.current[part - 1] = "";
            publish();
            if (err.code !== "interrupted" || attempt >= 2) throw err;
            setPart(part, "waiting");
            await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
          }
        }
        hits.push(cache === "hit");
        setPart(part, "done");
      } catch (err) {
        setPart(part, "error");
        failed.push(part);
        setError(err.message);
        setErrorCode(err.code ?? "");
        if (err.code === "quota") stopped = true;
      }
    };
    const worker = async (delayMs) => {
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      while (!stopped && next < parts.length) await runPart(parts[next++]);
    };
    const workers = Math.min(partsAtOnce.current, parts.length);
    await Promise.all(Array.from({ length: workers }, (_, i) => worker(workers < PARTS.length ? i * 2500 : 0)));
    for (const part of parts.slice(next)) {
      setPart(part, "error");
      failed.push(part);
    }
    setFailedParts(failed.sort());
    setFromCache(parts.length === PARTS.length && failed.length === 0 && hits.every(Boolean));
    if (partTexts.current.every((t) => !t)) {
      // nothing came back at all: return to the "give me the reading" button
      setMessages([]);
      setConfirmed(false);
    }
    setBusy(null);
    const complete = partTexts.current.every(Boolean); // all four parts exist (false while only the free preview is written)
    if (complete) setFull(true);
    if (failed.length === 0) {
      const text = partTexts.current.filter(Boolean).join("\n\n");
      saveToAccount([{ role: "user", content: FIRST_MESSAGE }, { role: "assistant", content: text }], complete);
    }
  }

  const startReading = async (fresh = false) => {
    if (gated && me === null) {
      if (!teaser) return needSignIn();
      // Not signed in: write only the first part for free, then ask them to sign in for the rest.
      setError("");
      setConfirmed(true);
      setFromCache(false);
      setTeaserMode(true);
      partTexts.current = ["", "", "", ""];
      setUnlocking(false);
      setFull(false);
      setMessages([{ role: "user", content: FIRST_MESSAGE }, { role: "assistant", content: "" }]);
      window.scrollTo({ top: 0, behavior: "smooth" });
      writeParts([1]);
      return;
    }
    if (gated) {
      // Count this reading against the account (a credit when credits are on, otherwise the daily allowance). Free if this chart was already counted.
      setBusy("reply");
      setError("");
      try {
        const res = await fetch("/api/billing/unlock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...chartPayload([{ role: "user", content: FIRST_MESSAGE }]), scope: previewN ? "preview" : "full" }) });
        const d = await res.json();
        if (!res.ok) throw Object.assign(new Error(d.error), { code: d.code });
        refreshMe();
      } catch (err) {
        setBusy(null);
        setError(err.message);
        setErrorCode(err.code ?? "");
        return;
      }
    }
    setConfirmed(true);
    setFromCache(false);
    partTexts.current = ["", "", "", ""];
    setUnlocking(false);
    setFull(!(gated && previewN)); // with a free preview, only the first parts are written until the rest is unlocked
    setMessages([{ role: "user", content: FIRST_MESSAGE }, { role: "assistant", content: "" }]);
    window.scrollTo({ top: 0, behavior: "smooth" });
    writeParts(gated && previewN ? PARTS.slice(0, previewN) : PARTS, fresh === true);
  };

  // Pay one reading credit to write the parts after the free preview.
  const unlockRest = async () => {
    setBusy("reply");
    setError("");
    try {
      const res = await fetch("/api/billing/unlock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...chartPayload([{ role: "user", content: FIRST_MESSAGE }]), scope: "full" }) });
      const d = await res.json();
      if (!res.ok) throw Object.assign(new Error(d.error), { code: d.code });
      refreshMe();
    } catch (err) {
      setBusy(null);
      setError(err.message);
      setErrorCode(err.code ?? "");
      return;
    }
    setUnlocking(true);
    writeParts(PARTS.slice(previewN));
  };

  const send = (e) => {
    e.preventDefault();
    if (!question.trim() || busy) return;
    const history = [...messages, { role: "user", content: question.trim() }];
    setQuestion("");
    ask(history);
  };

  const reading = messages[1]?.content ?? "";
  const followUps = [];
  for (let i = 2; i < messages.length; i += 2) followUps.push({ q: messages[i], a: messages[i + 1] });
  const readingStreaming = busy === "reply" && messages.length === 2;
  const partsMissing = !readingStreaming && messages.length === 2 && failedParts.length > 0;
  const born = `${birth.date}${birth.time ? ` at ${birth.time}` : ""}`;

  const asideBuilt = asideChart === "D1" ? d1 : d9;
  const aside = inReading && asideBuilt && (
    <div className="aside-chart">
      <div className="cloth">
        <NorthIndianChart chart={asideBuilt.chart} title={chartTitle(asideChart)} />
        <div className="chart-switch" role="group" aria-label="Choose chart">
          {["D1", "D9"].map((n) => (
            <button key={n} type="button" aria-pressed={asideChart === n} onClick={() => setAsideChart(n)}>{n === "D1" ? "Lagna D1" : "Navamsa D9"}</button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <header className="masthead">
        <div className="masthead-in">
          <p className="brand"><span lang="hi" className="brand-hi">कुण्डली</span> Vedic Reader</p>
          <AccountBar me={me} paywall={paywall} />
          <Steps current={step} onEditDetails={charts && !editing && !inReading ? () => setEditing(true) : undefined} />
        </div>
      </header>

      <main className={inReading ? "wide" : undefined}>
        {showForm && (
          <>
            <section className="intro">
              <h1>Your birth chart, read in depth</h1>
              <p className="lede">Enter your birth details and the app calculates your Lagna (D1) and Navamsa (D9) charts, then writes a Vedic reading you can ask questions about.</p>
            </section>

            {gated && me === null && !birthMode && <SignInPanel google={googleOn} email={emailOn} note="Reading a chart image needs an account. Calculating charts from birth details is free without one." />}

            <div className="tabs" role="tablist" aria-label="How to start">
              <button type="button" role="tab" aria-selected={birthMode} className="tab" onClick={() => switchMode("birth")}>From birth details</button>
              <button type="button" role="tab" aria-selected={!birthMode} className="tab" onClick={() => switchMode("image")}>From a chart image</button>
            </div>

            <form className="form" onSubmit={submit}>
              <fieldset>
                <legend>{birthMode ? "When were you born?" : "Your details"}</legend>
                <div className="grid">
                  <label>Date of birth<input type="date" required value={birth.date} onChange={(e) => setBirth({ ...birth, date: e.target.value })} /></label>
                  <label>
                    {birthMode ? "Time of birth (24-hour)" : "Time of birth (optional, 24-hour)"}
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="e.g. 1430 or 143045"
                      pattern={TIME_PATTERN}
                      title="Type 4 or 6 digits in 24-hour time: 1430, or 143045 with seconds"
                      required={birthMode}
                      value={birth.time}
                      onChange={(e) => setBirth({ ...birth, time: formatTimeInput(e.target.value) })}
                      onBlur={() => setBirth((b) => ({ ...b, time: padTimeInput(b.time) }))}
                    />
                    <span className="hint">Type the digits only: 1430 for 2:30 pm, or 143045 with seconds. Colons are added for you. Seconds can change the D9 lagna.</span>
                  </label>
                  <label>
                    Gender (optional)
                    <select value={gender} onChange={(e) => setGender(e.target.value)}>
                      <option value="unspecified">Prefer not to say</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                    </select>
                    <span className="hint">Used only for the marriage and relationship section.</span>
                  </label>
                </div>
              </fieldset>

              {birthMode && (
                <fieldset>
                  <legend>Where were you born?</legend>
                  <div className="place-row">
                    <label>
                      Place of birth
                      <input
                        type="text"
                        placeholder="City, or City, State"
                        required={!chosen}
                        value={birth.place}
                        onChange={(e) => {
                          setBirth({ ...birth, place: e.target.value });
                          setChosen(null);
                          setPlaces(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            if (birth.place.trim().length > 1) findPlace();
                          }
                        }}
                      />
                    </label>
                    <button type="button" className="secondary" onClick={findPlace} disabled={busy === "search" || birth.place.trim().length < 2}>
                      {busy === "search" ? <><Spinner /> Searching</> : "Find place"}
                    </button>
                  </div>
                  {places && places.length === 0 && <p className="msg warn">No place found. Try just the city name (for example “Chennai”), or enter its coordinates below.</p>}
                  {places && places.length > 0 && (
                    <div className="place-list" role="radiogroup" aria-label="Matching places">
                      <p className="hint">Pick the right place</p>
                      {places.map((p, i) => (
                        <label key={i} className="place">
                          <input type="radio" name="place" checked={chosen === p} onChange={() => setChosen(p)} />
                          <span>{p.label} <small>{p.latitude.toFixed(2)}, {p.longitude.toFixed(2)} · {p.timezone}</small></span>
                        </label>
                      ))}
                    </div>
                  )}
                  {chosen && !chosen.label.startsWith("Custom") && <p className="chosen">Using {chosen.label}</p>}
                  <details className="advanced" open={chosen?.label.startsWith("Custom")}>
                    <summary>Can’t find your place? Enter coordinates</summary>
                    <div className="grid">
                      <label>Latitude (north is +)<input type="text" inputMode="decimal" placeholder="e.g. 13.08" value={manual.lat} onChange={(e) => setManual({ ...manual, lat: e.target.value })} /></label>
                      <label>Longitude (east is +)<input type="text" inputMode="decimal" placeholder="e.g. 80.27" value={manual.lon} onChange={(e) => setManual({ ...manual, lon: e.target.value })} /></label>
                      <label>Time zone<input type="text" placeholder="Asia/Kolkata" value={manual.tz} onChange={(e) => setManual({ ...manual, tz: e.target.value })} /></label>
                    </div>
                    <button type="button" className="secondary" onClick={applyManualPlace}>Use these coordinates</button>
                    <p className="fine">Find coordinates by right-clicking the place in Google Maps. For India the time zone is Asia/Kolkata.</p>
                    {chosen?.label.startsWith("Custom") && <p className="chosen">Using {chosen.label}, {chosen.timezone}</p>}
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
                </fieldset>
              )}

              {!birthMode && (
                <fieldset>
                  <legend>Your chart image</legend>
                  <label>
                    D1 and D9 side by side, North Indian style
                    <input type="file" accept="image/png,image/jpeg,image/webp" required onChange={(e) => setFile(e.target.files[0])} />
                  </label>
                  <p className="fine">The image is read once to find the planets; you check the result before the reading starts.</p>
                </fieldset>
              )}

              {error && <ErrorNote error={error} code={errorCode} />}

              <div className="actions">
                <button type="submit" disabled={busy === "extract" || busy === "compute"}>
                  {busy === "compute" ? <><Spinner /> Calculating</>
                    : busy === "extract" ? <><Spinner /> Reading your chart</>
                    : birthMode ? (charts ? "Recalculate my charts" : "Calculate my charts")
                    : charts ? "Read the image again" : "Read my chart"}
                </button>
                {charts && <button type="button" className="ghost-btn" onClick={() => setEditing(false)}>Keep current charts</button>}
              </div>
            </form>
          </>
        )}

        {!showForm && !inReading && (
          <>
            <div className="summary-bar">
              <p>{computed ? <>Born {born} · {chosen?.label}</> : "Charts read from your image"}</p>
              <span className="bar-actions">
                {can3d && <button type="button" className="link" onClick={view3d}>View in 3D</button>}
                <button type="button" className="link" onClick={() => setEditing(true)}>Change details</button>
              </span>
            </div>
            {error && <ErrorNote error={error} code={errorCode} />}

            {computed ? (
              <>
                <section className="intro">
                  <h1>Your charts</h1>
                  <p className="lede">
                    Calculated for {born} ({computed.birth.zone}, UTC{computed.birth.offset}). Lahiri ayanamsa {computed.ayanamsa}°, {computed.nodeType} node.
                  </p>
                </section>
                {computed.closeCalls?.length > 0 && (
                  <div className="msg warn" role="note">
                    <strong>Check your birth time.</strong>
                    {computed.closeCalls.map((c, i) => <p key={i}>{c.message}</p>)}
                  </div>
                )}
                <div className="charts">
                  <ChartView name="D1" input={charts.D1} />
                  <ChartView name="D9" input={charts.D9} />
                </div>
                <PositionsTable details={computed.details} />
              </>
            ) : (
              <>
                <section className="intro">
                  <h1>Is this your chart?</h1>
                  <p className="lede">Compare this with your original. Fix any planet that is in the wrong house, then confirm.</p>
                </section>
                <div className="charts">
                  <ChartEditor name="D1" input={charts.D1} setInput={(v) => setCharts({ ...charts, D1: v })} extractNotes={notes.D1} />
                  <ChartEditor name="D9" input={charts.D9} setInput={(v) => setCharts({ ...charts, D9: v })} extractNotes={notes.D9} />
                </div>
              </>
            )}

            {gated && me === null && <SignInPanel google={googleOn} email={emailOn} note="Your charts are ready. Sign in to get the written reading. It takes a few seconds, and your birth details are kept." />}

            <div className="actions">
              <button type="button" onClick={() => startReading()} disabled={Boolean(busy) || (!computed && !canConfirm)}>
                {computed ? "Give me the reading" : canConfirm ? "Yes, this is my chart: give me the reading" : "Fix the errors above to continue"}
              </button>
            </div>
          </>
        )}

        {inReading && (
          <>
            <div className="summary-bar">
              <p>
                {computed ? <>Born {born} · {chosen?.label}</> : "Reading for the chart you confirmed"}
                {fromCache && <span className="saved-note"> · Reused from your earlier reading</span>}
                {saved === "saved" && <span className="saved-note"> · Saved to your account</span>}
                {saved === "failed" && <span className="saved-note"> · Could not save to your account</span>}
              </p>
              <span className="bar-actions">
                {fromCache && !busy && (
                  <button type="button" className="link" onClick={() => startReading(true)}>Write a fresh reading</button>
                )}
                {can3d && <button type="button" className="link" onClick={view3d}>View in 3D</button>}
                <button type="button" className="link" onClick={() => window.print()}>Print or save as PDF</button>
                <button type="button" className="link" onClick={startOver}>Start over</button>
              </span>
            </div>

            <Reading text={reading} streaming={readingStreaming} aside={aside} progress={readingStreaming ? <Progress states={previewN && !unlocking ? partStates.slice(0, previewN) : partStates} /> : null} />

            {teaserMode && me === null && !busy && messages.length === 2 && reading && failedParts.length === 0 && (
              <SignInPanel google={googleOn} email={emailOn} title="Sign in to read the rest" note="That was the first part of your reading. Sign in to read the rest: your career, relationships, health, timing and remedies. It takes a few seconds, and your birth details are kept." />
            )}

            {previewN > 0 && !full && !busy && messages.length === 2 && reading && failedParts.length === 0 && (
              <div className="msg unlock" role="region" aria-label="Unlock the rest of your reading">
                <p><strong>That was your free preview.</strong> The rest of your reading covers health tendencies, dasha and timing, spiritual and karmic themes, remedies and the synthesis.</p>
                <button type="button" onClick={unlockRest}>Unlock the full reading (1 reading credit)</button>
              </div>
            )}

            {partsMissing && (
              <div className="msg warn retry">
                <p>Some sections could not be written. The rest of your reading is complete.</p>
                <button type="button" className="secondary" onClick={() => writeParts(failedParts)}>Write the missing sections</button>
              </div>
            )}

            {followUps.length > 0 && (
              <section className="followups" aria-label="Your questions">
                {followUps.map((f, i) => (
                  <div key={i} className="qa">
                    <p className="q">{f.q.content}</p>
                    {f.a && (f.a.content ? <ReactMarkdown>{f.a.content}</ReactMarkdown> : <p className="writing" role="status">Thinking…</p>)}
                  </div>
                ))}
              </section>
            )}

            {error && <ErrorNote error={error} code={errorCode} />}
            <p className="fine disclaimer">Readings are for guidance and reflection, not certainty about health, money or relationships.</p>
            <div ref={endRef} />

            <form className="ask" onSubmit={send} hidden={teaserMode && me === null}>
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={readingStreaming ? "You can ask once the reading is complete" : "Ask about your chart, e.g. “When is a good time for a career change?”"}
                maxLength={2000}
                disabled={Boolean(busy)}
                aria-label="Your question"
              />
              <button type="submit" disabled={Boolean(busy) || !question.trim()}>{busy === "reply" ? <Spinner /> : "Ask"}</button>
            </form>
          </>
        )}
      </main>
    </>
  );
}
