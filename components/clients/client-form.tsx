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

      <fieldset className="flex flex-col gap-4 rounded-lg border p-4">
        <legend className="px-1 text-sm font-semibold">
          Tone quiz — powers the voice spec (optional, 2 minutes)
        </legend>
        <div className="flex flex-col gap-2">
          <Label htmlFor="quizOpinions">
            1. Three opinions this client actually holds
          </Label>
          <Textarea
            id="quizOpinions"
            name="quizOpinions"
            rows={3}
            maxLength={2000}
            defaultValue={client?.toneQuiz?.opinions ?? ""}
            placeholder={"Cold outreach is dead.\nMost SaaS pricing is too cheap.\n…"}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="quizNeverUse">
            2. Words or phrases they would NEVER use
          </Label>
          <Textarea
            id="quizNeverUse"
            name="quizNeverUse"
            rows={2}
            maxLength={2000}
            defaultValue={client?.toneQuiz?.neverUse ?? ""}
            placeholder="synergy, rockstar, crushing it"
          />
          <p className="text-xs text-muted-foreground">
            Separate with commas or new lines — this becomes their banned list.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="quizSentenceStyle">3. Sentence style</Label>
            <select
              id="quizSentenceStyle"
              name="quizSentenceStyle"
              defaultValue={client?.toneQuiz?.sentenceStyle ?? ""}
              className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs"
            >
              <option value="">—</option>
              <option value="punchy">Punchy and short</option>
              <option value="flowing">Flowing and long</option>
              <option value="mixed">Mixed</option>
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="quizEmojiPolicy">4. Emoji policy</Label>
            <select
              id="quizEmojiPolicy"
              name="quizEmojiPolicy"
              defaultValue={client?.toneQuiz?.emojiPolicy ?? ""}
              className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs"
            >
              <option value="">—</option>
              <option value="never">Never</option>
              <option value="rarely">Rarely</option>
              <option value="often">Often</option>
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="quizEmojiWhich">Which emojis?</Label>
            <Input
              id="quizEmojiWhich"
              name="quizEmojiWhich"
              maxLength={500}
              defaultValue={client?.toneQuiz?.emojiWhich ?? ""}
              placeholder="e.g. 👇 🙏"
            />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="quizPostEndings">
            5. How do their posts usually end?
          </Label>
          <select
            id="quizPostEndings"
            name="quizPostEndings"
            defaultValue={client?.toneQuiz?.postEndings ?? ""}
            className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs"
          >
            <option value="">—</option>
            <option value="question">A question to the reader</option>
            <option value="cta">A call to action</option>
            <option value="statement">A flat statement</option>
            <option value="story_close">A story close</option>
          </select>
        </div>
      </fieldset>
      <div>
        <SubmitButton pendingLabel="Saving…">{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
