import { desc } from "drizzle-orm";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/submit-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getDb } from "@/db";
import { workspaces } from "@/db/schema";
import {
  requireAdmin,
  setWorkspacePlanAction,
  toggleFoundingAction,
} from "./actions";

export const metadata = { robots: { index: false, follow: false } };

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { saved, error } = await searchParams;
  await requireAdmin();

  const rows = await getDb().query.workspaces.findMany({
    orderBy: [desc(workspaces.createdAt)],
    limit: 200,
  });

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">Admin</h1>

      {saved && (
        <p className="text-sm text-emerald-600" role="status">
          Plan updated.
        </p>
      )}
      {error === "bad-plan" && (
        <p className="text-sm text-destructive" role="alert">
          Invalid plan.
        </p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">
          Workspaces ({rows.length})
        </h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Workspace</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Created</TableHead>
              <TableHead>Manual plan toggle</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((workspace) => {
              const toggleTo = workspace.plan === "solo" ? "studio" : "solo";
              const toggleAction = setWorkspacePlanAction.bind(
                null,
                workspace.id,
                toggleTo,
              );
              const foundingAction = toggleFoundingAction.bind(
                null,
                workspace.id,
              );
              return (
                <TableRow key={workspace.id}>
                  <TableCell className="font-medium">{workspace.name}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        workspace.plan === "studio" ? "default" : "outline"
                      }
                    >
                      {workspace.plan}
                    </Badge>{" "}
                    {workspace.founding && (
                      <Badge variant="secondary">founding</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {workspace.createdAt.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      <form action={toggleAction}>
                        <SubmitButton
                          variant="outline"
                          size="sm"
                          pendingLabel="Switching…"
                        >
                          Switch to {toggleTo}
                        </SubmitButton>
                      </form>
                      <form action={foundingAction}>
                        <SubmitButton
                          variant="ghost"
                          size="sm"
                          pendingLabel="Saving…"
                        >
                          {workspace.founding
                            ? "Remove founding"
                            : "Mark founding"}
                        </SubmitButton>
                      </form>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </section>
    </main>
  );
}
