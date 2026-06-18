import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/submit-button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getDb } from "@/db";
import {
  approvals,
  events,
  paymentEvents,
  subscriptions,
  users,
  workspaces,
} from "@/db/schema";
import {
  median,
  weeklyAverages,
  weeklyCounts,
} from "@/lib/admin-metrics";
import {
  activeByPlan,
  arrCents,
  formatUsd,
  mrrByWeek,
  mrrCents,
  type SubLike,
} from "@/lib/admin-revenue";
import { foundingLimit } from "@/lib/founding";
import { isActivated } from "@/lib/onboarding";
import { planLabel } from "@/lib/plan";
import { totalUnreadForAdmin } from "@/lib/chat";
import {
  requireAdmin,
  setWorkspacePlanAction,
  toggleFoundingAction,
} from "./actions";

export const metadata = { robots: { index: false, follow: false } };

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { saved, error } = await searchParams;
  await requireAdmin();
  const chatUnread = await totalUnreadForAdmin();

  const db = getDb();
  const rows = await db.query.workspaces.findMany({
    orderBy: [desc(workspaces.createdAt)],
    limit: 200,
  });

  // Activation rate: workspaces whose first approval link went to a real
  // client email (≠ the owner's own).
  const owners = await db.query.users.findMany({
    where:
      rows.length > 0
        ? inArray(
            users.id,
            rows.map((workspace) => workspace.ownerUserId),
          )
        : undefined,
    columns: { id: true, email: true },
  });
  const ownerEmailById = new Map(owners.map((owner) => [owner.id, owner.email]));
  const linkEvents = await db.query.events.findMany({
    where: eq(events.name, "approval_link_sent"),
    columns: { workspaceId: true, name: true, meta: true },
  });
  const activatedCount = rows.filter((workspace) => {
    const ownerEmail = ownerEmailById.get(workspace.ownerUserId) ?? "";
    return isActivated(
      linkEvents.filter((event) => event.workspaceId === workspace.id),
      ownerEmail,
    );
  }).length;
  const activationRate =
    rows.length > 0 ? Math.round((activatedCount / rows.length) * 100) : 0;

  // North star: approved posts per week (last 8 weeks).
  const approvedRows = await db.query.approvals.findMany({
    where: eq(approvals.decision, "approved"),
    columns: { decidedAt: true },
  });
  const approvedPerWeek = weeklyCounts(
    approvedRows.map((row) => row.decidedAt),
    8,
  );

  // Median time-to-approval from approval_decided event meta.
  const decidedEvents = await db.query.events.findMany({
    where: eq(events.name, "approval_decided"),
    columns: { meta: true },
  });
  const hoursToDecision = decidedEvents
    .map((event) => (event.meta as { hours_to_decision?: unknown } | null))
    .map((meta) =>
      typeof meta?.hours_to_decision === "number" ? meta.hours_to_decision : null,
    )
    .filter((value): value is number => value !== null);
  const medianHours = median(hoursToDecision);

  // Edits-per-draft trend: average chars_changed_ratio per week.
  const editEvents = await db.query.events.findMany({
    where: eq(events.name, "edits_per_draft"),
    columns: { meta: true, createdAt: true },
  });
  const editTrend = weeklyAverages(
    editEvents
      .map((event) => ({
        at: event.createdAt,
        value:
          typeof (event.meta as { chars_changed_ratio?: unknown } | null)
            ?.chars_changed_ratio === "number"
            ? ((event.meta as { chars_changed_ratio: number })
                .chars_changed_ratio as number)
            : null,
      }))
      .filter((point): point is { at: Date; value: number } => point.value !== null),
    8,
  );

  // ── Revenue (directional; Dodo dashboard is the source of truth) ──────────
  const subRows = await db
    .select({
      externalId: subscriptions.externalId,
      plan: subscriptions.plan,
      status: subscriptions.status,
      customerId: subscriptions.customerId,
      createdAt: subscriptions.createdAt,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      workspaceId: workspaces.id,
      workspaceName: workspaces.name,
      founding: workspaces.founding,
    })
    .from(subscriptions)
    .innerJoin(workspaces, eq(subscriptions.workspaceId, workspaces.id))
    .orderBy(desc(subscriptions.createdAt));

  const subsForRevenue: SubLike[] = subRows.map((row) => ({
    plan: row.plan,
    founding: row.founding,
    status: row.status,
    createdAt: row.createdAt,
  }));
  const mrr = mrrCents(subsForRevenue);
  const arr = arrCents(subsForRevenue);
  const byPlan = activeByPlan(subsForRevenue);
  const limit = foundingLimit();

  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const newSubsThisWeek = subRows.filter(
    (row) => row.status === "active" && row.createdAt >= weekAgo,
  ).length;

  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const billingEventRows = await db.query.paymentEvents.findMany({
    orderBy: [desc(paymentEvents.createdAt)],
    limit: 200,
  });
  const cancellationsThisMonth = billingEventRows.filter(
    (e) => e.type === "subscription.cancelled" && e.createdAt >= monthStart,
  ).length;
  const failedPayments = billingEventRows.filter(
    (e) => e.type === "payment.failed" && e.createdAt >= weekAgo,
  ).length;

  const mrrTimeline = mrrByWeek(subsForRevenue, 8, now);
  const maxTimelineMrr = Math.max(1, ...mrrTimeline.map((w) => w.mrrCents));

  // LTV-to-date per customer = sum of succeeded payment amounts (cents) from
  // the recorded webhook payloads. Directional from recent events.
  const ltvByCustomer = new Map<string, number>();
  const workspaceNameById = new Map(
    subRows.map((row) => [row.workspaceId, row.workspaceName]),
  );
  for (const evt of billingEventRows) {
    if (evt.type !== "payment.succeeded") continue;
    const data = (evt.payload as { data?: { customer?: { customer_id?: string }; total_amount?: number } })?.data;
    const customerId = data?.customer?.customer_id;
    const amount = typeof data?.total_amount === "number" ? data.total_amount : 0;
    if (customerId) {
      ltvByCustomer.set(customerId, (ltvByCustomer.get(customerId) ?? 0) + amount);
    }
  }

  const weekLabel = (week: string) =>
    new Date(`${week}T00:00:00Z`).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });

  const revenueStat = (label: string, value: string, sub: string) => (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-3xl font-semibold tabular-nums">{value}</p>
        <p className="text-xs text-muted-foreground">{sub}</p>
      </CardContent>
    </Card>
  );

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Admin</h1>
        <Link
          href="/admin/chat"
          className="flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-muted/60"
        >
          Support chat
          {chatUnread > 0 && (
            <Badge variant="destructive" className="px-1.5">
              {chatUnread}
            </Badge>
          )}
        </Link>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Revenue</h2>
        <span className="text-xs text-muted-foreground">
          Directional — the Dodo dashboard is the source of truth.
        </span>
      </div>
      <section className="grid gap-3 sm:grid-cols-3">
        {revenueStat("MRR", formatUsd(mrr), `ARR ${formatUsd(arr)}`)}
        {revenueStat(
          "Active subscriptions",
          String(byPlan.solo + byPlan.studio + byPlan.founding),
          `${byPlan.solo} solo · ${byPlan.studio} studio · ${byPlan.founding} founding`,
        )}
        {revenueStat(
          "Founding",
          `${byPlan.founding} / ${limit}`,
          `${Math.max(0, limit - byPlan.founding)} spots left`,
        )}
        {revenueStat("New subs this week", String(newSubsThisWeek), "active, last 7 days")}
        {revenueStat(
          "Cancellations",
          String(cancellationsThisMonth),
          "this month",
        )}
        {revenueStat(
          "Failed payments",
          String(failedPayments),
          failedPayments > 0 ? "needs attention · last 7 days" : "last 7 days",
        )}
      </section>

      <section className="rounded-lg border p-4">
        <h3 className="mb-3 text-sm font-semibold">
          MRR by week{" "}
          <span className="font-normal text-muted-foreground">
            (directional, by acquisition)
          </span>
        </h3>
        <div className="flex flex-col gap-1.5">
          {mrrTimeline.map((wk) => (
            <div key={wk.week} className="flex items-center gap-3 text-xs">
              <span className="w-12 shrink-0 text-muted-foreground">
                {weekLabel(wk.week)}
              </span>
              <div className="h-3 flex-1 overflow-hidden rounded bg-muted">
                <div
                  className="h-full rounded bg-foreground/70"
                  style={{
                    width: `${Math.round((wk.mrrCents / maxTimelineMrr) * 100)}%`,
                  }}
                />
              </div>
              <span className="w-16 shrink-0 text-right tabular-nums">
                {formatUsd(wk.mrrCents)}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold">Customers ({subRows.length})</h3>
        {subRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No subscriptions yet. Test-mode checkouts will appear here.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Workspace</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Started</TableHead>
                <TableHead>Next renewal</TableHead>
                <TableHead className="text-right">LTV</TableHead>
                <TableHead>Dodo customer</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {subRows.map((row) => (
                <TableRow key={row.externalId ?? row.workspaceId}>
                  <TableCell className="font-medium">
                    {row.workspaceName}
                  </TableCell>
                  <TableCell>
                    {row.founding ? "founding" : (row.plan ?? "—")}
                  </TableCell>
                  <TableCell>{row.status ?? "—"}</TableCell>
                  <TableCell>
                    {row.createdAt.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}
                  </TableCell>
                  <TableCell>
                    {row.currentPeriodEnd
                      ? row.currentPeriodEnd.toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })
                      : "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.customerId
                      ? formatUsd(ltvByCustomer.get(row.customerId) ?? 0)
                      : "—"}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {row.customerId ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Recent payment events</h3>
        {billingEventRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No webhook events recorded yet.
          </p>
        ) : (
          <ul className="flex flex-col gap-1 text-xs">
            {billingEventRows.slice(0, 10).map((evt) => (
              <li key={evt.id} className="flex items-center gap-2">
                <Badge variant="outline">{evt.type}</Badge>
                <span className="text-muted-foreground">
                  {evt.workspaceId
                    ? (workspaceNameById.get(evt.workspaceId) ?? "—")
                    : "—"}
                </span>
                <span className="ml-auto text-muted-foreground">
                  {evt.createdAt.toLocaleString("en-US", {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <h2 className="text-lg font-semibold">Product</h2>
      <section className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Activation rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tabular-nums">
              {activationRate}%
            </p>
            <p className="text-xs text-muted-foreground">
              {activatedCount} of {rows.length} workspaces sent a link to a
              real client
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Median time-to-approval
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tabular-nums">
              {medianHours === null ? "—" : `${medianHours.toFixed(1)}h`}
            </p>
            <p className="text-xs text-muted-foreground">
              across {hoursToDecision.length} decisions
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Approved this week
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tabular-nums">
              {approvedPerWeek[approvedPerWeek.length - 1]?.count ?? 0}
            </p>
            <p className="text-xs text-muted-foreground">
              north star: approved posts/week
            </p>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="mb-2 text-sm font-semibold">
            Approved posts per week
          </h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Week of</TableHead>
                <TableHead className="text-right">Approved</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {approvedPerWeek.map((row) => (
                <TableRow key={row.week}>
                  <TableCell>{weekLabel(row.week)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.count}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div>
          <h2 className="mb-2 text-sm font-semibold">
            Edits-per-draft trend (avg chars-changed ratio)
          </h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Week of</TableHead>
                <TableHead className="text-right">Avg ratio</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {editTrend.map((row) => (
                <TableRow key={row.week}>
                  <TableCell>{weekLabel(row.week)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.avg === null ? "—" : row.avg.toFixed(2)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="mt-1 text-xs text-muted-foreground">
            Lower is better — drafts needing fewer human edits.
          </p>
        </div>
      </section>

      {saved && (
        <p className="text-sm text-emerald-600" role="status">
          Plan updated.
        </p>
      )}
      {error === "bad-plan" && (
        <p className="text-sm text-destructive" role="alert">
          Invalid plan.
        </p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">
          Workspaces ({rows.length})
        </h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Workspace</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Created</TableHead>
              <TableHead>Manual plan toggle</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((workspace) => {
              const toggleTo = workspace.plan === "solo" ? "studio" : "solo";
              const toggleAction = setWorkspacePlanAction.bind(
                null,
                workspace.id,
                toggleTo,
              );
              const foundingAction = toggleFoundingAction.bind(
                null,
                workspace.id,
              );
              return (
                <TableRow key={workspace.id}>
                  <TableCell className="font-medium">{workspace.name}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        workspace.plan === "studio" ? "default" : "outline"
                      }
                    >
                      {planLabel(workspace.plan, false)}
                    </Badge>{" "}
                    {workspace.founding && (
                      <Badge variant="secondary">founding</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {workspace.createdAt.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      <form action={toggleAction}>
                        <SubmitButton
                          variant="outline"
                          size="sm"
                          pendingLabel="Switching…"
                        >
                          Switch to {toggleTo}
                        </SubmitButton>
                      </form>
                      <form action={foundingAction}>
                        <SubmitButton
                          variant="ghost"
                          size="sm"
                          pendingLabel="Saving…"
                        >
                          {workspace.founding
                            ? "Remove founding"
                            : "Mark founding"}
                        </SubmitButton>
                      </form>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </section>
    </main>
  );
}
