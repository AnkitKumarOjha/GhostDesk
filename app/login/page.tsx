import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sendMagicLink } from "./actions";

const errorMessages: Record<string, string> = {
  "invalid-email": "That doesn't look like a valid email address.",
  "send-failed": "Couldn't send the magic link. Please try again.",
  auth: "That link is invalid or has expired. Request a new one.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string; next?: string }>;
}) {
  const { sent, error, next } = await searchParams;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Sign in to GhostDesk</CardTitle>
          <CardDescription>
            We&apos;ll email you a magic link — no password needed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sent ? (
            <p className="text-sm" role="status">
              Check your inbox — we sent you a sign-in link. It expires in an
              hour.
            </p>
          ) : (
            <form action={sendMagicLink} className="flex flex-col gap-4">
              {safeNext && <input type="hidden" name="next" value={safeNext} />}
              {error && (
                <p className="text-sm text-destructive" role="alert">
                  {errorMessages[error] ?? "Something went wrong. Try again."}
                </p>
              )}
              <div className="flex flex-col gap-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@example.com"
                />
              </div>
              <SubmitButton pendingLabel="Sending…">
                Send magic link
              </SubmitButton>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
