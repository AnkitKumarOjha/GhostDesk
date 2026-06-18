import type { Metadata } from "next";
import Link from "next/link";
import {
  FaqItem,
  PricingCard,
  type PlanCard,
} from "@/components/marketing/pricing";
import { HeroVisual } from "@/components/marketing/hero-visual";
import { LandingAnalytics } from "@/components/marketing/landing-analytics";
import { LeadForm } from "@/components/marketing/lead-form";
import { Band, Eyebrow, SectionTitle } from "@/components/marketing/section";
import { getFoundingStatus } from "@/lib/founding";

// ISR: prerender for fast LCP, refresh the founding count every 60s (D2.4
// formalizes the cache). The count is always DB-derived, never hardcoded.
export const revalidate = 60;

const HERO_TITLE =
  "Stop chasing approvals. Start sounding exactly like your clients.";
const HERO_SUB =
  "The back office for LinkedIn ghostwriters — a voice engine trained on each client, no-login approval links, and white-label reports. We never touch your LinkedIn account.";

export const metadata: Metadata = {
  title: HERO_TITLE,
  description: HERO_SUB,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "GhostDesk",
    title: HERO_TITLE,
    description: HERO_SUB,
  },
  twitter: {
    card: "summary_large_image",
    title: HERO_TITLE,
    description: HERO_SUB,
  },
};

const HOW_IT_WORKS = [
  {
    step: "1",
    title: "Teach it the voice",
    body: "Paste 10 of your client's posts. GhostDesk builds an editable voice profile — their hooks, their rhythm, their banned words.",
  },
  {
    step: "2",
    title: "Draft in minutes, in their voice",
    body: "Every draft passes a voice check that strips anything that smells like AI. You edit, you stay the writer.",
  },
  {
    step: "3",
    title: "Approval in one tap",
    body: "Your client gets a link. No login. They see the post exactly as LinkedIn renders it and tap Approve — or comment on the exact paragraph. Silent for 48h? GhostDesk nudges them politely for you.",
  },
];

const PILLARS = [
  {
    title: "Client workspaces",
    body: "Every client separated: pipeline, calendar, voice, history. A morning dashboard that shows exactly what needs you.",
  },
  {
    title: "A voice engine that learns",
    body: "Every edit you make trains the profile. By post 20, drafts land 80% done.",
  },
  {
    title: "Approvals that close themselves",
    body: "Magic links, paragraph comments, automatic nudges, and a permanent 'Approved by' record.",
  },
  {
    title: "Reports that defend your retainer",
    body: "Monthly white-label reports framed around pipeline — DMs, leads, meetings — not vanity metrics.",
  },
];

const FAQ = [
  {
    question: "Will my clients know AI is involved?",
    answer:
      "You edit every word before anyone sees it, the voice check strips AI-isms, and nothing ever posts automatically. Your clients see a clean approval page with your branding — you stay the writer; GhostDesk is leverage.",
  },
  {
    question: "Is this safe for my LinkedIn account?",
    answer:
      "Yes — by architecture, not promise. No extension, no automation, no LinkedIn connection at all. There is nothing to ban.",
  },
  {
    question: "How is this different from Taplio or AuthoredUp?",
    answer:
      "Those are solo posting tools. GhostDesk is the client side: per-client voice profiles, no-login approvals, automatic nudges, and white-label reports. Some members run both.",
  },
  {
    question: "How does the voice engine learn?",
    answer:
      "It starts from 10+ real posts and a short tone quiz, then learns from every edit you make and every client comment. You can see and edit everything it believes about the voice.",
  },
  {
    question: "What exactly do founding members get?",
    answer:
      "Studio features, $290/yr locked forever, personal voice-profile setup for all your clients on a call, and a direct line that shapes the roadmap. 20 seats, then it's gone.",
  },
  {
    question: "What if it's not for me?",
    answer:
      "30-day full refund, no questions, and you can export your data anytime — drafts, voice profiles, history.",
  },
  {
    question: "Do you post to LinkedIn for me?",
    answer:
      "No, on purpose. One-tap copy with formatting intact, and a morning reminder of what's approved. Manual publishing is what keeps accounts safe.",
  },
  {
    question: "Invoices and international cards?",
    answer:
      "Checkout and invoices are handled by our merchant of record, with international cards and local taxes done properly.",
  },
];

