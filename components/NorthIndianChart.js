// Fixed North Indian layout on a 400x400 grid. Houses run counter-clockwise from the top kite.
// poly = cell outline, planets = centre of the planet stack, sign = where the sign number sits.
const CELLS = {
  1: { poly: "200,0 300,100 200,200 100,100", planets: [200, 62], sign: [200, 178] },
  2: { poly: "0,0 200,0 100,100", planets: [100, 36], sign: [100, 84] },
  3: { poly: "0,0 100,100 0,200", planets: [34, 100], sign: [80, 100] },
  4: { poly: "0,200 100,100 200,200 100,300", planets: [78, 200], sign: [172, 200] },
  5: { poly: "0,200 100,300 0,400", planets: [34, 300], sign: [80, 300] },
  6: { poly: "0,400 100,300 200,400", planets: [100, 366], sign: [100, 318] },
  7: { poly: "200,400 100,300 200,200 300,300", planets: [200, 338], sign: [200, 224] },
  8: { poly: "200,400 300,300 400,400", planets: [300, 366], sign: [300, 318] },
  9: { poly: "400,400 300,300 400,200", planets: [366, 300], sign: [320, 300] },
  10: { poly: "400,200 300,300 200,200 300,100", planets: [322, 200], sign: [228, 200] },
  11: { poly: "400,200 300,100 400,0", planets: [366, 100], sign: [320, 100] },
  12: { poly: "400,0 300,100 200,0", planets: [300, 36], sign: [300, 84] },
};

const LINE = 15;

function label(p) {
  const short = p.planet;
  const deg = p.degree != null ? ` ${String(p.degree).padStart(2, "0")}°` : "";
  return `${short}${deg}${p.retrograde ? "*" : ""}`;
}

/** Renders a normalized chart (from buildChart) as an SVG North Indian chart. */
export default function NorthIndianChart({ chart, title }) {
  return (
    <figure className="chart">
      <figcaption>{title ?? chart.name}</figcaption>
      <svg viewBox="-4 -4 408 408" role="img" aria-label={`${title ?? chart.name}, lagna ${chart.lagnaSignName}`}>
        {chart.houses.map((h) => (
          <polygon key={h.house} points={CELLS[h.house].poly} className={h.house === 1 ? "cell lagna" : "cell"} />
        ))}
        {chart.houses.map((h) => {
          const c = CELLS[h.house];
          const startY = c.planets[1] - ((h.planets.length - 1) * LINE) / 2;
          return (
            <g key={h.house}>
              <text x={c.sign[0]} y={c.sign[1]} className="sign" textAnchor="middle" dominantBaseline="central">
                {h.sign}
              </text>
              {h.planets.map((p, i) => (
                <text
                  key={p.planet}
                  x={c.planets[0]}
                  y={startY + i * LINE}
                  className={`planet planet-${p.planet}`}
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  <title>{`${p.name} in ${p.signName}, house ${p.house}`}</title>
                  {label(p)}
                </text>
              ))}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
