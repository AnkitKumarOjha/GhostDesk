import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service — GhostDesk",
  description: "The terms for using GhostDesk.",
};

// Clear-language template. D5.5 finalizes; marked for review before scale.
export default function TermsPage() {
  return (
    <article className="mx-auto w-full max-w-2xl px-5 py-16">
      <h1 className="font-[family-name:var(--font-fraunces)] text-3xl font-semibold">
        Terms of Service
      </h1>
      <p className="mt-2 text-sm text-ink-soft">
        Plain-language summary — review with a lawyer before scaling.
      </p>
      <div className="mt-8 flex flex-col gap-5 text-[15px] leading-relaxed text-ink-soft">
        <p>
          GhostDesk is a tool for LinkedIn ghostwriters. You bring your clients
          and your writing; we give you voice profiles, AI-assisted drafts,
          no-login approval links, and white-label reports.
        </p>
        <p>
          <strong className="text-ink">We never connect to LinkedIn.</strong>{" "}
          GhostDesk has no browser extension, no automation, and no LinkedIn
          login. You copy approved posts and publish them yourself.
        </p>
        <p>
          <strong className="text-ink">Your data is yours.</strong> You can
          export everything — drafts, voice profiles, history — as JSON from
          Settings at any time, and delete your account whenever you like.
        </p>
        <p>
          <strong className="text-ink">Billing.</strong> Payments and invoices
          are handled by our merchant of record. Plans renew until cancelled.
          We offer a 30-day money-back guarantee on your first payment.
        </p>
        <p>
          <strong className="text-ink">Acceptable use.</strong> Don&apos;t use
          GhostDesk to impersonate people without their consent or to violate
          LinkedIn&apos;s terms. You are responsible for what you publish.
        </p>
        <p>
          Questions? Email{" "}
          <a className="text-teal underline" href="mailto:support@ghostdesk.app">
            support@ghostdesk.app
          </a>
          .
        </p>
      </div>
    </article>
  );
}
