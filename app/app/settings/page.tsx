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
import { and, asc, desc as descSubs, eq, isNotNull } from "drizzle-orm";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getDb } from "@/db";
import { clients, subscriptions } from "@/db/schema";
import { getAiConfig } from "@/lib/ai";
import { requireWorkspace } from "@/lib/auth";
import { getFoundingStatus } from "@/lib/founding";
import {
  hasStudioFeatures,
  planIncludesSummary,
  planLabel,
} from "@/lib/plan";
import {
  deleteAccountAction,
  saveBrandingAction,
  toggleClientNudgesAction,
  updateWorkspaceNameAction,
} from "./actions";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; billing?: string }>;
}) {
  const { saved, error, billing } = await searchParams;
  const billingNotice: Record<string, string> = {
    cancelled: "Checkout cancelled — no charge was made.",
    manual:
      "Online checkout is briefly unavailable — email ankit@rightcoder.net and we'll upgrade you right away.",
    error: "Couldn't start checkout. Please try again in a moment.",
    "portal-unavailable":
      "Couldn't open the billing portal — email ankit@rightcoder.net to change or cancel.",
  };
  const { user, workspace } = await requireWorkspace();
  const studio = hasStudioFeatures(workspace.plan, workspace.founding);
  const aiConfig = getAiConfig();
  const workspaceClients = await getDb().query.clients.findMany({
    where: eq(clients.workspaceId, workspace.id),
    orderBy: [asc(clients.name)],
    columns: { id: true, name: true, status: true, nudgesEnabled: true },
  });
  // Upgrade offers: tiers above the current plan, each going straight to
  // checkout (workspace id rides in metadata). Founding is offered to any
  // non-Studio plan while spots remain (it grants Studio at a locked price).
  const founding = await getFoundingStatus();
  type Offer = {
    plan: "solo" | "studio" | "founding";
    label: string;
    price: string;
    includes: string;
  };
  const rank: Record<string, number> = { free: 0, solo: 1, studio: 2 };
  const allOffers: Offer[] = [
    {
      plan: "solo",
      label: "Solo",
      price: "$49/mo",
      includes: planIncludesSummary("solo", false),
    },
    {
      plan: "studio",
      label: "Studio",
      price: "$119/mo",
      includes: planIncludesSummary("studio", false),
    },
  ];
  if (!founding.soldOut) {
    allOffers.push({
      plan: "founding",
      label: "Founding",
      price: "$290/yr",
      includes: "Studio features · price locked forever",
    });
  }
  const offers: Offer[] = studio
    ? []
    : allOffers.filter(
        (o) => o.plan === "founding" || rank[o.plan] > rank[workspace.plan],
      );

  // Active paid subscription → offer the self-service portal (D2.5).
  const subscription = await getDb().query.subscriptions.findFirst({
    where: and(
      eq(subscriptions.workspaceId, workspace.id),
      isNotNull(subscriptions.customerId),
    ),
    orderBy: [descSubs(subscriptions.createdAt)],
  });
  const hasPortal = Boolean(subscription?.customerId);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">Settings</h1>
        <Badge variant="outline">
          {planLabel(workspace.plan, workspace.founding)}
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
          <CardTitle>Profile & workspace</CardTitle>
          <CardDescription>Signed in as {user.email}.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            action={updateWorkspaceNameAction}
            className="flex max-w-md items-end gap-2"
          >
            <div className="flex flex-1 flex-col gap-2">
              <Label htmlFor="workspace-name">Workspace name</Label>
              <Input
                id="workspace-name"
                name="name"
                required
                maxLength={200}
                defaultValue={workspace.name}
              />
            </div>
            <SubmitButton variant="outline" pendingLabel="Saving…">
              Save
            </SubmitButton>
          </form>
          {error === "bad-name" && (
            <p className="mt-2 text-sm text-destructive" role="alert">
              Workspace name can&apos;t be empty.
            </p>
          )}
        </CardContent>
      </Card>

      {billing && billingNotice[billing] && (
        <p
          className={
            billing === "cancelled"
              ? "text-sm text-muted-foreground"
              : "text-sm text-destructive"
          }
          role="status"
        >
          {billingNotice[billing]}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Plan & billing</CardTitle>
          <CardDescription>
            {workspace.founding
              ? "Founding account — Studio features, price locked."
              : `You're on the ${planLabel(workspace.plan, false)} plan.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 text-sm">
          <p className="text-muted-foreground">
            Includes: {planIncludesSummary(workspace.plan, workspace.founding)}.
          </p>

          {offers.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="font-medium">Upgrade</p>
              <ul className="flex flex-col gap-2">
                {offers.map((offer) => (
                  <li
                    key={offer.plan}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                  >
                    <span>
                      <span className="font-medium">{offer.label}</span>{" "}
                      <span className="text-muted-foreground">
                        {offer.price}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {offer.includes}
                      </span>
                    </span>
                    <Button asChild size="sm">
                      <a href={`/checkout?plan=${offer.plan}`}>
                        Upgrade to {offer.label}
                      </a>
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-muted-foreground">
              You&apos;re on the top tier — thank you for backing GhostDesk.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {hasPortal && (
              <Button asChild variant="outline" size="sm">
                <a href="/billing/portal">Manage billing</a>
              </Button>
            )}
            <span className="text-xs text-muted-foreground">
              Cancel or change anytime
              {hasPortal ? " from the portal" : ""}, or email{" "}
              <a className="underline" href="mailto:ankit@rightcoder.net">
                ankit@rightcoder.net
              </a>
              . Plan changes apply on the next billing event.
            </span>
          </div>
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
              On Free and Solo, client approval pages use neutral GhostDesk
              styling. Upgrade to Studio to put your own logo and color on
              everything your clients see.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Approval reminders per client</CardTitle>
          <CardDescription>
            Automatic 24h/48h nudges; pause them for clients who dislike
            reminders.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {workspaceClients.length === 0 ? (
            <p className="text-sm text-muted-foreground">No clients yet.</p>
          ) : (
            <ul className="flex max-w-md flex-col gap-2">
              {workspaceClients.map((client) => {
                const toggle = toggleClientNudgesAction.bind(null, client.id);
                return (
                  <li
                    key={client.id}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span>
                      {client.name}
                      {client.status !== "active" && (
                        <span className="ml-2 text-xs text-muted-foreground">
                          ({client.status})
                        </span>
                      )}
                    </span>
                    <form action={toggle}>
                      <SubmitButton variant="outline" size="sm">
                        {client.nudgesEnabled ? "Pause nudges" : "Resume nudges"}
                      </SubmitButton>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>AI model</CardTitle>
          <CardDescription>
            Configured via environment variables — read-only here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid max-w-md gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
            <dt className="text-muted-foreground">Provider</dt>
            <dd>{aiConfig.provider}</dd>
            <dt className="text-muted-foreground">Draft model</dt>
            <dd>{aiConfig.models.draft}</dd>
            <dt className="text-muted-foreground">Critique model</dt>
            <dd>{aiConfig.models.critique}</dd>
            <dt className="text-muted-foreground">Extract model</dt>
            <dd>{aiConfig.models.extract}</dd>
            <dt className="text-muted-foreground">Fallback</dt>
            <dd>
              {aiConfig.fallback
                ? `${aiConfig.fallback.provider} / ${aiConfig.fallback.model}`
                : "none"}
            </dd>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your data</CardTitle>
          <CardDescription>
            Download everything in this workspace as JSON. Live approval and
            share tokens are redacted.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <a href="/app/settings/export" download>
              Download JSON export
            </a>
          </Button>
        </CardContent>
      </Card>

      <Card className="border-destructive/50">
        <CardHeader>
          <CardTitle>Delete account</CardTitle>
          <CardDescription>
            Permanently removes your workspace, clients, posts, approvals, and
            sign-in. There is no undo — export your data first.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {error === "confirm-delete" && (
            <p className="mb-2 text-sm text-destructive" role="alert">
              Tick the confirmation box to delete your account.
            </p>
          )}
          <form
            action={deleteAccountAction}
            className="flex max-w-md flex-col gap-3"
          >
            <Textarea
              name="churnReason"
              rows={2}
              maxLength={2000}
              placeholder="Optional: why are you leaving? It genuinely helps."
            />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="confirm" className="size-4" />
              I understand this deletes everything permanently.
            </label>
            <div>
              <SubmitButton variant="destructive" pendingLabel="Deleting…">
                Delete my account
              </SubmitButton>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
