"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

const PAGES = { "/": "visit", "/match": "match_view", "/signin": "signin_view", "/store": "store_view", "/chart-3d": "chart3d_view" };
const SOURCES = ["ig", "yt", "fb", "wa", "x", "direct", "other"];

// Where did this visit come from? ?src=ig on a link wins; otherwise we recognise Instagram's own browser or a referrer.
function source() {
  try {
    const kept = sessionStorage.getItem("vr_src");
    if (kept) return kept;
    const param = (new URLSearchParams(location.search).get("src") || "").toLowerCase();
    const ref = document.referrer || "";
    let s = "direct";
    if (SOURCES.includes(param)) s = param;
    else if (/Instagram/i.test(navigator.userAgent) || /instagram\.com/i.test(ref)) s = "ig";
    else if (/youtube\.com|youtu\.be/i.test(ref)) s = "yt";
    else if (/facebook\.com|fb\.com/i.test(ref)) s = "fb";
    else if (/wa\.me|whatsapp/i.test(ref)) s = "wa";
    else if (/t\.co|twitter\.com|x\.com/i.test(ref)) s = "x";
    else if (ref && !ref.startsWith(location.origin)) s = "other";
    sessionStorage.setItem("vr_src", s);
    return s;
  } catch {
    return "direct";
  }
}

/** Counts one view of the home, matching, sign-in and Store pages per visit. No cookies, no ids. */
export default function Track() {
  const path = usePathname();
  useEffect(() => {
    const event = PAGES[path];
    if (!event) return;
    try {
      const k = `vr_seen_${event}`;
      if (sessionStorage.getItem(k)) return; // once per visit, not on every refresh or click
      sessionStorage.setItem(k, "1");
    } catch {}
    fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event, src: source() }), keepalive: true }).catch(() => {});
  }, [path]);
  return null;
}
