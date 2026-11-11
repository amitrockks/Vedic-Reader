import { ImageResponse } from "next/og";

export const alt = "Vedic Reader: your birth chart, read in depth";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The picture shown when the link is shared on WhatsApp, LinkedIn, X and similar.
export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#2a0f1c", color: "#f6e9d2", padding: "64px 72px", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", width: 640 }}>
          <div style={{ fontSize: 34, color: "#e3b866", marginBottom: 28 }}>Vedic Reader</div>
          <div style={{ fontSize: 76, lineHeight: 1.08 }}>Your birth chart, read in depth.</div>
          <div style={{ fontSize: 32, color: "#d9c3a0", marginTop: 30, lineHeight: 1.35 }}>D1 and D9 charts, Kundali matching and follow-up questions.</div>
        </div>
        <svg width="400" height="400" viewBox="0 0 600 600" fill="none" stroke="#e3b866" strokeWidth="12" strokeLinejoin="round">
          <rect x="30" y="30" width="540" height="540" />
          <line x1="30" y1="30" x2="570" y2="570" />
          <line x1="570" y1="30" x2="30" y2="570" />
          <polygon points="300,30 570,300 300,570 30,300" fill="#3a1427" />
          <circle cx="300" cy="300" r="40" fill="#e3b866" stroke="none" />
        </svg>
      </div>
    ),
    size,
  );
}
