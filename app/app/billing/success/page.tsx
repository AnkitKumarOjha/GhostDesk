import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireWorkspace } from "@/lib/auth";
import { hasStudioFeatures } from "@/lib/plan";

const PLAN_LABEL: Record<string, string> = {
  solo: "Solo",
  studio: "Studio",
  founding: "Founding",
};

// Post-checkout welcome (D2.2). The plan unlocks via webhook, which can lag a
// few seconds — so this is a warm welcome + status, not a hard gate.
export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const { plan } = await searchParams;
  const { workspace } = await requireWorkspace();
  const planLabel = plan ? PLAN_LABEL[plan] : undefined;
  const alreadyActive = hasStudioFeatures(workspace.plan, workspace.founding);

  return (
    <div className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-6 py-16 text-center">
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="text-2xl">
            {planLabel ? `Welcome to ${planLabel} 🎉` : "Payment received 🎉"}
          </CardTitle>
          <CardDescription>
            Thanks for backing GhostDesk. Your receipt is on its way by email.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {alreadyActive
              ? "Your plan is active. Everything's unlocked."
              : "We're activating your plan now — it unlocks within a few seconds of the payment confirmation. Refresh if you don't see it yet."}
          </p>
          <div className="flex justify-center gap-2">
            <Button asChild>
              <Link href="/app">Go to dashboard</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/app/settings">View billing</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
