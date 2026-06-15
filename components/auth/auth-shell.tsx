import Link from "next/link";
import { ApprovalPhone } from "@/components/marketing/hero-visual";

/**
 * Two-column auth layout (Task 2). Left = form, right = branded approval-card
 * motif. Form-first and single-column at small widths; the panel is hidden
 * below lg. Uses the marketing palette + tokens; `marketing-root` supplies the
 * teal focus ring used across all auth screens.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="marketing-root grid min-h-screen bg-paper font-[family-name:var(--font-inter)] text-ink lg:grid-cols-2">
      <div className="flex flex-col px-5 py-8 sm:px-10">
        <Link
          href="/"
          className="font-[family-name:var(--font-fraunces)] text-xl font-semibold tracking-tight text-ink"
        >
          GhostDesk
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="font-[family-name:var(--font-fraunces)] text-[clamp(1.8rem,4vw,2.4rem)] font-semibold leading-tight tracking-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
              {subtitle}
            </p>
          )}
          <div className="mt-8">{children}</div>
          {footer && (
            <div className="mt-6 text-sm text-ink-soft">{footer}</div>
          )}
        </div>
      </div>

      <BrandedPanel />
    </div>
  );
}

function BrandedPanel() {
  return (
    <div className="relative hidden items-center justify-center overflow-hidden bg-highlight p-12 lg:flex">
      <div className="flex max-w-md flex-col items-center text-center">
        <div className="scale-90">
          <ApprovalPhone />
        </div>
        <p className="mt-10 font-[family-name:var(--font-fraunces)] text-2xl font-semibold leading-snug text-ink">
          Approvals your clients tap in one place.
        </p>
        {/* Honest tagline — no fabricated social proof. */}
        <p className="mt-3 text-[15px] text-ink-soft">
          We never touch your LinkedIn account.
        </p>
      </div>
    </div>
  );
}
