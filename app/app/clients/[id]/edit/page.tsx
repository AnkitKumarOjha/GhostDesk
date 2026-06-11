import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ClientForm } from "@/components/clients/client-form";
import { getDb } from "@/db";
import { clients } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
import { updateClientAction } from "../../actions";

export default async function EditClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const client = await db.query.clients.findFirst({
    where: and(eq(clients.id, id), eq(clients.workspaceId, workspace.id)),
  });
  if (!client) notFound();

  const updateWithId = updateClientAction.bind(null, client.id);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Edit {client.name}</h1>
      {error === "invalid" && (
        <p className="text-sm text-destructive" role="alert">
          Please check the form — some fields were invalid.
        </p>
      )}
      <ClientForm
        action={updateWithId}
        client={client}
        submitLabel="Save changes"
      />
    </div>
  );
}
