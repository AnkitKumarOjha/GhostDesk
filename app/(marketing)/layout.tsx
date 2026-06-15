import Link from "next/link";
import { ChatWidget } from "@/components/chat/chat-widget";
import { RevealObserver } from "@/components/marketing/reveal-observer";

// Marketing chrome (DESIGN BRIEF): warm paper, ink text, Inter body / Fraunces
// headlines. Self-contained — imports no auth/db client, so the public pages
// stay static-fast with no app bundle leakage.

function Wordmark() {
  return (
    <Link
      href="/"
      className="font-[family-name:var(--font-fraunces)] text-xl font-semibold tracking-tight text-ink"
    >
      GhostDesk
    </Link>
  );
}

function Nav() {
  return (
    <header className="sticky top-0 z-40 border-b border-paper-line/70 bg-paper/85 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1100px] items-center justify-between px-5">
        <Wordmark />
        <nav className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/#how"
            className="hidden rounded-md px-3 py-2 text-sm text-ink-soft transition-colors hover:text-ink sm:inline-block"
          >
            How it works
          </Link>
          <Link
            href="/#pricing"
            className="hidden rounded-md px-3 py-2 text-sm text-ink-soft transition-colors hover:text-ink sm:inline-block"
          >
            Pricing
          </Link>
          <Link
            href="/login"
            className="rounded-md px-3 py-2 text-sm text-ink-soft transition-colors hover:text-ink"
          >
            Log in
          </Link>
          <Link
            href="/#pricing"
            className="rounded-full bg-teal px-4 py-2 text-sm font-medium text-paper transition-colors hover:bg-teal-dark"
          >
            Claim a founding spot
          </Link>
        </nav>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="bg-ink text-paper/80">
      <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-8 px-5 py-12">
        <div className="flex flex-col justify-between gap-6 sm:flex-row">
          <div className="max-w-xs">
            <p className="font-[family-name:var(--font-fraunces)] text-lg font-semibold text-paper">
              GhostDesk
            </p>
            <p className="mt-2 text-sm text-paper/60">
              The back office for LinkedIn ghostwriters. We never touch your
              LinkedIn account.
            </p>
          </div>
          <div className="flex flex-col gap-2 text-sm">
            <Link href="/legal/terms" className="text-paper/70 hover:text-paper">
              Terms
            </Link>
            <Link
              href="/legal/privacy"
              className="text-paper/70 hover:text-paper"
            >
              Privacy
            </Link>
            <a
              href="mailto:support@ghostdesk.app"
              className="text-paper/70 hover:text-paper"
            >
              Contact support
            </a>
          </div>
        </div>
        <div className="flex flex-col gap-2 border-t border-paper/15 pt-6 text-sm text-paper/50 sm:flex-row sm:items-center sm:justify-between">
          <p>
            Built in public by{" "}
            <span className="text-paper/70">the GhostDesk founder</span> — say
            hi on LinkedIn.
          </p>
          <p>© {new Date().getFullYear()} GhostDesk</p>
        </div>
      </div>
    </footer>
  );
}

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="marketing-root flex min-h-screen flex-col bg-paper font-[family-name:var(--font-inter)] text-ink">
      <Nav />
      <main className="flex-1">{children}</main>
      <Footer />
      <RevealObserver />
      <ChatWidget variant="public" />
    </div>
  );
}