export default async function LandingPage() {
  const founding = await getFoundingStatus();
  const spotsLine = `${founding.left} of ${founding.limit} founding spots left`;

  const plans: PlanCard[] = [
    {
      name: "Free",
      price: "$0",
      cadence: "forever",
      features:
        "1 client · full voice engine + drafting · approval links · reach your first “yes” at no cost",
      cta: "Start free",
      href: "/signup",
    },
    {
      name: "Solo",
      price: "$49",
      cadence: "/mo",
      features:
        "Up to 5 clients · voice engine · approval links + nudges · pipeline & calendar",
      cta: "Start Solo",
      href: "/checkout?plan=solo",
    },
    {
      name: "Studio",
      price: "$119",
      cadence: "/mo",
      features:
        "Unlimited clients · everything in Solo · white-label approval pages & reports · your logo, your colors",
      cta: "Start Studio",
      href: "/checkout?plan=studio",
    },
    {
      name: "Founding",
      price: "$290",
      cadence: "/yr",
      features:
        "Everything in Studio · price locked forever · voice profiles set up with you personally · direct line on the roadmap",
      cta: founding.soldOut ? "Founding round closed — join Studio" : "Claim a founding spot",
      href: founding.soldOut ? "/checkout?plan=studio" : "/checkout?plan=founding",
      highlighted: true,
      badge: founding.soldOut ? "Sold out" : `${founding.left} of ${founding.limit} left`,
      soldOut: founding.soldOut,
    },
  ];

  return (
    <>
      <LandingAnalytics />

      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid w-full max-w-[1100px] gap-12 px-5 py-16 sm:py-24 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div data-reveal>
            <h1 className="max-w-2xl font-[family-name:var(--font-fraunces)] text-[clamp(2.75rem,6vw,4.5rem)] font-semibold leading-[1.04] tracking-tight">
              Stop chasing approvals. Start sounding exactly like your clients.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">
              GhostDesk is the back office for LinkedIn ghostwriters — a voice
              engine trained on each client, no-login approval links they tap on
              their phone, and white-label reports that keep retainers alive. We
              never touch your LinkedIn account.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/#pricing"
                data-cta="hero-primary"
                className="rounded-full bg-teal px-6 py-3 text-center text-sm font-semibold text-paper transition-colors hover:bg-teal-dark"
              >
                Claim a founding spot — $290/yr
              </Link>
              <Link
                href="/#voice-demo"
                data-cta="hero-secondary"
                className="rounded-full border border-ink/15 px-6 py-3 text-center text-sm font-semibold text-ink transition-colors hover:bg-ink hover:text-paper"
              >
                Get a post written in your voice
              </Link>
            </div>
            <p className="mt-4 text-sm text-ink-soft">
              {spotsLine} · 30-day money-back
            </p>
          </div>

          {/* Real product composition: approval phone + dashboard (D1.4). */}
          <HeroVisual />
        </div>
      </section>

      {/* PROBLEM */}
      <Band highlight>
        <Eyebrow>The trap</Eyebrow>
        <SectionTitle>Your real job has become chasing approvals</SectionTitle>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft">
          Drafts live in Google Docs. Feedback arrives in Slack, WhatsApp, and
          one voice note. Clients go quiet for four days, then rewrite the hook
          at 11pm. You&apos;re a writer spending a third of the week being a
          project manager.
        </p>
      </Band>

      {/* HOW IT WORKS */}
      <Band id="how">
        <Eyebrow>How it works</Eyebrow>
        <SectionTitle>From blank page to approved in three steps</SectionTitle>
        <div className="mt-12 grid gap-8 sm:grid-cols-3">
          {HOW_IT_WORKS.map((item) => (
            <div key={item.step}>
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-teal/30 font-[family-name:var(--font-fraunces)] text-lg font-semibold text-teal">
                {item.step}
              </span>
              <h3 className="mt-4 text-lg font-semibold">{item.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </Band>

      {/* PILLARS */}
      <Band highlight>
        <Eyebrow>What you get</Eyebrow>
        <SectionTitle>Built for the client side of ghostwriting</SectionTitle>
        <div className="mt-12 grid gap-5 sm:grid-cols-2">
          {PILLARS.map((pillar) => (
            <div
              key={pillar.title}
              className="rounded-2xl border border-paper-line bg-paper p-6"
            >
              <h3 className="font-[family-name:var(--font-fraunces)] text-xl font-semibold">
                {pillar.title}
              </h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
                {pillar.body}
              </p>
            </div>
          ))}
        </div>
      </Band>

      {/* TRUST */}
      <Band>
        <Eyebrow>Safe by architecture</Eyebrow>
        <SectionTitle>We never touch your LinkedIn account</SectionTitle>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft">
          No browser extension. No automation. No login with LinkedIn. GhostDesk
          can&apos;t get your account — or your client&apos;s — restricted,
          because it never connects to LinkedIn at all. You copy, you post, you
          stay in control. Export all your data anytime.
        </p>
      </Band>

      {/* VOICE DEMO lead form */}
      <Band id="voice-demo">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <Eyebrow>See your voice, free</Eyebrow>
            <SectionTitle>Get a post written in your voice</SectionTitle>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-ink-soft">
              Tell us who you write for. We&apos;ll send back one real post in
              your client&apos;s voice — so you can judge the fidelity before you
              pay for anything.
            </p>
          </div>
          <LeadForm />
        </div>
      </Band>

      {/* LIVE DEMO */}
      <Band id="demo" highlight>
        <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Eyebrow>See it for real</Eyebrow>
            <SectionTitle>This is what your client taps</SectionTitle>
          </div>
          <Link
            href="/demo-approval"
            data-cta="live-demo"
            className="shrink-0 rounded-full border border-teal px-5 py-3 text-sm font-semibold text-teal transition-colors hover:bg-teal hover:text-paper"
          >
            Tap through a real approval page
          </Link>
        </div>
      </Band>

      {/* PRICING */}
      <Band id="pricing">
        <Eyebrow>Pricing</Eyebrow>
        <SectionTitle>Pricing that&apos;s obvious</SectionTitle>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => (
            <PricingCard key={plan.name} plan={plan} />
          ))}
        </div>
        <p className="mt-6 text-center text-sm text-ink-soft">
          30-day money-back, no questions · cancel anytime · export everything ·
          payments handled securely by our merchant of record
        </p>

        <div className="mx-auto mt-16 max-w-2xl">
          <h3 className="font-[family-name:var(--font-fraunces)] text-2xl font-semibold">
            Questions, answered
          </h3>
          <div className="mt-6">
            {FAQ.map((item) => (
              <FaqItem
                key={item.question}
                question={item.question}
                answer={item.answer}
              />
            ))}
          </div>
        </div>
      </Band>

      {/* FINAL CTA */}
      <section className="bg-ink text-paper">
        <div
          data-reveal
          className="mx-auto w-full max-w-[1100px] px-5 py-20 text-center"
        >
          <h2 className="mx-auto max-w-2xl font-[family-name:var(--font-fraunces)] text-[clamp(2rem,4.5vw,3.25rem)] font-semibold leading-tight">
            Your next client review could be one tap. {founding.left} founding
            spots left.
          </h2>
          <Link
            href="/#pricing"
            data-cta="final"
            className="mt-8 inline-block rounded-full bg-teal px-7 py-3.5 text-sm font-semibold text-paper transition-colors hover:bg-teal-dark"
          >
            Claim a founding spot — $290/yr
          </Link>
        </div>
      </section>
    </>
  );
}
