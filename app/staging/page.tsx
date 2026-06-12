import {
  ApprovalPhone,
  DashboardPanel,
  HeroVisual,
} from "@/components/marketing/hero-visual";

// /staging — capture surface for hero/OG imagery. Each block is isolated on a
// padded backdrop so it can be cropped cleanly. Real demo content, no lorem.
export default function StagingPage() {
  return (
    <div className="flex flex-col items-center gap-px bg-paper-line">
      <Shot label="Hero composition" id="hero">
        <div className="w-[520px]">
          <HeroVisual />
        </div>
      </Shot>
      <Shot label="Approval phone" id="phone">
        <ApprovalPhone />
      </Shot>
      <Shot label="Dashboard" id="dashboard">
        <DashboardPanel />
      </Shot>
    </div>
  );
}

function Shot({
  label,
  id,
  children,
}: {
  label: string;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <div
      id={id}
      className="flex w-full flex-col items-center gap-4 bg-paper px-10 py-16"
    >
      <span className="text-xs uppercase tracking-widest text-ink-soft/60 print:hidden">
        {label}
      </span>
      <div className="lg:block">{children}</div>
    </div>
  );
}
