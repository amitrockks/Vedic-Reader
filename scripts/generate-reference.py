"""
Generates test/fixtures/ephemeris-reference.json from the Swiss Ephemeris (Moshier mode, Lahiri).
Only used to TEST our own pure-JS calculation. Not part of the app.

  python3.12 -m venv .venv && .venv/bin/pip install pyswisseph
  .venv/bin/python scripts/generate-reference.py
"""
import json, random, datetime as dt
import swisseph as swe

swe.set_sid_mode(swe.SIDM_LAHIRI)
FL = swe.FLG_MOSEPH | swe.FLG_SIDEREAL | swe.FLG_SPEED
BODIES = {"Su": swe.SUN, "Mo": swe.MOON, "Ma": swe.MARS, "Me": swe.MERCURY, "Ju": swe.JUPITER,
          "Ve": swe.VENUS, "Sa": swe.SATURN, "Ur": swe.URANUS, "Ne": swe.NEPTUNE, "Pl": swe.PLUTO}

named = [
    ("1995-05-17 08:20", 26.91, 75.79), ("1990-01-15 12:00", 51.51, -0.13), ("1985-07-04 18:45", 40.71, -74.0),
    ("2000-01-01 12:00", 28.61, 77.21), ("1975-03-21 03:10", -33.87, 151.21), ("2024-12-21 22:15", 19.07, 72.88),
    ("1947-08-15 00:00", 13.08, 80.27), ("2010-06-30 23:59", 35.68, 139.69), ("1960-11-11 11:11", -23.55, -46.63),
    ("2026-10-24 07:45", 12.97, 77.59),
]
rng = random.Random(42)
cases = [(d, la, lo) for d, la, lo in named]
for _ in range(45):
    t = dt.datetime(1940, 1, 1) + dt.timedelta(minutes=rng.randrange(0, 90 * 365 * 24 * 60))
    cases.append((t.strftime("%Y-%m-%d %H:%M"), round(rng.uniform(-50, 60), 2), round(rng.uniform(-180, 180), 2)))

out = []
for d, lat, lon in cases:
    t = dt.datetime.strptime(d, "%Y-%m-%d %H:%M")
    jd = swe.julday(t.year, t.month, t.day, t.hour + t.minute / 60)
    row = {"utc": t.strftime("%Y-%m-%dT%H:%M:00Z"), "lat": lat, "lon": lon, "ayanamsa": swe.get_ayanamsa_ut(jd), "planets": {}}
    for k, b in BODIES.items():
        xx, _ = swe.calc_ut(jd, b, FL)
        row["planets"][k] = {"lon": xx[0], "retro": xx[3] < 0}
    row["meanNode"] = swe.calc_ut(jd, swe.MEAN_NODE, FL)[0][0]
    row["trueNode"] = swe.calc_ut(jd, swe.TRUE_NODE, FL)[0][0]
    cusps, ascmc = swe.houses_ex(jd, lat, lon, b"W", swe.FLG_SIDEREAL)
    row["ascendant"] = ascmc[0]
    out.append(row)

json.dump({"source": "Swiss Ephemeris 2.10 (Moshier), Lahiri ayanamsa, sidereal", "cases": out},
          open("test/fixtures/ephemeris-reference.json", "w"), indent=1)
print(len(out), "cases")
