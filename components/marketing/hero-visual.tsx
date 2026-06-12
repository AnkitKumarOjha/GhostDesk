import { DEMO_CLIENT, DEMO_PIPELINE, DEMO_POST_TEXT } from "@/lib/demo";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/** The approval card a client taps — the brand image, reused in the OG motif. */
export function ApprovalPhone({ className = "" }: { className?: string }) {
  return (
    <div
      className={`w-[300px] rounded-[2.5rem] border-[10px] border-ink bg-ink p-0 shadow-[0_30px_60px_-25px_rgba(22,21,15,0.55)] ${className}`}
    >
      <div className="overflow-hidden rounded-[1.9rem] bg-white">
        {/* branding header */}
        <div className="flex items-center gap-2 border-b border-zinc-100 px-4 py-3">
          <div className="flex h-7 w-7 items-center justify-center rounded bg-teal text-[11px] font-bold text-white">
            IS
          </div>
          <div>
            <p className="text-[11px] font-semibold text-zinc-900">
              {DEMO_CLIENT.workspaceName}
            </p>
            <p className="text-[10px] text-zinc-400">sent you a post to review</p>
          </div>
        </div>

        <div className="px-4 py-4">
          <p className="text-sm font-semibold text-zinc-900">
            Hi {DEMO_CLIENT.name.split(" ")[0]} 👋
          </p>

          {/* post card */}
          <div className="mt-3 rounded-lg border border-zinc-200 p-3">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-100 text-[11px] font-semibold text-zinc-500">
                {initials(DEMO_CLIENT.name)}
              </div>
              <div className="min-w-0">
                <p className="truncate text-[12px] font-semibold text-zinc-900">
                  {DEMO_CLIENT.name}
                </p>
                <p className="truncate text-[10px] text-zinc-400">
                  {DEMO_CLIENT.headline}
                </p>
              </div>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-[11px] leading-snug text-zinc-700">
              {DEMO_POST_TEXT.split("\n\n").slice(0, 2).join("\n\n")}
              <span className="text-zinc-400"> …see more</span>
            </p>
          </div>

          {/* actions */}
          <div className="mt-4 flex flex-col gap-2">
            <div className="rounded-full bg-teal py-2.5 text-center text-[12px] font-semibold text-white">
              Approve
            </div>
            <div className="rounded-full border border-zinc-200 py-2.5 text-center text-[12px] font-medium text-zinc-600">
              Request changes
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Dashboard panel that sits behind the phone in the hero composition. */
export function DashboardPanel() {
  return (
    <div className="w-[420px] rounded-xl border border-paper-line bg-white p-5 shadow-[0_24px_50px_-30px_rgba(22,21,15,0.4)]">
      <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
        Needs attention
      </p>
      <ul className="mt-3 flex flex-col divide-y divide-zinc-100">
        {DEMO_PIPELINE.map((row) => (
          <li
            key={row.title}
            className="flex items-center justify-between gap-3 py-2.5"
          >
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium text-zinc-800">
                {row.title}
              </p>
              <p className="text-[11px] text-zinc-400">{row.client}</p>
            </div>
            <span className="shrink-0 rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-500">
              {row.status}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Hero composition: dashboard behind, approval phone in front, gently turned. */
export function HeroVisual() {
  return (
    <div
      aria-hidden
      className="relative mx-auto hidden h-[440px] w-full max-w-[480px] lg:block"
    >
      <div className="absolute right-0 top-6 -rotate-3">
        <DashboardPanel />
      </div>
      <div className="absolute bottom-0 left-2 rotate-3">
        <ApprovalPhone />
      </div>
    </div>
  );
}
