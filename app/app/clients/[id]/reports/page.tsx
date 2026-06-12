/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { hasStudioFeatures } from "@/lib/plan";
import { LinkedInPreview } from "@/components/posts/linkedin-preview";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { getDb } from "@/db";
import { clients, reports } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
import {
  formatMonth,
  monthKey,
  recentMonths,
  summarizeMonth,
} from "@/lib/reports";
import { CopyTextButton } from "@/components/copy-text-button";
import {
  disableShareAction,
  enableShareAction,
  generateNarrativeAction,
  saveNarrativeAction,
} from "./actions";
import { loadMonthRows } from "./data";

export default async function ClientReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    month?: string;
    saved?: string;
    generated?: string;
    error?: string;
  }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const client = await db.query.clients.findFirst({
    where: and(eq(clients.id, id), eq(clients.workspaceId, workspace.id)),
  });
  if (!client) notFound();

  const months = recentMonths(new Date(), 12);
  const month = /^\d{4}-\d{2}$/.test(query.month ?? "")
    ? (query.month as string)
    : months[0];

  const rows = await loadMonthRows(client.id, month);
  const summary = summarizeMonth(rows);
  const report = await db.query.reports.findFirst({
    where: and(eq(reports.clientId, client.id), eq(reports.month, monthKey(month))),
  });

  const generateAction = generateNarrativeAction.bind(null, client.id, month);
  const saveAction = saveNarrativeAction.bind(null, client.id, month);
  const enableShare = enableShareAction.bind(null, client.id, month);
  const disableShare = disableShareAction.bind(null, client.id, month);
  const shareUrl = report?.shareToken
    ? `${process.env.APP_URL ?? "http://localhost:3000"}/report/${report.shareToken}`
    : null;

  const pipeline = [
    { label: "Meetings booked", value: summary.totals.meetings },
    { label: "Leads / conversations", value: summary.totals.leads },
    { label: "DMs received", value: summary.totals.dms },
  ];
  const reach = [
    { label: "Impressions", value: summary.totals.impressions },
    { label: "Reactions", value: summary.totals.reactions },
    { label: "Comments", value: summary.totals.comments },
    { label: "Reposts", value: summary.totals.reposts },
  ];

  const branded = hasStudioFeatures(workspace.plan, workspace.founding);

  return (
    <div className="flex flex-col gap-6">
      {branded && (workspace.logoUrl || workspace.accentColor) && (
        <div
          className="flex items-center gap-3 rounded-lg border-2 p-3"
          style={{ borderColor: workspace.accentColor ?? undefined }}
        >
          {workspace.logoUrl && (
            <img
              src={workspace.logoUrl}
              alt={`${workspace.name} logo`}
              className="h-10 w-10 rounded object-contain"
            />
          )}
          <p className="font-semibold">{workspace.name}</p>
          <span className="ml-auto text-xs text-muted-foreground">
            White-label preview — this header appears on the shared report.
          </span>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">
            Monthly report — {formatMonth(month)}
          </h1>
          <p className="text-sm text-muted-foreground">
            <Link href={`/app/clients/${client.id}`} className="underline">
              {client.name}
            </Link>{" "}
            · {summary.postCount} published{" "}
            {summary.postCount === 1 ? "post" : "posts"}
          </p>
        </div>
        <form method="GET" className="flex items-center gap-2">
          <select
            name="month"
            defaultValue={month}
            className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs"
          >
            {months.map((value) => (
              <option key={value} value={value}>
                {formatMonth(value)}
              </option>
            ))}
          </select>
          <Button type="submit" variant="outline" size="sm">
            View
          </Button>
        </form>
      </div>

      {query.saved && (
        <p className="text-sm text-emerald-600" role="status">
          Narrative saved.
        </p>
      )}
      {query.generated && (
        <p className="text-sm text-emerald-600" role="status">
          Narrative drafted — edit it below before sharing.
        </p>
      )}

      <section className="grid gap-3 sm:grid-cols-3">
        {pipeline.map((stat) => (
          <Card key={stat.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {stat.label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold tabular-nums">
                {stat.value.toLocaleString("en-US")}
              </p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {reach.map((stat) => (
          <div key={stat.label} className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">{stat.label}</p>
            <p className="text-xl font-semibold tabular-nums">
              {stat.value.toLocaleString("en-US")}
            </p>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3 rounded-lg border p-4">
        <h2 className="text-sm font-semibold">Share with the client</h2>
        {shareUrl ? (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <code className="max-w-full truncate rounded bg-muted px-2 py-1 text-xs">
                {shareUrl}
              </code>
              <CopyTextButton text={shareUrl} />
            </div>
            <p className="text-xs text-muted-foreground">
              Read-only, no login. The print-ready view has a “Save as PDF”
              button.
            </p>
            <form action={disableShare}>
              <SubmitButton variant="outline" size="sm" pendingLabel="Revoking…">
                Revoke link
              </SubmitButton>
            </form>
          </div>
        ) : (
          <form action={enableShare}>
            <SubmitButton variant="outline" size="sm" pendingLabel="Creating…">
              Create share link
            </SubmitButton>
          </form>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-lg border p-4">
        <h2 className="text-sm font-semibold">Narrative</h2>
        <form action={saveAction} className="flex flex-col gap-3">
          <Textarea
            name="narrative"
            rows={5}
            defaultValue={report?.narrative ?? ""}
            placeholder="Generate a draft below, or write your own summary."
          />
          <div className="flex flex-wrap gap-2">
            <SubmitButton size="sm" pendingLabel="Saving…">
              Save narrative
            </SubmitButton>
            <SubmitButton
              size="sm"
              variant="outline"
              formAction={generateAction}
              pendingLabel="Drafting…"
            >
              {report?.narrative ? "Regenerate draft" : "Generate draft"}
            </SubmitButton>
          </div>
        </form>
      </section>

      {summary.bestPost && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">
            Best post —{" "}
            {summary.bestPost.impressions?.toLocaleString("en-US")} impressions
          </h2>
          <LinkedInPreview
            name={client.name}
            headline={client.roleHeadline}
            text={summary.bestPost.text}
            className="max-w-xl"
          />
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">All published posts</h2>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing published in {formatMonth(month)} yet. Posts appear here
            once marked as published, with whatever metrics you&apos;ve
            entered.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Post</TableHead>
                <TableHead className="text-right">Impr.</TableHead>
                <TableHead className="text-right">React.</TableHead>
                <TableHead className="text-right">Comm.</TableHead>
                <TableHead className="text-right">Reposts</TableHead>
                <TableHead className="text-right">DMs</TableHead>
                <TableHead className="text-right">Leads</TableHead>
                <TableHead className="text-right">Mtgs</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.postId}>
                  <TableCell className="whitespace-nowrap">
                    {row.publishedAt.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}
                  </TableCell>
                  <TableCell className="max-w-64">
                    <Link
                      href={`/app/posts/${row.postId}`}
                      className="block truncate underline-offset-2 hover:underline"
                    >
                      {row.text.split("\n")[0] || "(untitled)"}
                    </Link>
                  </TableCell>
                  {[
                    row.impressions,
                    row.reactions,
                    row.comments,
                    row.reposts,
                    row.dms,
                    row.leads,
                    row.meetings,
                  ].map((value, index) => (
                    <TableCell key={index} className="text-right tabular-nums">
                      {value?.toLocaleString("en-US") ?? "—"}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
