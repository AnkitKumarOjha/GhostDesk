import Link from "next/link";
import { and, asc, eq, ne } from "drizzle-orm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getDb } from "@/db";
import { clients } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
import { canCreateClient } from "@/lib/plan";

const statusVariant: Record<string, "default" | "secondary" | "outline"> = {
  active: "default",
  paused: "secondary",
  archived: "outline",
};

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const rows = await db.query.clients.findMany({
    where: eq(clients.workspaceId, workspace.id),
    orderBy: [asc(clients.createdAt)],
  });

  const activeCount = await db.$count(
    clients,
    and(eq(clients.workspaceId, workspace.id), ne(clients.status, "archived")),
  );
  const gate = canCreateClient({
    plan: workspace.plan,
    founding: workspace.founding,
    currentClientCount: activeCount,
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Clients</h1>
        {gate.allowed ? (
          <Button asChild>
            <Link href="/app/clients/new">New client</Link>
          </Button>
        ) : (
          <Button disabled title={gate.reason}>
            New client
          </Button>
        )}
      </div>

      {error === "plan-limit" && (
        <p className="text-sm text-destructive" role="alert">
          {gate.reason ??
            "You've reached your plan's client limit. Upgrade to Studio for unlimited clients."}
        </p>
      )}
      {error === "not-found" && (
        <p className="text-sm text-destructive" role="alert">
          That client doesn&apos;t exist.
        </p>
      )}
      {!gate.allowed && error !== "plan-limit" && (
        <p className="text-sm text-muted-foreground">{gate.reason}</p>
      )}

      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">No clients yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Add your first client to start drafting posts in their voice.
          </p>
          <Button asChild className="mt-4">
            <Link href="/app/clients/new">Add a client</Link>
          </Button>
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Cadence</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((client) => (
              <TableRow key={client.id}>
                <TableCell>
                  <Link
                    href={`/app/clients/${client.id}`}
                    className="font-medium hover:underline"
                  >
                    {client.name}
                  </Link>
                </TableCell>
                <TableCell>{client.company ?? "—"}</TableCell>
                <TableCell>
                  {client.cadencePerWeek != null
                    ? `${client.cadencePerWeek}/week`
                    : "—"}
                </TableCell>
                <TableCell>
                  <Badge variant={statusVariant[client.status] ?? "outline"}>
                    {client.status}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
