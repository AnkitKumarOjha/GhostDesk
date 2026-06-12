/* eslint-disable @next/next/no-img-element */
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/submit-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireWorkspace } from "@/lib/auth";
import { getBillingProvider } from "@/lib/billing";
import { hasStudioFeatures } from "@/lib/plan";
import { saveBrandingAction } from "./actions";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { saved, error } = await searchParams;
  const { user, workspace } = await requireWorkspace();
  const studio = hasStudioFeatures(workspace.plan, workspace.founding);
  const upgradeUrl = studio
    ? null
    : getBillingProvider().checkoutUrl({
        workspaceId: workspace.id,
        plan: "studio",
        email: user.email ?? null,
      });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">Settings</h1>
        <Badge variant="outline">
          {workspace.founding ? "Founding" : workspace.plan}
        </Badge>
      </div>

      {saved && (
        <p className="text-sm text-emerald-600" role="status">
          Saved.
        </p>
      )}
      {error === "studio-only" && (
        <p className="text-sm text-destructive" role="alert">
          White-label branding is a Studio feature.
        </p>
      )}
      {error === "bad-color" && (
        <p className="text-sm text-destructive" role="alert">
          Accent color must be a hex value like #0a66c2.
        </p>
      )}
      {error && !["studio-only", "bad-color"].includes(error) && (
        <p className="text-sm text-destructive" role="alert">
          {decodeURIComponent(error)}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Billing</CardTitle>
          <CardDescription>
            {workspace.founding
              ? "Founding account — Studio features, price locked."
              : `You're on the ${workspace.plan} plan.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          {studio ? (
            <p className="text-muted-foreground">
              Studio: unlimited clients, white-label approval pages and
              reports.
            </p>
          ) : upgradeUrl ? (
            <p>
              Solo includes up to 5 clients.{" "}
              <a
                href={upgradeUrl}
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                Upgrade to Studio
              </a>{" "}
              — after paying, your plan is activated within a day (manual for
              now).
            </p>
          ) : (
            <p className="text-muted-foreground">
              Solo includes up to 5 clients. Contact us to upgrade to Studio.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>White-label branding</CardTitle>
          <CardDescription>
            Your logo and accent color appear on client approval pages and
            shared reports{studio ? "." : " — available on the Studio plan."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {studio ? (
            <form
              action={saveBrandingAction}
              className="flex max-w-md flex-col gap-4"
            >
              <div className="flex items-center gap-4">
                {workspace.logoUrl ? (
                  <img
                    src={workspace.logoUrl}
                    alt={`${workspace.name} logo`}
                    className="h-12 w-12 rounded object-contain"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded bg-muted text-xs text-muted-foreground">
                    none
                  </div>
                )}
                <div className="flex flex-1 flex-col gap-2">
                  <Label htmlFor="logo">Logo (PNG/JPEG/WebP/SVG, ≤1 MB)</Label>
                  <Input
                    id="logo"
                    name="logo"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  />
                </div>
              </div>
              {workspace.logoUrl && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="removeLogo" className="size-4" />
                  Remove current logo
                </label>
              )}
              <div className="flex flex-col gap-2">
                <Label htmlFor="accentColor">Accent color</Label>
                <div className="flex items-center gap-2">
                  <input
                    id="accentColor"
                    name="accentColor"
                    type="color"
                    defaultValue={workspace.accentColor ?? "#0a66c2"}
                    className="h-9 w-14 cursor-pointer rounded border"
                  />
                  <span className="text-xs text-muted-foreground">
                    Used for buttons and headers on client-facing pages.
                  </span>
                </div>
              </div>
              <div>
                <SubmitButton pendingLabel="Saving…">
                  Save branding
                </SubmitButton>
              </div>
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">
              On Solo, client approval pages use neutral GhostDesk styling.
              Upgrade to Studio to put your own logo and color on everything
              your clients see.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
