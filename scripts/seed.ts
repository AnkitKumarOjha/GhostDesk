// Demo seed (TASKS C10): a workspace with 2 clients, posts in every status,
// a decided approval, metrics, and one report month.
//
//   npm run seed                  → creates a standalone "Demo Studio"
//   npm run seed -- you@email.com → seeds into that user's workspace
//
// Idempotent: refuses to run twice against the same workspace.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  approvalLinks,
  approvals,
  clientPosts,
  clients,
  metrics,
  postComments,
  posts,
  reports,
  statusHistory,
  users,
  voiceSpecs,
  workspaces,
} from "@/db/schema";
import { generateApprovalToken } from "@/lib/approval-tokens";
import { loadEnv } from "@/lib/load-env";
import { monthKey } from "@/lib/reports";
import { FIXTURE_POSTS, FIXTURE_QUIZ, FIXTURE_SPEC } from "@/evals/fixtures";

const DEMO_CLIENT_NAME = "Demo: Maya Chen";

function daysAgo(days: number, hour = 9): Date {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  date.setUTCHours(hour, 0, 0, 0);
  return date;
}

async function main() {
  loadEnv();
  const db = getDb();
  const email = process.argv[2];

  let workspaceId: string;
  if (email) {
    const user = await db.query.users.findFirst({
      where: eq(users.email, email),
    });
    if (!user) {
      throw new Error(
        `No user with email ${email} — log in once first, then re-run.`,
      );
    }
    const workspace = await db.query.workspaces.findFirst({
      where: eq(workspaces.ownerUserId, user.id),
    });
    if (!workspace) throw new Error(`User ${email} has no workspace.`);
    workspaceId = workspace.id;
  } else {
    const demoUserId = randomUUID();
    await db.insert(users).values({
      id: demoUserId,
      email: `demo+${demoUserId.slice(0, 8)}@example.com`,
      name: "Demo Owner",
    });
    const [workspace] = await db
      .insert(workspaces)
      .values({
        ownerUserId: demoUserId,
        name: "Demo Studio",
        plan: "studio",
        founding: false,
        accentColor: "#0a66c2",
      })
      .returning();
    workspaceId = workspace.id;
  }

  const existing = await db.query.clients.findFirst({
    where: eq(clients.name, DEMO_CLIENT_NAME),
  });
  if (existing) {
    console.log("Demo data already seeded (found", DEMO_CLIENT_NAME, ") — aborting.");
    return;
  }

  // ── Client 1: Maya Chen, fully voice-trained ────────────────────────────
  const [maya] = await db
    .insert(clients)
    .values({
      workspaceId,
      name: DEMO_CLIENT_NAME,
      roleHeadline: "Founder, Hirelight (bootstrapped)",
      company: "Hirelight",
      email: "maya@example.com",
      timezone: "America/New_York",
      cadencePerWeek: 3,
      status: "active",
      toneQuiz: FIXTURE_QUIZ,
    })
    .returning();

  await db.insert(clientPosts).values(
    FIXTURE_POSTS.slice(0, 10).map((text) => ({ clientId: maya.id, text })),
  );
  await db.insert(voiceSpecs).values({
    clientId: maya.id,
    version: 1,
    spec: FIXTURE_SPEC,
    source: "ai",
  });

  // ── Client 2: lighter setup ─────────────────────────────────────────────
  const [dev] = await db
    .insert(clients)
    .values({
      workspaceId,
      name: "Demo: Dev Patel",
      roleHeadline: "Fractional CFO for SaaS",
      email: "dev@example.com",
      cadencePerWeek: 2,
      status: "active",
    })
    .returning();
  await db.insert(clientPosts).values(
    FIXTURE_POSTS.slice(5, 8).map((text) => ({ clientId: dev.id, text })),
  );

  // ── Posts in every status ───────────────────────────────────────────────
  const mk = async (
    clientId: string,
    status: "idea" | "draft" | "in_review" | "approved" | "published",
    brief: string,
    text: string | null,
    extra: Partial<typeof posts.$inferInsert> = {},
  ) => {
    const [post] = await db
      .insert(posts)
      .values({
        clientId,
        status,
        brief,
        currentText: text,
        charCount: text ? text.length : null,
        ...extra,
      })
      .returning();
    await db.insert(statusHistory).values({ postId: post.id, from: null, to: "idea" });
    if (status !== "idea") {
      await db
        .insert(statusHistory)
        .values({ postId: post.id, from: "idea", to: status, at: daysAgo(3) });
    }
    return post;
  };

  await mk(maya.id, "idea", "Why we publish our roadmap publicly", null);
  await mk(
    maya.id,
    "draft",
    "Lessons from our worst quarter",
    FIXTURE_POSTS[9],
    { aiDraftText: FIXTURE_POSTS[9] },
  );

  const inReview = await mk(
    maya.id,
    "in_review",
    "Why we don't do paid ads",
    FIXTURE_POSTS[0],
    { sentText: FIXTURE_POSTS[0], scheduledFor: daysAgo(-3).toISOString().slice(0, 10) },
  );
  await db.insert(approvalLinks).values({
    postId: inReview.id,
    token: generateApprovalToken(),
    status: "active",
    sentText: FIXTURE_POSTS[0],
    expiresAt: daysAgo(-12),
  });

  // Approved post with a DECIDED approval + a client comment.
  const approved = await mk(
    maya.id,
    "approved",
    "The hire that failed the take-home",
    FIXTURE_POSTS[2],
    { sentText: FIXTURE_POSTS[2], scheduledFor: daysAgo(-1).toISOString().slice(0, 10) },
  );
  const [decidedLink] = await db
    .insert(approvalLinks)
    .values({
      postId: approved.id,
      token: generateApprovalToken(),
      status: "decided",
      sentText: FIXTURE_POSTS[2],
      createdAt: daysAgo(2),
    })
    .returning();
  const [decision] = await db
    .insert(approvals)
    .values({
      postId: approved.id,
      approvalLinkId: decidedLink.id,
      decision: "approved",
      decidedName: "Maya Chen",
      comment: "Love this one. Ship it.",
      decidedAt: daysAgo(1, 20),
      userAgent: "Demo seed",
    })
    .returning();
  await db.insert(postComments).values({
    postId: approved.id,
    approvalId: decision.id,
    paragraphIndex: 1,
    body: "Can we keep this line exactly as is? It's perfect.",
  });

  // Two published posts this month, with metrics → one report month.
  const published1 = await mk(
    maya.id,
    "published",
    "Remote didn't kill culture",
    FIXTURE_POSTS[4],
    { sentText: FIXTURE_POSTS[4], publishedAt: daysAgo(9, 14) },
  );
  const published2 = await mk(
    dev.id,
    "published",
    "Churn dropped when cancelling got easier",
    FIXTURE_POSTS[6],
    { sentText: FIXTURE_POSTS[6], publishedAt: daysAgo(4, 15) },
  );
  await db.insert(metrics).values([
    {
      postId: published1.id,
      impressions: 18200,
      reactions: 312,
      comments: 47,
      reposts: 12,
      dms: 6,
      leads: 3,
      meetings: 1,
    },
    {
      postId: published2.id,
      impressions: 7400,
      reactions: 141,
      comments: 19,
      reposts: 4,
      dms: 2,
      leads: 1,
      meetings: 1,
    },
  ]);

  const thisMonth = new Date().toISOString().slice(0, 7);
  await db.insert(reports).values({
    clientId: maya.id,
    month: monthKey(thisMonth),
    narrative:
      "Maya, here's the month in one line: the work is generating real conversations. One meeting booked, three leads in the pipeline, and six DMs started from two posts. Reach held steady at 18k impressions while we kept your voice exactly where it should be — short, contrarian, zero fluff.",
  });

  console.log("Seeded demo workspace", workspaceId);
  console.log("- 2 clients, posts in every status, decided approval, metrics,");
  console.log(`- report for ${thisMonth} on ${DEMO_CLIENT_NAME}.`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
