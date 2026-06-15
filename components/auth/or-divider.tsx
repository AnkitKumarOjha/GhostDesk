export function OrDivider({ label = "or" }: { label?: string }) {
  return (
    <div className="my-5 flex items-center gap-3" aria-hidden="true">
      <span className="h-px flex-1 bg-paper-line" />
      <span className="text-xs uppercase tracking-wide text-ink-soft">
        {label}
      </span>
      <span className="h-px flex-1 bg-paper-line" />
    </div>
  );
}
