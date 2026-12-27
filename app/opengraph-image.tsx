import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "PriceTracked - observed price history for online shopping";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          color: "#1c2b28",
          background:
            "radial-gradient(circle at 85% 10%, rgba(11, 124, 112, 0.18), transparent 440px), radial-gradient(circle at 8% 92%, rgba(196, 138, 72, 0.16), transparent 380px), #f7f4ec",
          fontFamily: "sans-serif"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 64,
              height: 64,
              borderRadius: 18,
              background: "linear-gradient(145deg, #0b7c70, #19b69a)"
            }}
          >
            <svg width="36" height="36" viewBox="0 0 32 32" fill="none">
              <path
                d="M8 22.5 13 17l3.5 3.5L24 12"
                stroke="#ffffff"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M19 12h5v5"
                stroke="#ffffff"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: -1, color: "#123b37" }}>
            PriceTracked
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 40 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 640 }}>
            <div style={{ fontSize: 68, fontWeight: 700, letterSpacing: -2.5, lineHeight: 1.04, color: "#123b37" }}>
              Observed price
              <br />
              history, not
              <br />
              inflated MRP.
            </div>
            <div style={{ fontSize: 23, color: "#52605c" }}>
              Real drops measured only against genuine scans.
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 18,
              width: 400,
              padding: 26,
              borderRadius: 28,
              background: "rgba(255, 255, 255, 0.72)",
              border: "1px solid rgba(11, 124, 112, 0.22)"
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 16, color: "#52605c" }}>
              <span style={{ fontWeight: 600 }}>Observed trail</span>
              <span
                style={{
                  padding: "4px 10px",
                  borderRadius: 999,
                  background: "rgba(11, 124, 112, 0.12)",
                  color: "#0b6b5f",
                  fontWeight: 600
                }}
              >
                Genuine scans
              </span>
            </div>
            <svg width="348" height="130" viewBox="0 0 348 130" fill="none">
              <path
                d="M4 104h340"
                stroke="rgba(11,124,112,0.16)"
                strokeWidth="2"
                strokeDasharray="6 6"
              />
              <path
                d="M8 92 C48 86 64 64 96 68 C132 72 148 44 184 50 C220 56 240 26 272 34 C302 42 318 20 342 28 L342 126 L8 126 Z"
                fill="rgba(11,124,112,0.12)"
              />
              <path
                d="M8 92 C48 86 64 64 96 68 C132 72 148 44 184 50 C220 56 240 26 272 34 C302 42 318 20 342 28"
                stroke="#0b7c70"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <circle cx="342" cy="28" r="7" fill="#0b7c70" />
            </svg>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 15, color: "#52605c" }}>Usual price baseline</span>
              <span style={{ fontSize: 24, fontWeight: 700, color: "#123b37" }}>
                75th percentile of observed history
              </span>
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
