/* eslint-disable @next/next/no-img-element */
// Public read-only report view (SPEC §4.14): tokenized, no login, print-styled
// for A4 "Save as PDF". Mobile-first like every client-facing page.
import { createHash } from "node:crypto";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { PrintButton } from "@/components/print-button";
import { getDb } from "@/db";
import { clients, reports, workspaces } from "@/db/schema";
import { isValidTokenFormat } from "@/lib/approval-tokens";
import { hasStudioFeatures } from "@/lib/plan";
import { rateLimit } from "@/lib/rate-limit";
import { formatMonth, summarizeMonth } from "@/lib/reports";
import { loadMonthRows } from "@/app/app/clients/[id]/reports/data";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Monthly report",
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default async function SharedReportPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!isValidTokenFormat(token)) notFound();

  const headerStore = await headers();
  const ip =
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const tokenDigest = createHash("sha256")
    .update(token)
    .digest("hex")
    .slice(0, 16);
  const ipLimit = rateLimit(`report-get:ip:${ip}`, {
    limit: 60,
    windowMs: 60_000,
  });
  const tokenLimit = rateLimit(`report-get:token:${tokenDigest}`, {
    limit: 300,
    windowMs: 60 * 60_000,
  });
  if (!ipLimit.allowed || !tokenLimit.allowed) {
    return (
      <main className="mx-auto max-w-lg p-6 text-center">
        <h1 className="text-xl font-semibold">Slow down a moment</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Too many requests. Wait a minute and reload the page.
        </p>
      </main>
    );
  }

  const db = getDb();
  const [row] = await db
    .select({ report: reports, client: clients, workspace: workspaces })
    .from(reports)
    .innerJoin(clients, eq(reports.clientId, clients.id))
    .innerJoin(workspaces, eq(clients.workspaceId, workspaces.id))
    .where(eq(reports.shareToken, token));
  if (!row) notFound();

  const { report, client, workspace } = row;
  const month = report.month.slice(0, 7);
  const rows = await loadMonthRows(client.id, month);
  const summary = summarizeMonth(rows);

  const branded = hasStudioFeatures(workspace.plan, workspace.founding);
  const accent = branded ? workspace.accentColor : null;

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

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 pb-12 print:max-w-none print:p-0">
      <header
        className="flex items-center gap-3 border-b-4 pb-3"
        style={{ borderColor: accent ?? "#e5e7eb" }}
      >
        {branded && workspace.logoUrl ? (
          <img
            src={workspace.logoUrl}
            alt={`${workspace.name} logo`}
            className="h-12 w-12 rounded object-contain"
          />
        ) : null}
        <div>
          <p className="text-sm font-semibold">
            {branded ? workspace.name : "GhostDesk"}
          </p>
          <h1 className="text-2xl font-semibold">
            {client.name} — {formatMonth(month)}
          </h1>
        </div>
        <div className="ml-auto">
          <PrintButton />
        </div>
      </header>

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Pipeline
        </h2>
        <div className="grid grid-cols-3 gap-3">
          {pipeline.map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border p-3 text-center"
              style={{ borderColor: accent ?? undefined }}
            >
              <p className="text-3xl font-semibold tabular-nums">
                {stat.value.toLocaleString("en-US")}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Reach
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {reach.map((stat) => (
            <div key={stat.label} className="rounded-lg border p-3">
              <p className="text-xl font-semibold tabular-nums">
                {stat.value.toLocaleString("en-US")}
              </p>
              <p className="text-xs text-muted-foreground">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {report.narrative && (
        <section className="rounded-lg bg-muted/30 p-4 print:bg-transparent print:p-0">
          <p className="whitespace-pre-wrap text-sm leading-relaxed">
            {report.narrative}
          </p>
        </section>
      )}

      {summary.bestPost && (
        <section className="break-inside-avoid">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Best post — {summary.bestPost.impressions?.toLocaleString("en-US")}{" "}
            impressions
          </h2>
          <article className="rounded-lg border p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-sm font-semibold">
                {initials(client.name)}
              </div>
              <div>
                <p className="text-sm font-semibold">{client.name}</p>
                {client.roleHeadline && (
                  <p className="text-xs text-muted-foreground">
                    {client.roleHeadline}
                  </p>
                )}
              </div>
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm">
              {summary.bestPost.text}
            </p>
          </article>
        </section>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          All posts ({summary.postCount})
        </h2>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No posts published this month.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-1 pr-2 font-medium">Date</th>
                <th className="py-1 pr-2 font-medium">Post</th>
                <th className="py-1 pl-2 text-right font-medium">Impr.</th>
                <th className="py-1 pl-2 text-right font-medium">React.</th>
                <th className="py-1 pl-2 text-right font-medium">DMs</th>
                <th className="py-1 pl-2 text-right font-medium">Leads</th>
                <th className="py-1 pl-2 text-right font-medium">Mtgs</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.postId} className="border-b last:border-0">
                  <td className="whitespace-nowrap py-1.5 pr-2">
                    {row.publishedAt.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}
                  </td>
                  <td className="max-w-56 truncate py-1.5 pr-2">
                    {row.text.split("\n")[0] || "—"}
                  </td>
                  {[row.impressions, row.reactions, row.dms, row.leads, row.meetings].map(
                    (value, index) => (
                      <td
                        key={index}
                        className="py-1.5 pl-2 text-right tabular-nums"
                      >
                        {value?.toLocaleString("en-US") ?? "—"}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <footer className="mt-4 text-center text-xs text-muted-foreground print:hidden">
        Prepared with {branded ? workspace.name : "GhostDesk"} · read-only
        report
      </footer>
    </main>
  );
}
