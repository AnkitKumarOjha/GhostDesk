import { NextResponse, type NextRequest } from "next/server";
import { runPublishReminderSweep } from "@/lib/publish-reminder";

// Every morning via vercel.json. Vercel sends Authorization: Bearer <CRON_SECRET>.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const result = await runPublishReminderSweep();
  return NextResponse.json(result);
}
