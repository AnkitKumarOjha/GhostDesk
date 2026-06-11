export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl font-semibold">Needs attention</h1>
      <p className="text-sm text-muted-foreground">
        Your dashboard will show drafts awaiting your edit, pending approvals,
        requested changes, cadence targets, and posts ready to publish.
      </p>
    </div>
  );
}
