import { ClientForm } from "@/components/clients/client-form";
import { createClientAction } from "../actions";

export default async function NewClientPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">New client</h1>
      {error === "invalid" && (
        <p className="text-sm text-destructive" role="alert">
          Please check the form — some fields were invalid.
        </p>
      )}
      <ClientForm action={createClientAction} submitLabel="Create client" />
    </div>
  );
}
