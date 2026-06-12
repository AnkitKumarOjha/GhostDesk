import { ImageResponse } from "next/og";

// Generated OG image (D1.7): the approval post-card motif on warm paper, the
// same brand image as the hero. 1200×630. Reused for Twitter via metadata.
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt =
  "GhostDesk — the back office for LinkedIn ghostwriters";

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
          backgroundColor: "#faf7f2",
          padding: 72,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 8,
              backgroundColor: "#0f6b5c",
              color: "#faf7f2",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 24,
              fontWeight: 700,
            }}
          >
            G
          </div>
          <span style={{ fontSize: 28, fontWeight: 600, color: "#16150f" }}>
            GhostDesk
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", gap: 48 }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              maxWidth: 640,
            }}
          >
            <span
              style={{
                fontSize: 60,
                fontWeight: 700,
                lineHeight: 1.05,
                color: "#16150f",
                letterSpacing: -1,
              }}
            >
              Stop chasing approvals.
            </span>
            <span
              style={{
                fontSize: 28,
                color: "#4a4636",
                marginTop: 24,
                lineHeight: 1.4,
              }}
            >
              Voice-true drafts, no-login client approvals, white-label
              reports. We never touch your LinkedIn account.
            </span>
          </div>

          {/* approval card motif */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: 300,
              backgroundColor: "#ffffff",
              borderRadius: 16,
              border: "1px solid #e7ddca",
              padding: 20,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 999,
                  backgroundColor: "#eee",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 14,
                  color: "#888",
                  fontWeight: 600,
                }}
              >
                MC
              </div>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: 15, fontWeight: 600, color: "#16150f" }}>
                  Maya Chen
                </span>
                <span style={{ fontSize: 12, color: "#999" }}>Founder</span>
              </div>
            </div>
            <span
              style={{
                fontSize: 14,
                color: "#444",
                marginTop: 14,
                lineHeight: 1.4,
              }}
            >
              We turned down our biggest deal last quarter. $84k, one customer…
            </span>
            <div
              style={{
                marginTop: 16,
                backgroundColor: "#0f6b5c",
                color: "#fff",
                borderRadius: 999,
                padding: "10px 0",
                textAlign: "center",
                fontSize: 14,
                fontWeight: 600,
                display: "flex",
                justifyContent: "center",
              }}
            >
              Approve
            </div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
