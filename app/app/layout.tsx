import Link from "next/link";
import { redirect } from "next/navigation";
import { AppToaster } from "@/components/app-toaster";
import { ChatWidget } from "@/components/chat/chat-widget";
import { FreePlanBanner } from "@/components/free-plan-banner";
import { NotificationBell } from "@/components/notification-bell";
import { Button } from "@/components/ui/button";
import { hasStudioFeatures } from "@/lib/plan";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureUserAndWorkspace } from "@/lib/workspace";
import { signOut } from "@/app/login/actions";

const navItems = [
  { href: "/app", label: "Dashboard" },
  { href: "/app/clients", label: "Clients" },
  { href: "/app/calendar", label: "Calendar" },
  { href: "/app/queue", label: "Queue" },
  { href: "/app/settings", label: "Settings" },
];

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    redirect("/login");
  }

  const { workspace } = await ensureUserAndWorkspace({
    id: user.id,
    email: user.email,
    name:
      typeof user.user_metadata?.name === "string"
        ? user.user_metadata.name
        : null,
  });

  // Show the upgrade nudge only on the unpaid Free plan.
  const onFree =
    workspace.plan === "free" &&
    !hasStudioFeatures(workspace.plan, workspace.founding);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-6">
            <Link href="/app" className="font-bold">
              GhostDesk
            </Link>
            <nav className="flex items-center gap-4 text-sm">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="text-muted-foreground hover:text-foreground"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-muted-foreground sm:inline">
              {workspace.name}
            </span>
            <NotificationBell workspaceId={workspace.id} />
            <form action={signOut}>
              <Button variant="ghost" size="sm" type="submit">
                Sign out
              </Button>
            </form>
          </div>
        </div>
      </header>
      {onFree && <FreePlanBanner />}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {children}
      </main>
      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground">
          <span>
            Need a hand?{" "}
            <a
              className="underline"
              href="mailto:ankit@rightcoder.net"
            >
              ankit@rightcoder.net
            </a>
          </span>
          <span className="flex gap-3">
            <Link href="/legal/terms" className="hover:text-foreground">
              Terms
            </Link>
            <Link href="/legal/privacy" className="hover:text-foreground">
              Privacy
            </Link>
            <Link href="/app/settings" className="hover:text-foreground">
              Export data
            </Link>
          </span>
        </div>
      </footer>
      <AppToaster />
      <ChatWidget variant="app" />
    </div>
  );
}
