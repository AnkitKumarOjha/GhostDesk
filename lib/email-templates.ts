// One branded email layout (D4.3) shared by every transactional send, with a
// matching plain-text fallback. No heavy deps — email-safe inline styles.

export interface EmailContent {
  heading: string;
  /** Body paragraphs, in order. */
  paragraphs?: string[];
  /** Optional bullet list (e.g. today's posts to publish). */
  bullets?: string[];
  /** Optional primary action button. */
  button?: { label: string; url: string };
  /** Small note under the body (e.g. "Link expires in 14 days"). */
  footnote?: string;
}

const PAPER = "#faf7f2";
const INK = "#16150f";
const INK_SOFT = "#4a4636";
const TEAL = "#0f6b5c";
const LINE = "#e7ddca";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function renderEmail(content: EmailContent): {
  html: string;
  text: string;
} {
  const paragraphs = content.paragraphs ?? [];
  const bullets = content.bullets ?? [];

  const paragraphsHtml = paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px;color:${INK_SOFT};font-size:15px;line-height:1.6;">${escapeHtml(p)}</p>`,
    )
    .join("");
  const bulletsHtml = bullets.length
    ? `<ul style="margin:0 0 16px;padding-left:20px;color:${INK_SOFT};font-size:15px;line-height:1.6;">${bullets
        .map((b) => `<li>${escapeHtml(b)}</li>`)
        .join("")}</ul>`
    : "";
  const buttonHtml = content.button
    ? `<p style="margin:24px 0;"><a href="${content.button.url}" style="background:${TEAL};color:${PAPER};text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600;font-size:14px;display:inline-block;">${escapeHtml(content.button.label)}</a></p>`
    : "";
  const footnoteHtml = content.footnote
    ? `<p style="margin:16px 0 0;color:${INK_SOFT};font-size:12px;">${escapeHtml(content.footnote)}</p>`
    : "";

  const html = `<!doctype html><html><body style="margin:0;background:${PAPER};font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;">
  <div style="max-width:520px;margin:0 auto;padding:32px 20px;">
    <div style="font-size:20px;font-weight:700;color:${INK};margin-bottom:24px;">GhostDesk</div>
    <div style="background:#ffffff;border:1px solid ${LINE};border-radius:16px;padding:28px;">
      <h1 style="margin:0 0 16px;font-size:21px;line-height:1.3;color:${INK};">${escapeHtml(content.heading)}</h1>
      ${paragraphsHtml}${bulletsHtml}${buttonHtml}${footnoteHtml}
    </div>
    <p style="margin:20px 0 0;color:${INK_SOFT};font-size:11px;text-align:center;">GhostDesk · we never touch your LinkedIn account</p>
  </div>
</body></html>`;

  const text = [
    content.heading,
    "",
    ...paragraphs,
    ...(bullets.length ? ["", ...bullets.map((b) => `• ${b}`)] : []),
    ...(content.button ? ["", `${content.button.label}: ${content.button.url}`] : []),
    ...(content.footnote ? ["", content.footnote] : []),
    "",
    "—",
    "GhostDesk · we never touch your LinkedIn account",
  ].join("\n");

  return { html, text };
}
