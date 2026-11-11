import { ImageResponse } from "next/og";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#2a0f1c" }}>
        <svg width="52" height="52" viewBox="0 0 600 600" fill="none" stroke="#e3b866" strokeWidth="40" strokeLinejoin="round">
          <rect x="40" y="40" width="520" height="520" />
          <line x1="40" y1="40" x2="560" y2="560" />
          <line x1="560" y1="40" x2="40" y2="560" />
          <polygon points="300,40 560,300 300,560 40,300" />
        </svg>
      </div>
    ),
    size,
  );
}
