import Link from "next/link";
import { cn } from "@/lib/utils";

export interface PlanCard {
  name: string;
  price: string;
  cadence: string;
  features: string;
  cta: string;
  href: string;
  highlighted?: boolean;
  badge?: string;
  soldOut?: boolean;
}

// Pricing cards. D2.2 swaps the CTA hrefs for real Dodo checkout starts; the
// structure and copy are final here.
export function PricingCard({ plan }: { plan: PlanCard }) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-2xl border p-6 transition-transform duration-200 hover:-translate-y-1",
        plan.highlighted
          ? "border-teal bg-paper shadow-[0_18px_50px_-24px_rgba(15,107,92,0.5)]"
          : "border-paper-line bg-paper",
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-[family-name:var(--font-fraunces)] text-xl font-semibold">
          {plan.name}
        </h3>
        {plan.badge && (
          <span className="rounded-full bg-teal/10 px-2.5 py-1 text-xs font-semibold text-teal">
            {plan.badge}
          </span>
        )}
      </div>
      <p className="mt-3 flex items-baseline gap-1">
        <span className="font-[family-name:var(--font-fraunces)] text-3xl font-semibold">
          {plan.price}
        </span>
        <span className="text-sm text-ink-soft">{plan.cadence}</span>
      </p>
      <p className="mt-4 flex-1 text-[15px] leading-relaxed text-ink-soft">
        {plan.features}
      </p>
      {plan.soldOut ? (
        <span className="mt-6 rounded-full border border-paper-line px-4 py-2.5 text-center text-sm font-medium text-ink-soft">
          {plan.cta}
        </span>
      ) : (
        <Link
          href={plan.href}
          data-cta={`plan-${plan.name.toLowerCase()}`}
          className={cn(
            "mt-6 rounded-full px-4 py-2.5 text-center text-sm font-medium transition-colors",
            plan.highlighted
              ? "bg-teal text-paper hover:bg-teal-dark"
              : "border border-ink/15 text-ink hover:bg-ink hover:text-paper",
          )}
        >
          {plan.cta}
        </Link>
      )}
    </div>
  );
}

export function FaqItem({
  question,
  answer,
}: {
  question: string;
  answer: string;
}) {
  return (
    <details className="group border-b border-paper-line py-4">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
        {question}
        <span className="text-teal transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">{answer}</p>
    </details>
  );
}
