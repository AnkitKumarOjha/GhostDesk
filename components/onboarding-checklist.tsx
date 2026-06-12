import Link from "next/link";
import { and, count, eq, inArray, isNotNull } from "drizzle-orm";
import { getDb } from "@/db";
import {
  approvalLinks,
  approvals,
  clientPosts,
  clients,
  events,
  posts,
  voiceSpecs,
} from "@/db/schema";
import { logEvent } from "@/lib/events";
import {
  buildChecklist,
  isOnboardingComplete,
  type OnboardingState,
} from "@/lib/onboarding";

async function loadState(workspaceId: string): Promise<OnboardingState> {
  const db = getDb();

  const clientCount = await db.$count(
    clients,
    eq(clients.workspaceId, workspaceId),
  );
  if (clientCount === 0) {
    return {
      clientCount: 0,
      maxVoicePostsPerClient: 0,
      hasToneQuiz: false,
      hasVoiceSpec: false,
      hasAiDraft: false,
      approvalLinkSent: false,
      approvalDecided: false,
    };
  }

  const perClient = await db
    .select({ total: count() })
    .from(clientPosts)
    .innerJoin(clients, eq(clientPosts.clientId, clients.id))
    .where(eq(clients.workspaceId, workspaceId))
    .groupBy(clientPosts.clientId);
  const maxVoicePostsPerClient = perClient.reduce(
    (best, row) => Math.max(best, row.total),
    0,
  );

  const quizClient = await db.query.clients.findFirst({
    where: and(
      eq(clients.workspaceId, workspaceId),
      isNotNull(clients.toneQuiz),
    ),
    columns: { id: true },
  });

  const [specRow] = await db
    .select({ id: voiceSpecs.id })
    .from(voiceSpecs)
    .innerJoin(clients, eq(voiceSpecs.clientId, clients.id))
    .where(eq(clients.workspaceId, workspaceId))
    .limit(1);

  const [draftRow] = await db
    .select({ id: posts.id })
    .from(posts)
    .innerJoin(clients, eq(posts.clientId, clients.id))
    .where(
      and(eq(clients.workspaceId, workspaceId), isNotNull(posts.aiDraftText)),
    )
    .limit(1);

  const [linkRow] = await db
    .select({ id: approvalLinks.id })
    .from(approvalLinks)
    .innerJoin(posts, eq(approvalLinks.postId, posts.id))
    .innerJoin(clients, eq(posts.clientId, clients.id))
    .where(eq(clients.workspaceId, workspaceId))
    .limit(1);

  const [decisionRow] = await db
    .select({ id: approvals.id })
    .from(approvals)
    .innerJoin(posts, eq(approvals.postId, posts.id))
    .innerJoin(clients, eq(posts.clientId, clients.id))
    .where(eq(clients.workspaceId, workspaceId))
    .limit(1);

  return {
    clientCount,
    maxVoicePostsPerClient,
    hasToneQuiz: Boolean(quizClient),
    hasVoiceSpec: Boolean(specRow),
    hasAiDraft: Boolean(draftRow),
    approvalLinkSent: Boolean(linkRow),
    approvalDecided: Boolean(decisionRow),
  };
}

/** Logs onboarding_step_completed once per newly completed step (§4.16). */
async function recordStepEvents(
  workspaceId: string,
  doneKeys: string[],
): Promise<void> {
  if (doneKeys.length === 0) return;
  const logged = await getDb().query.events.findMany({
    where: and(
      eq(events.workspaceId, workspaceId),
      inArray(events.name, ["onboarding_step_completed"]),
    ),
    columns: { meta: true },
  });
  const seen = new Set(
    logged
      .map((event) => (event.meta as { step?: string } | null)?.step)
      .filter(Boolean),
  );
  for (const step of doneKeys) {
    if (!seen.has(step)) {
      await logEvent("onboarding_step_completed", {
        workspaceId,
        meta: { step },
      });
    }
  }
}

/** Guided first-run checklist (SPEC §4.15); renders nothing once complete. */
export async function OnboardingChecklist({
  workspaceId,
}: {
  workspaceId: string;
}) {
  const state = await loadState(workspaceId);
  if (isOnboardingComplete(state)) return null;

  const steps = buildChecklist(state);
  await recordStepEvents(
    workspaceId,
    steps.filter((step) => step.done).map((step) => step.key),
  );
  const doneCount = steps.filter((step) => step.done).length;

  return (
    <section className="rounded-lg border bg-muted/20 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Get to your first approval</h2>
        <span className="text-sm text-muted-foreground">
          {doneCount} of {steps.length} done
        </span>
      </div>
      <ol className="mt-3 flex flex-col gap-2">
        {steps.map((step, index) => (
          <li key={step.key} className="flex items-start gap-3 text-sm">
            <span
              aria-hidden
              className={
                step.done
                  ? "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white"
                  : "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] text-muted-foreground"
              }
            >
              {step.done ? "✓" : index + 1}
            </span>
            <div className="min-w-0">
              {step.done ? (
                <span className="text-muted-foreground line-through">
                  {step.label}
                </span>
              ) : (
                <Link href={step.href} className="font-medium hover:underline">
                  {step.label}
                </Link>
              )}
              {!step.done && (
                <p className="text-xs text-muted-foreground">{step.hint}</p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
