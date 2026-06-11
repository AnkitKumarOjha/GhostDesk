import { Resend } from "resend";

const FROM = process.env.EMAIL_FROM ?? "GhostDesk <onboarding@resend.dev>";

export type SendEmailResult = { sent: boolean; error?: string };

/**
 * All outbound email goes through here (per-workspace caps land in C12).
 * A missing key degrades gracefully: callers continue and surface the
 * copy-link fallback instead of failing the mutation.
 */
export async function sendEmail(opts: {
  to: string;
  subject: string;
  text: string;
}): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("sendEmail skipped: RESEND_API_KEY not set");
    return { sent: false, error: "email-not-configured" };
  }

  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from: FROM,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
    });
    if (error) {
      console.error("sendEmail failed:", error.message);
      return { sent: false, error: error.message };
    }
    return { sent: true };
  } catch (error) {
    console.error("sendEmail threw:", error);
    return { sent: false, error: "send-failed" };
  }
}
