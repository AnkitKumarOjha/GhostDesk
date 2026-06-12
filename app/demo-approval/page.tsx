import type { Metadata } from "next";
import Link from "next/link";
import { ApprovalForm } from "@/components/approve/approval-form";
import { LinkedInPreview } from "@/components/posts/linkedin-preview";
import { DEMO_CLIENT, DEMO_POST_TEXT } from "@/lib/demo";
import { splitIntoParagraphs } from "@/lib/post-text";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Live approval demo — GhostDesk",
};

const DEMO_ACCENT = "#0f6b5c";

// D1.6: the real client approval page, rendered with demo content in read-only
// demo mode. Same components the actual client sees — nothing is saved.
export default function DemoApprovalPage() {
  const paragraphs = splitIntoParagraphs(DEMO_POST_TEXT);
  const firstName = DEMO_CLIENT.name.split(" ")[0];

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col gap-5 p-4 pb-10">
      <div
        className="rounded-md px-3 py-2 text-center text-sm font-medium"
        style={{ backgroundColor: "#f2e8d8", color: "#16150f" }}
        role="status"
      >
        This is a live demo — decisions aren&apos;t saved.{" "}
        <Link href="/" className="underline">
          Back to GhostDesk
        </Link>
      </div>

      <header className="flex items-center gap-3 border-b pb-4">
        <div
          className="flex h-8 w-8 items-center justify-center rounded text-xs font-bold text-white"
          style={{ backgroundColor: DEMO_ACCENT }}
        >
          IS
        </div>
        <div>
          <p className="text-sm font-semibold">{DEMO_CLIENT.workspaceName}</p>
          <p className="text-xs text-muted-foreground">
            sent you a post to review
          </p>
        </div>
      </header>

      <h1 className="text-lg font-semibold">Hi {firstName} 👋</h1>
      <p className="-mt-3 text-sm text-muted-foreground">
        Here&apos;s your next LinkedIn post. Approve it, or tell us what to
        change — no login needed.
      </p>

      <LinkedInPreview
        name={DEMO_CLIENT.name}
        headline={DEMO_CLIENT.headline}
        text={DEMO_POST_TEXT}
      />

      <ApprovalForm
        clientName={DEMO_CLIENT.name}
        paragraphs={paragraphs}
        accentColor={DEMO_ACCENT}
        demo
      />
    </main>
  );
}
