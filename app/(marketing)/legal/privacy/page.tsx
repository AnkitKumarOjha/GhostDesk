import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy — GhostDesk",
  description: "How GhostDesk handles your data.",
};

// Clear-language template. D5.5 finalizes; marked for review before scale.
export default function PrivacyPage() {
  return (
    <article className="mx-auto w-full max-w-2xl px-5 py-16">
      <h1 className="font-[family-name:var(--font-fraunces)] text-3xl font-semibold">
        Privacy Policy
      </h1>
      <p className="mt-2 text-sm text-ink-soft">
        Plain-language summary — review with a lawyer before scaling.
      </p>
      <div className="mt-8 flex flex-col gap-5 text-[15px] leading-relaxed text-ink-soft">
        <p>
          <strong className="text-ink">What we store.</strong> Your account
          email, your workspace and clients, the posts and voice profiles you
          create, and product analytics events. Client approval pages collect
          the typed name and decision your client submits.
        </p>
        <p>
          <strong className="text-ink">What we never touch.</strong> We have no
          access to your LinkedIn account or your clients&apos;. There is no
          LinkedIn connection at all.
        </p>
        <p>
          <strong className="text-ink">AI processing.</strong> Drafts and voice
          analysis run through an LLM provider. We send the post content and
          voice profile needed for the task; we don&apos;t sell your data.
        </p>
        <p>
          <strong className="text-ink">Sub-processors.</strong> Supabase
          (database, auth, storage), our LLM provider, Resend (email), and our
          merchant of record for payments.
        </p>
        <p>
          <strong className="text-ink">Your control.</strong> Export all your
          data as JSON or delete your account from Settings at any time.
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
