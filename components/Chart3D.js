"use client";
// Interactive 3D birth chart. three.js is loaded only when this component mounts, so no other page pays for it.
import { useEffect, useRef, useState } from "react";
import {
  SIGN_INFO, ELEMENT_COLORS, PLANET_INFO, describePlanet, houseOf, lagnaSignIndex, signIndexOf, signOfHouse,
} from "../lib/chart3d.js";

const ORDER = ["Su", "Mo", "Ma", "Me", "Ju", "Ve", "Sa", "Ra", "Ke"];
const R_IN = 5.55, R_OUT = 7.25, H = 0.12;
const SYMBOL_FONT = '"Segoe UI Symbol","Apple Symbols","Noto Sans Symbols",sans-serif';
const hex = (c) => "#" + c.toString(16).padStart(6, "0");
const fmt = (p) => `${p.deg}\u00B0${String(p.min).padStart(2, "0")}\u2032`;
const VIEWS = { top: [0, 22, 0.01], tilt: [0, 12.5, 14.5], side: [0, 4, 19.5] };

export default function Chart3D({ chart }) {
  const canvasRef = useRef(null);
  const api = useRef(null);           // functions the scene exposes to React
  const onPickRef = useRef(null);
  const [selected, setSelected] = useState(null);
  const [spin, setSpin] = useState(false);
  const [tip, setTip] = useState(null);
  const [gl, setGl] = useState("loading"); // loading | ok | unsupported
  onPickRef.current = (code) => setSelected((cur) => (code && code !== cur ? code : null));

  // Build the scene once per chart.
  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      const THREE = await import("three");
      const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
      try { await document.fonts.load('600 34px Mukta'); await document.fonts.ready; } catch {}
      if (disposed || !canvasRef.current) return;
      const canvas = canvasRef.current;
      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      } catch {
        setGl("unsupported");
        return;
      }
      setGl("ok");
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
      camera.position.set(...VIEWS.tilt);
      const controls = new OrbitControls(camera, canvas);
      Object.assign(controls, { enableDamping: !reduce, dampingFactor: 0.08, minDistance: 6, maxDistance: 34, maxPolarAngle: Math.PI / 2 + 0.3, rotateSpeed: 0.8, autoRotateSpeed: 0.7 });

      const lagnaLon = chart.lagna.lon, lagnaSign = lagnaSignIndex(chart);
      const ang = (L) => ((L - lagnaLon) * Math.PI) / 180;
      const at = (L, r, y = 0) => new THREE.Vector3(-Math.cos(ang(L)) * r, y, Math.sin(ang(L)) * r);
      const disposables = [];
      const track = (o) => { disposables.push(o); return o; };

      scene.add(new THREE.AmbientLight(0xffffff, 0.75));
      const sun = new THREE.PointLight(0xffe2b0, 60, 0, 1.6); sun.position.set(0, 5, 0); scene.add(sun);
      const key = new THREE.DirectionalLight(0xffffff, 0.8); key.position.set(6, 10, 8); scene.add(key);

      { // stars
        const n = 700, a = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, r = 45 + Math.random() * 30, s = Math.sqrt(1 - u * u); a[i * 3] = r * s * Math.cos(t); a[i * 3 + 1] = r * u; a[i * 3 + 2] = r * s * Math.sin(t); }
        const g = track(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.BufferAttribute(a, 3));
        scene.add(new THREE.Points(g, track(new THREE.PointsMaterial({ color: 0xf6e9d2, size: 0.16, transparent: true, opacity: 0.6, sizeAttenuation: true }))));
      }

      function label(lines, w = 320, h = 200, scale = 1.7) {
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        const x = c.getContext("2d"); x.textAlign = "center";
        lines.forEach((l) => { x.font = l.font; x.fillStyle = l.color; x.fillText(l.text, w / 2, l.y); });
        const t = track(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        const s = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })));
        s.scale.set(scale, (scale * h) / w, 1);
        return s;
      }

      // The twelve signs as a ring of houses
      const segs = [];
      for (let s = 0; s < 12; s++) {
        const a0 = ang(s * 30), a1 = ang((s + 1) * 30), n = 20, pts = [];
        const sp = (a, r) => new THREE.Vector2(-Math.cos(a) * r, -Math.sin(a) * r);
        for (let i = 0; i <= n; i++) pts.push(sp(a0 + ((a1 - a0) * i) / n, R_OUT));
        for (let i = n; i >= 0; i--) pts.push(sp(a0 + ((a1 - a0) * i) / n, R_IN));
        const geo = track(new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: H, bevelEnabled: false }));
        geo.rotateX(-Math.PI / 2);
        const col = ELEMENT_COLORS[SIGN_INFO[s][2]];
        const mat = track(new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.14, transparent: true, opacity: 0.5, roughness: 0.85, metalness: 0 }));
        scene.add(new THREE.Mesh(geo, mat));
        const edges = new THREE.LineSegments(track(new THREE.EdgesGeometry(geo, 20)), track(new THREE.LineBasicMaterial({ color: 0xf6e9d2, transparent: true, opacity: 0.28 })));
        scene.add(edges);
        const house = ((s - lagnaSign + 12) % 12) + 1, mid = (s + 0.5) * 30;
        const lab = label([
          { text: SIGN_INFO[s][1] + "\uFE0E", font: `62px ${SYMBOL_FONT}`, color: "#f6e9d2", y: 76 },
          { text: SIGN_INFO[s][0], font: "600 34px Mukta, sans-serif", color: "#f6e9d2", y: 122 },
          { text: "House " + house, font: "600 30px Mukta, sans-serif", color: "#e3b866", y: 164 },
        ], 320, 200, 2.0);
        lab.position.copy(at(mid, (R_IN + R_OUT) / 2, 0.62)); scene.add(lab);
        segs.push({ mat, edges, house });
      }

      { // ascendant marker
        const m = new THREE.Mesh(track(new THREE.ConeGeometry(0.2, 0.6, 16)), track(new THREE.MeshStandardMaterial({ color: 0xe3b866, emissive: 0xe3b866, emissiveIntensity: 0.5 })));
        m.position.copy(at(lagnaLon, R_OUT + 0.45, 0.2)); m.lookAt(at(lagnaLon, R_OUT - 1, 0.2)); m.rotateX(Math.PI / 2); scene.add(m);
        const l = label([{ text: "Lagna " + fmt(chart.lagna), font: "700 40px Mukta, sans-serif", color: "#e3b866", y: 50 }], 360, 80, 1.9);
        l.position.copy(at(lagnaLon, R_OUT + 1.35, 0.2)); scene.add(l);
        scene.add(new THREE.Line(track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.12, 0), at(lagnaLon, R_OUT, 0.12)])), track(new THREE.LineBasicMaterial({ color: 0xe3b866, transparent: true, opacity: 0.55 }))));
      }

      // orbit guides and the native at the centre
      [...new Set(ORDER.map((k) => PLANET_INFO[k].orbit))].forEach((r) => {
        const pts = []; for (let i = 0; i <= 128; i++) { const a = (i / 128) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, 0.45, Math.sin(a) * r)); }
        scene.add(new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(pts)), track(new THREE.LineBasicMaterial({ color: 0xf6e9d2, transparent: true, opacity: 0.1 }))));
      });
      const earth = new THREE.Mesh(track(new THREE.SphereGeometry(0.3, 32, 24)), track(new THREE.MeshStandardMaterial({ color: 0x4f9fb8, emissive: 0x1d4b5e, emissiveIntensity: 0.6, roughness: 0.6 })));
      earth.position.y = 0.45; scene.add(earth);
      const you = label([{ text: "You", font: "600 38px Mukta, sans-serif", color: "#9ed3e2", y: 48 }], 200, 70, 1.1); you.position.set(0, 1.0, 0); scene.add(you);

      // planets
      const bodies = {}, hits = [];
      chart.planets.forEach((p) => {
        const d = PLANET_INFO[p.code], pos = at(p.lon, d.orbit, 0.45);
        const mesh = new THREE.Mesh(track(new THREE.SphereGeometry(d.r, 40, 28)), track(new THREE.MeshStandardMaterial({ color: d.color, emissive: d.color, emissiveIntensity: 0.5, roughness: 0.45, metalness: 0.1 })));
        mesh.position.copy(pos); scene.add(mesh);
        const halo = new THREE.Mesh(track(new THREE.RingGeometry(d.r * 1.5, d.r * 1.75, 48)), track(new THREE.MeshBasicMaterial({ color: 0xe3b866, side: THREE.DoubleSide, transparent: true, opacity: 0 })));
        halo.position.copy(pos); scene.add(halo);
        const hit = new THREE.Mesh(track(new THREE.SphereGeometry(Math.max(d.r * 2.2, 0.55), 12, 8)), track(new THREE.MeshBasicMaterial({ visible: false })));
        hit.position.copy(pos); hit.userData.code = p.code; scene.add(hit); hits.push(hit);
        scene.add(new THREE.Line(track(new THREE.BufferGeometry().setFromPoints([pos, at(p.lon, R_IN, 0.1)])), track(new THREE.LineBasicMaterial({ color: d.color, transparent: true, opacity: 0.35 }))));
        const dot = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 10, 8)), track(new THREE.MeshBasicMaterial({ color: d.color }))); dot.position.copy(at(p.lon, R_IN, 0.12)); scene.add(dot);
        const tag = label([{ text: d.glyph + "\uFE0E" + (p.retro ? " R" : ""), font: `600 44px ${SYMBOL_FONT}`, color: "#f6e9d2", y: 50 }], 220, 70, 1.2);
        tag.position.copy(pos).add(new THREE.Vector3(0, d.r + 0.42, 0)); scene.add(tag);
        bodies[p.code] = { p, d, mesh, halo };
      });
      { const ra = chart.planets.find((p) => p.code === "Ra"), ke = chart.planets.find((p) => p.code === "Ke");
        const line = new THREE.Line(track(new THREE.BufferGeometry().setFromPoints([at(ra.lon, PLANET_INFO.Ra.orbit, 0.45), at(ke.lon, PLANET_INFO.Ke.orbit, 0.45)])), track(new THREE.LineDashedMaterial({ color: 0x8e78d0, dashSize: 0.22, gapSize: 0.16, transparent: true, opacity: 0.55 })));
        line.computeLineDistances(); scene.add(line); }

      // highlight the selected planet, the house it sits in and the houses it looks at
      function highlight(code) {
        segs.forEach((s) => { s.mat.emissiveIntensity = 0.14; s.mat.opacity = 0.5; s.edges.material.color.set(0xf6e9d2); s.edges.material.opacity = 0.28; });
        Object.values(bodies).forEach((b) => { b.halo.material.opacity = 0; b.mesh.scale.setScalar(1); });
        if (!code || !bodies[code]) return;
        const info = describePlanet(chart, code), b = bodies[code];
        b.halo.material.opacity = 0.95; b.mesh.scale.setScalar(1.25);
        const own = segs.find((s) => s.house === info.house); own.edges.material.color.set(0xe3b866); own.edges.material.opacity = 1; own.mat.emissiveIntensity = 0.38;
        info.aspects.forEach((a) => { const s = segs.find((x) => x.house === a.house); s.mat.emissiveIntensity = 0.62; s.mat.opacity = 0.82; });
      }

      // pointer: hover tip, click (not drag) to select
      const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let down = null;
      const pick = (e) => { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); const h = ray.intersectObjects(hits, false)[0]; return h ? h.object.userData.code : null; };
      const onDown = (e) => { down = { x: e.clientX, y: e.clientY }; canvas.style.cursor = "grabbing"; };
      const onUp = (e) => { canvas.style.cursor = ""; if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5 && e.target === canvas) onPickRef.current(pick(e)); down = null; };
      const onMove = (e) => {
        if (down) { setTip(null); return; }
        const c = pick(e);
        if (c) { const p = bodies[c].p, r = canvas.getBoundingClientRect(); setTip({ x: e.clientX - r.left, y: e.clientY - r.top, text: `${p.name}, ${SIGN_INFO[signIndexOf(p.lon)][0]} ${fmt(p)}, house ${houseOf(chart, p.lon)}` }); canvas.style.cursor = "pointer"; }
        else { setTip(null); canvas.style.cursor = ""; }
      };
      const onLeave = () => setTip(null);
      canvas.addEventListener("pointerdown", onDown); addEventListener("pointerup", onUp);
      canvas.addEventListener("pointermove", onMove); canvas.addEventListener("pointerleave", onLeave);

      let tween = null;
      const view = (name) => { const to = new THREE.Vector3(...VIEWS[name]); if (reduce) { camera.position.copy(to); controls.update(); return; } tween = { from: camera.position.clone(), to, t0: performance.now() }; };

      function resize() { const r = canvas.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(r.height, 1); camera.zoom = Math.min(1, camera.aspect / 1.25); camera.updateProjectionMatrix(); }
      const ro = new ResizeObserver(resize); ro.observe(canvas); resize();
      renderer.setAnimationLoop(() => {
        if (tween) { const k = Math.min(1, (performance.now() - tween.t0) / 700), e = 1 - Math.pow(1 - k, 3); camera.position.lerpVectors(tween.from, tween.to, e); if (k >= 1) tween = null; }
        if (!reduce) Object.values(bodies).forEach((b) => { b.mesh.rotation.y += 0.004; });
        controls.update(); renderer.render(scene, camera);
      });

      api.current = { highlight, view, setSpin: (on) => { controls.autoRotate = on; } };
      window.__k3d = api.current; // used by automated screenshots
      setSelected((s) => s); // trigger the highlight effect once the scene exists

      cleanup = () => {
        renderer.setAnimationLoop(null); ro.disconnect();
        canvas.removeEventListener("pointerdown", onDown); removeEventListener("pointerup", onUp);
        canvas.removeEventListener("pointermove", onMove); canvas.removeEventListener("pointerleave", onLeave);
        controls.dispose(); disposables.forEach((o) => o.dispose?.()); renderer.dispose();
        api.current = null; delete window.__k3d;
      };
    })();
    return () => { disposed = true; cleanup(); };
  }, [chart]);

  useEffect(() => { api.current?.highlight(selected); }, [selected, chart, gl]);
  useEffect(() => { api.current?.setSpin(spin); }, [spin, gl]);
  useEffect(() => { setSelected(null); }, [chart]);

  const detail = selected ? describePlanet(chart, selected) : null;
  const moon = chart.planets.find((p) => p.code === "Mo");

  return (
    <div className="k3d-main">
      <div className="k3d-stage">
        <div className="k3d-view">
          <canvas ref={canvasRef} className="k3d-canvas" aria-label="Interactive 3D birth chart. Drag to rotate, scroll to zoom, click a planet for details. The planet list beside it has the same information." />
          <div className="k3d-legend" aria-hidden="true">
            {[["fire", "Fire"], ["earth", "Earth"], ["air", "Air"], ["water", "Water"]].map(([k, n]) => <span key={k}><i style={{ background: hex(ELEMENT_COLORS[k]) }} />{n}</span>)}
          </div>
          {tip && <div className="k3d-tip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>}
          {gl === "loading" && <p className="k3d-status">Loading the 3D view…</p>}
          {gl === "unsupported" && <p className="k3d-status">Your browser could not start 3D graphics. The planet list still shows every position.</p>}
        </div>
        <div className="k3d-bar">
          <div className="k3d-seg" role="group" aria-label="Camera view">
            <button type="button" onClick={() => api.current?.view("top")}>Top view</button>
            <button type="button" onClick={() => api.current?.view("tilt")}>Tilted</button>
            <button type="button" onClick={() => api.current?.view("side")}>Side</button>
            <button type="button" aria-pressed={spin} onClick={() => setSpin((v) => !v)}>Auto-rotate</button>
          </div>
          <span className="k3d-hint">Drag to orbit, scroll to zoom, click a planet</span>
        </div>
      </div>

      <aside className="k3d-side">
        <section className="k3d-panel" aria-live="polite">
          {!detail ? (
            <>
              <h2>Chart at a glance</h2>
              <dl>
                <dt>Lagna</dt><dd>{SIGN_INFO[lagnaSignIndex(chart)][0]} {fmt(chart.lagna)}, {chart.lagna.nak} pada {chart.lagna.pada}</dd>
                <dt>Moon</dt><dd>{SIGN_INFO[signIndexOf(moon.lon)][0]} {fmt(moon)}, {moon.nak}</dd>
                <dt>Planets</dt><dd>Seven grahas and the Rahu–Ketu axis</dd>
              </dl>
              <p className="k3d-note">Click a planet in the 3D view, or pick one from the list, to see its house, nakshatra and aspects.</p>
            </>
          ) : (
            <>
              <h2>
                <span className="k3d-glyph" style={{ color: hex(PLANET_INFO[selected].color) }}>{PLANET_INFO[selected].glyph}{"\uFE0E"}</span>
                {detail.planet.name}
                {detail.planet.retro && <span className="k3d-badge">Retrograde</span>}
                {detail.dignity && <span className="k3d-badge">{detail.dignity}</span>}
              </h2>
              <dl>
                <dt>Position</dt><dd>{detail.sign} {fmt(detail.planet)}{chart.approx ? " (approximate)" : ""}</dd>
                <dt>House</dt><dd>{detail.house} ({detail.sign})</dd>
                <dt>Nakshatra</dt><dd>{detail.planet.nak}, pada {detail.planet.pada}, ruled by {detail.planet.lord}{chart.approx ? " (approximate)" : ""}</dd>
                <dt>Looks at</dt><dd>{detail.aspects.map((a) => `house ${a.house} (${a.sign})`).join(", ")}</dd>
                {detail.mates.length > 0 && (<><dt>With</dt><dd>{detail.mates.join(", ")} in the same sign</dd></>)}
              </dl>
              <p className="k3d-note">Glowing sectors are the houses this planet aspects. The gold outline is the house it sits in.</p>
            </>
          )}
        </section>
        <section className="k3d-panel">
          <ul className="k3d-list">
            {ORDER.map((code) => {
              const p = chart.planets.find((q) => q.code === code), d = PLANET_INFO[code];
              return (
                <li key={code}>
                  <button type="button" aria-pressed={selected === code} onClick={() => setSelected((cur) => (cur === code ? null : code))}>
                    <span className="k3d-g" style={{ color: hex(d.color) }}>{d.glyph}{"\uFE0E"}</span>
                    <span><b>{p.name}</b><small>{SIGN_INFO[signIndexOf(p.lon)][0]} {fmt(p)}{p.retro ? " R" : ""}</small></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </aside>
    </div>
  );
}
