// Contrast helper for white-label accent colors (a11y, SPEC §8): pick
// black or white text by background luminance so a pale accent never gets
// unreadable white text.

export function readableTextOn(background: string): "#111111" | "#ffffff" {
  const hex = background.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return "#ffffff";
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#111111" : "#ffffff";
}
