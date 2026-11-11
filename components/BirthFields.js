"use client";
import { useState } from "react";
import { formatTimeInput, padTimeInput } from "../lib/time-input.js";

const TIME_PATTERN = "([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?";

/** Date, time and place of birth for one person. `value` = { date, time, place, chosen }. */
export default function BirthFields({ id, title, value, onChange }) {
  const [places, setPlaces] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (patch) => onChange({ ...value, ...patch });

  async function findPlace() {
    setError("");
    setBusy(true);
    set({ chosen: null });
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(value.place)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPlaces(data.places);
      if (data.places.length === 1) onChange({ ...value, chosen: data.places[0] });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="grid">
        <label>Date of birth<input type="date" required value={value.date} onChange={(e) => set({ date: e.target.value })} /></label>
        <label>
          Time of birth (24-hour)
          <input
            type="text"
            inputMode="numeric"
            placeholder="e.g. 1430"
            pattern={TIME_PATTERN}
            title="Type 4 or 6 digits in 24-hour time: 1430, or 143045 with seconds"
            required
            value={value.time}
            onChange={(e) => set({ time: formatTimeInput(e.target.value) })}
            onBlur={() => set({ time: padTimeInput(value.time) })}
          />
        </label>
      </div>
      <div className="place-row">
        <label>
          Place of birth
          <input
            type="text"
            placeholder="City, or City, State"
            required={!value.chosen}
            value={value.place}
            onChange={(e) => { set({ place: e.target.value, chosen: null }); setPlaces(null); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (value.place.trim().length > 1) findPlace(); } }}
          />
        </label>
        <button type="button" className="secondary" onClick={findPlace} disabled={busy || value.place.trim().length < 2}>{busy ? "Searching…" : "Find place"}</button>
      </div>
      {error && <p className="msg error" role="alert">{error}</p>}
      {places && places.length === 0 && <p className="msg warn">No place found. Try just the city name, for example “Chennai”.</p>}
      {places && places.length > 0 && (
        <div className="place-list" role="radiogroup" aria-label={`Matching places for ${title}`}>
          <p className="hint">Pick the right place</p>
          {places.map((p, i) => (
            <label key={i} className="place">
              <input type="radio" name={`place-${id}`} checked={value.chosen === p} onChange={() => set({ chosen: p })} />
              <span>{p.label} <small>{p.latitude.toFixed(2)}, {p.longitude.toFixed(2)} · {p.timezone}</small></span>
            </label>
          ))}
        </div>
      )}
      {value.chosen && <p className="chosen">Using {value.chosen.label}</p>}
    </fieldset>
  );
}
