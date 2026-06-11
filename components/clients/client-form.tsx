import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { clients } from "@/db/schema";

type Client = typeof clients.$inferSelect;

const timezones = Intl.supportedValuesOf("timeZone");

export function ClientForm({
  action,
  client,
  submitLabel,
}: {
  action: (formData: FormData) => Promise<void>;
  client?: Client;
  submitLabel: string;
}) {
  return (
    <form action={action} className="flex max-w-xl flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">Name *</Label>
        <Input
          id="name"
          name="name"
          required
          maxLength={200}
          defaultValue={client?.name ?? ""}
          placeholder="Jane Founder"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="roleHeadline">Headline / role</Label>
        <Input
          id="roleHeadline"
          name="roleHeadline"
          defaultValue={client?.roleHeadline ?? ""}
          placeholder="CEO at Acme — building the future of X"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="company">Company</Label>
          <Input
            id="company"
            name="company"
            defaultValue={client?.company ?? ""}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Contact email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            defaultValue={client?.email ?? ""}
            placeholder="Used for approval links"
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="linkedinUrl">LinkedIn URL (reference only)</Label>
        <Input
          id="linkedinUrl"
          name="linkedinUrl"
          type="url"
          defaultValue={client?.linkedinUrl ?? ""}
          placeholder="https://www.linkedin.com/in/..."
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="timezone">Timezone</Label>
          <select
            id="timezone"
            name="timezone"
            defaultValue={client?.timezone ?? ""}
            className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs"
          >
            <option value="">—</option>
            {timezones.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="cadencePerWeek">Posts / week target</Label>
          <Input
            id="cadencePerWeek"
            name="cadencePerWeek"
            type="number"
            min={0}
            max={21}
            defaultValue={client?.cadencePerWeek ?? ""}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="status">Status</Label>
          <select
            id="status"
            name="status"
            defaultValue={client?.status ?? "active"}
            className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs"
          >
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="notes">Notes</Label>
        <Textarea
          id="notes"
          name="notes"
          rows={4}
          defaultValue={client?.notes ?? ""}
          placeholder="Anything that helps you write for them"
        />
      </div>
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          id="nudgesEnabled"
          name="nudgesEnabled"
          defaultChecked={client?.nudgesEnabled ?? true}
          className="size-4"
        />
        <Label htmlFor="nudgesEnabled" className="font-normal">
          Send automatic approval reminders (24h and 48h)
        </Label>
      </div>
      <div>
        <SubmitButton pendingLabel="Saving…">{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
