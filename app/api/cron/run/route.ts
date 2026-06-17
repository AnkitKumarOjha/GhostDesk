import { NextResponse, type NextRequest } from "next/server";
import { runScheduledJobs } from "@/lib/cron";

// Single daily dispatcher (vercel.json points here at 09:00 UTC). Also safe to
// call manually on any cadence — point an external scheduler (cron-job.org,
// GitHub Actions) at this route with `Authorization: Bearer <CRON_SECRET>` to
// get hourly precision without a code change. The jobs are idempotent and
// elapsed-time driven, so extra or missed runs never double-send or skip.
async function handle(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const result = await runScheduledJobs();
  return NextResponse.json(result);
}

// Vercel Cron issues GET; external schedulers may use either.
export const GET = handle;
export const POST = handle;
