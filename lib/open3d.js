// Hands the chart on screen to the /chart-3d page in a new tab. The chart goes through sessionStorage (this browser tab
// only, never sent anywhere), so it works for signed-out visitors and does not need the reading to be saved first.
export const HANDOFF_KEY = "vr_chart3d";

export function open3d({ computed, charts, label }) {
  try {
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ computed: computed ? { positions: computed.positions, details: computed.details } : null, charts: charts ? { D1: charts.D1 } : null, label }));
  } catch {}
  const win = window.open("/chart-3d", "_blank");
  if (!win) window.location.href = "/chart-3d";
}
