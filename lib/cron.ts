import { runNudgeSweep } from "@/lib/nudges";
import { runPublishReminderSweep } from "@/lib/publish-reminder";

/**
 * The scheduled-jobs dispatcher. Runs each job's plain function in sequence;
 * the same dispatcher backs both the Vercel daily cron and the manually
 * triggerable /api/cron/run route, so cadence can change (daily → hourly via
 * an external scheduler) with no code change.
 *
 * Each job is idempotent and elapsed-time driven (it reads timestamps from the
 * DB rather than assuming a fixed interval), so running once a day, hourly, or
 * twice in a row is always safe.
 */
export async function runScheduledJobs(now: Date = new Date()) {
  const nudges = await runNudgeSweep(now);
  const publishReminders = await runPublishReminderSweep(now);
  return { ranAt: now.toISOString(), nudges, publishReminders };
}
