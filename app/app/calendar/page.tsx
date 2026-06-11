import Link from "next/link";
import { and, asc, eq, gte, inArray, isNotNull, lte } from "drizzle-orm";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { clients, posts } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
import {
  addDays,
  addMonths,
  clientColorClass,
  fromDateKey,
  isSameMonth,
  monthGrid,
  toDateKey,
  weekDays,
} from "@/lib/calendar";
import { POST_STATUS_LABELS } from "@/lib/post-status";
import { cn } from "@/lib/utils";

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const dateKeyPattern = /^\d{4}-\d{2}-\d{2}$/;

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; date?: string }>;
}) {
  const params = await searchParams;
  const view = params.view === "week" ? "week" : "month";
  const anchor =
    params.date && dateKeyPattern.test(params.date)
      ? fromDateKey(params.date)
      : fromDateKey(toDateKey(new Date()));

  const { workspace } = await requireWorkspace();
  const db = getDb();

  const workspaceClients = await db.query.clients.findMany({
    where: eq(clients.workspaceId, workspace.id),
    orderBy: [asc(clients.createdAt)],
  });
  const colorByClient = new Map(
    workspaceClients.map((client, index) => [
      client.id,
      clientColorClass(index),
    ]),
  );
  const nameByClient = new Map(
    workspaceClients.map((client) => [client.id, client.name]),
  );

  const weeks = view === "month" ? monthGrid(anchor) : [weekDays(anchor)];
  const rangeStart = toDateKey(weeks[0][0]);
  const rangeEnd = toDateKey(weeks[weeks.length - 1][6]);

  const scheduledPosts =
    workspaceClients.length === 0
      ? []
      : await db
          .select({
            id: posts.id,
            clientId: posts.clientId,
            status: posts.status,
            brief: posts.brief,
            currentText: posts.currentText,
            scheduledFor: posts.scheduledFor,
          })
          .from(posts)
          .where(
            and(
              inArray(
                posts.clientId,
                workspaceClients.map((client) => client.id),
              ),
              isNotNull(posts.scheduledFor),
              gte(posts.scheduledFor, rangeStart),
              lte(posts.scheduledFor, rangeEnd),
            ),
          );

  const postsByDay = new Map<string, typeof scheduledPosts>();
  for (const post of scheduledPosts) {
    const key = post.scheduledFor!;
    postsByDay.set(key, [...(postsByDay.get(key) ?? []), post]);
  }

  const prev =
    view === "month"
      ? toDateKey(addMonths(anchor, -1))
      : toDateKey(addDays(anchor, -7));
  const next =
    view === "month"
      ? toDateKey(addMonths(anchor, 1))
      : toDateKey(addDays(anchor, 7));
  const todayKey = toDateKey(new Date());

  const heading =
    view === "month"
      ? anchor.toLocaleDateString("en-US", {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        })
      : `Week of ${weeks[0][0].toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          timeZone: "UTC",
        })}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{heading}</h1>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/app/calendar?view=${view}&date=${prev}`}>←</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/app/calendar?view=${view}&date=${todayKey}`}>
              Today
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/app/calendar?view=${view}&date=${next}`}>→</Link>
          </Button>
          <div className="ml-2 flex rounded-md border">
            <Link
              href={`/app/calendar?view=month&date=${toDateKey(anchor)}`}
              className={cn(
                "px-3 py-1 text-sm",
                view === "month" && "bg-muted font-medium",
              )}
            >
              Month
            </Link>
            <Link
              href={`/app/calendar?view=week&date=${toDateKey(anchor)}`}
              className={cn(
                "px-3 py-1 text-sm",
                view === "week" && "bg-muted font-medium",
              )}
            >
              Week
            </Link>
          </div>
        </div>
      </div>

      {workspaceClients.length > 0 && (
        <div className="flex flex-wrap gap-3 text-xs">
          {workspaceClients.map((client) => (
            <span key={client.id} className="flex items-center gap-1.5">
              <span
                className={cn(
                  "inline-block size-2.5 rounded-full",
                  colorByClient.get(client.id),
                )}
              />
              {client.name}
            </span>
          ))}
        </div>
      )}

      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border bg-border">
        {WEEKDAY_LABELS.map((label) => (
          <div
            key={label}
            className="bg-muted px-2 py-1 text-xs font-medium text-muted-foreground"
          >
            {label}
          </div>
        ))}
        {weeks.flat().map((day) => {
          const key = toDateKey(day);
          const dayPosts = postsByDay.get(key) ?? [];
          const inMonth = view === "week" || isSameMonth(day, anchor);
          return (
            <div
              key={key}
              className={cn(
                "flex flex-col gap-1 bg-background p-1.5",
                view === "week" ? "min-h-48" : "min-h-24",
                !inMonth && "bg-muted/40 text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "text-xs",
                  key === todayKey &&
                    "flex size-5 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground",
                )}
              >
                {day.getUTCDate()}
              </span>
              {dayPosts.map((post) => {
                const title =
                  (post.currentText || post.brief || "Untitled").split(
                    "\n",
                  )[0] ?? "";
                return (
                  <Link
                    key={post.id}
                    href={`/app/posts/${post.id}`}
                    title={`${nameByClient.get(post.clientId)} — ${POST_STATUS_LABELS[post.status]}`}
                    className={cn(
                      "truncate rounded px-1.5 py-0.5 text-xs text-white",
                      colorByClient.get(post.clientId),
                    )}
                  >
                    {title}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </div>

      {scheduledPosts.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Nothing scheduled in this {view}. Set a post&apos;s “scheduled for”
          date in the editor and it&apos;ll show up here.
        </p>
      )}
    </div>
  );
}
