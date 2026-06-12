"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { getDb } from "@/db";
import { leads } from "@/db/schema";
import { adminEmails } from "@/lib/admin";
import { sendEmail } from "@/lib/email";
import { renderEmail } from "@/lib/email-templates";
import { logEvent } from "@/lib/events";
import { rateLimit } from "@/lib/rate-limit";

const leadSchema = z.object({
  name: z.string().trim().min(1, "Please add your name").max(200),
  email: z.string().trim().email("Please use a valid email").max(320),
  linkedinUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((value) => (value ? value : null)),
});

export interface LeadFormState {
  status: "idle" | "success" | "error";
  message?: string;
}

// Voice-demo lead capture (D1.5). Frictionless: stores the lead, pings the
// founder, fires lead_created. Never throws to the visitor.
export async function submitLeadAction(
  _prev: LeadFormState,
  formData: FormData,
): Promise<LeadFormState> {
  // Rate-limit this public form per IP to deter spam (D5.6).
  const headerStore = await headers();
  const ip =
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const ipKey = createHash("sha256").update(ip).digest("hex").slice(0, 16);
  const limit = rateLimit(`lead:${ipKey}`, { limit: 5, windowMs: 60 * 60_000 });
  if (!limit.allowed) {
    return {
      status: "error",
      message: "Thanks — we already have your request. We'll be in touch.",
    };
  }

  const parsed = leadSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    linkedinUrl: formData.get("linkedinUrl") ?? "",
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Please check the form.",
    };
  }

  try {
    await getDb().insert(leads).values(parsed.data);
  } catch (error) {
    console.error("lead insert failed:", error);
    return {
      status: "error",
      message: "Something went wrong saving that. Try again in a moment.",
    };
  }

  await logEvent("lead_created", {
    workspaceId: null,
    meta: { source: "landing", has_linkedin: Boolean(parsed.data.linkedinUrl) },
  });

  // Notify the founder so the manual demo motion can start fast.
  const admins = adminEmails();
  if (admins.length > 0) {
    const { html, text } = renderEmail({
      heading: "New voice-demo lead",
      paragraphs: ["Someone asked for a post written in their voice:"],
      bullets: [
        `Name: ${parsed.data.name}`,
        `Email: ${parsed.data.email}`,
        `LinkedIn: ${parsed.data.linkedinUrl ?? "(not provided)"}`,
      ],
    });
    await sendEmail({
      to: admins[0],
      // Prospect notification — not tied to any workspace, so not cap-scoped.
      workspaceId: null,
      kind: "lead_notification",
      subject: `New voice-demo lead: ${parsed.data.name}`,
      text,
      html,
    });
  }

  return {
    status: "success",
    message: "Got it — we'll send a post written in your voice shortly.",
  };
}
