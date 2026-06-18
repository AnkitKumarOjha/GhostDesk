import type { Metadata } from "next";
import { ChatWidget } from "@/components/chat/chat-widget";
import { CheckoutSuccessClient } from "./success-client";

export const metadata: Metadata = {
  title: "Payment received · GhostDesk",
  robots: { index: false, follow: false },
};

// Post-checkout landing (D2). Public on purpose: a logged-out landing-page
// buyer is redirected here by Dodo. Any params Dodo appends (payment_id,
// status, email) are display-only — the page polls /api/billing/status and
// treats the webhook, never the redirect, as proof of payment.
export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const { plan } = await searchParams;
  return (
    <>
      <CheckoutSuccessClient plan={plan} />
      <ChatWidget variant="public" />
    </>
  );
}
