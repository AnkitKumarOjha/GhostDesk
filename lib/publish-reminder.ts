import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { clients, posts, users, workspaces } from "@/db/schema";
import { toDateKey } from "@/lib/calendar";
import { sendEmail } from "@/lib/email";
import { renderEmail } from "@/lib/email-templates";

/**
 * Morning sweep: emails each ghostwriter the approved posts scheduled for
 * today, one email per workspace. (SPEC §4.12)
 */
export async function runPublishReminderSweep(now: Date = new Date()) {
  const db = getDb();
  const today = toDateKey(now);

  const rows = await db
    .select({
      post: posts,
      client: clients,
      workspace: workspaces,
      ownerEmail: users.email,
    })
    .from(posts)
    .innerJoin(clients, eq(posts.clientId, clients.id))
    .innerJoin(workspaces, eq(clients.workspaceId, workspaces.id))
    .innerJoin(users, eq(workspaces.ownerUserId, users.id))
    .where(and(eq(posts.status, "approved"), eq(posts.scheduledFor, today)));

  const byWorkspace = new Map<string, typeof rows>();
  for (const row of rows) {
    byWorkspace.set(row.workspace.id, [
      ...(byWorkspace.get(row.workspace.id) ?? []),
      row,
    ]);
  }

  let emailed = 0;
  const queueUrl = `${process.env.APP_URL ?? "http://localhost:3000"}/app/queue`;

  for (const workspaceRows of byWorkspace.values()) {
    const { ownerEmail } = workspaceRows[0];
    const bullets = workspaceRows.map(({ post, client }) => {
      const firstLine =
        (post.currentText ?? post.sentText ?? "Untitled").split("\n")[0];
      const title =
        firstLine.length > 70 ? `${firstLine.slice(0, 70)}…` : firstLine;
      return `${client.name}: ${title}`;
    });

    const { html, text } = renderEmail({
      heading: "Posts to publish today",
      paragraphs: ["Good morning! These approved posts are scheduled for today:"],
      bullets,
      button: { label: "Open your queue", url: queueUrl },
    });
    const result = await sendEmail({
      to: ownerEmail,
      workspaceId: workspaceRows[0].workspace.id,
      kind: "publish_reminder",
      subject: `${workspaceRows.length} post${workspaceRows.length > 1 ? "s" : ""} to publish today`,
      text,
      html,
    });
    if (result.sent) emailed += 1;
  }

  return { postsDue: rows.length, emailed };
}
