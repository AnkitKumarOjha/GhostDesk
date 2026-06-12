import { cn } from "@/lib/utils";

/** Alternating paper / highlight section bands (DESIGN BRIEF). */
export function Band({
  id,
  highlight = false,
  className,
  children,
}: {
  id?: string;
  highlight?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={cn(
        "scroll-mt-20",
        highlight && "bg-highlight",
        className,
      )}
    >
      <div
        data-reveal
        className="mx-auto w-full max-w-[1100px] px-5 py-16 sm:py-24"
      >
        {children}
      </div>
    </section>
  );
}

export function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal">
      {children}
    </p>
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mt-3 max-w-2xl font-[family-name:var(--font-fraunces)] text-[clamp(1.9rem,4vw,2.9rem)] font-semibold leading-tight tracking-tight">
      {children}
    </h2>
  );
}
