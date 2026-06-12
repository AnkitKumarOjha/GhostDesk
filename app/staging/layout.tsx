import type { Metadata } from "next";

// Screenshot staging (D1.4): renders real product compositions with demo data
// on a neutral backdrop, no nav/footer, so clean marketing images can be
// captured. Never indexed.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Staging",
};

export default function StagingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="font-[family-name:var(--font-inter)] text-ink">
      {children}
    </div>
  );
}
