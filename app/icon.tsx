import { ImageResponse } from "next/og";

// Favicon (D1.7): teal "G" on paper, matching the wordmark.
export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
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
          fontSize: 22,
          fontWeight: 700,
          borderRadius: 6,
          fontFamily: "serif",
        }}
      >
        G
      </div>
    ),
    size,
  );
}
