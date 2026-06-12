import { ImageResponse } from "next/og";

// Apple touch icon (D1.7).
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#0f6b5c",
          color: "#faf7f2",
          fontSize: 110,
          fontWeight: 700,
          fontFamily: "serif",
        }}
      >
        G
      </div>
    ),
    size,
  );
}
