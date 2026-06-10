import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-4xl font-bold tracking-tight">GhostDesk</h1>
      <p className="max-w-md text-lg text-muted-foreground">
        The back office for LinkedIn ghostwriters. Voice-true drafts, no-login
        client approvals, and proof of value — we never touch your LinkedIn
        account.
      </p>
      <Button asChild size="lg">
        <Link href="/app">Open the app</Link>
      </Button>
    </main>
  );
}
