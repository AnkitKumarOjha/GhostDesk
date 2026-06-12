// Shared month-rows loader for the report page and its actions.
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { metrics, posts } from "@/db/schema";
import { monthRange, type ReportPostRow } from "@/lib/reports";

export async function loadMonthRows(
  clientId: string,
  month: string,
): Promise<ReportPostRow[]> {
  const { start, end } = monthRange(month);
  const rows = await getDb()
    .select({
      postId: posts.id,
      text: posts.currentText,
      sentText: posts.sentText,
      publishedAt: posts.publishedAt,
      impressions: metrics.impressions,
      reactions: metrics.reactions,
      comments: metrics.comments,
      reposts: metrics.reposts,
      dms: metrics.dms,
      leads: metrics.leads,
      meetings: metrics.meetings,
    })
    .from(posts)
    .leftJoin(metrics, eq(metrics.postId, posts.id))
    .where(
      and(
        eq(posts.clientId, clientId),
        eq(posts.status, "published"),
        gte(posts.publishedAt, start),
        lt(posts.publishedAt, end),
      ),
    )
    .orderBy(asc(posts.publishedAt));

  return rows
    .filter((row) => row.publishedAt != null)
    .map((row) => ({
      postId: row.postId,
      text: row.text ?? row.sentText ?? "",
      publishedAt: row.publishedAt as Date,
      impressions: row.impressions,
      reactions: row.reactions,
      comments: row.comments,
      reposts: row.reposts,
      dms: row.dms,
      leads: row.leads,
      meetings: row.meetings,
    }));
}
