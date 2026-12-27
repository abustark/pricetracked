"use client";

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f7f4ec",
          color: "#1c2b28",
          fontFamily: "system-ui, sans-serif",
          padding: 24
        }}
      >
        <main style={{ maxWidth: 460, textAlign: "center" }}>
          <p
            style={{
              fontSize: 11.5,
              fontWeight: 700,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "#0b6b5f"
            }}
          >
            PriceTracked
          </p>
          <h1 style={{ fontSize: 36, margin: "10px 0" }}>Something went wrong.</h1>
          <p style={{ color: "#52605c", lineHeight: 1.6 }}>
            The page failed to load. Your saved data is safe — try reloading.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 14,
              padding: "10px 18px",
              borderRadius: 999,
              border: "none",
              background: "#0b6b5f",
              color: "#ffffff",
              fontWeight: 650,
              fontSize: 14,
              cursor: "pointer"
            }}
          >
            Reload
          </button>
          <p style={{ display: "none" }}>{error.digest}</p>
        </main>
      </body>
    </html>
  );
}
