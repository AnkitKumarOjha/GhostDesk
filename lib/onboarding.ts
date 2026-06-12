// Onboarding checklist (SPEC §4.15): the 10-minute aha, derived entirely from
// real data so it persists until completed with no extra state. Activation =
// first approval link sent to an email that isn't the user's own.

export const VOICE_POSTS_TARGET = 10;

export interface OnboardingState {
  clientCount: number;
  maxVoicePostsPerClient: number;
  hasToneQuiz: boolean;
  hasVoiceSpec: boolean;
  hasAiDraft: boolean;
  approvalLinkSent: boolean;
  approvalDecided: boolean;
}

export interface OnboardingStep {
  key: string;
  label: string;
  hint: string;
  href: string;
  done: boolean;
}

export function buildChecklist(state: OnboardingState): OnboardingStep[] {
  return [
    {
      key: "create_client",
      label: "Add your first client",
      hint: "Just a name to start — 30 seconds.",
      href: "/app/clients/new",
      done: state.clientCount > 0,
    },
    {
      key: "paste_posts",
      label: `Paste ${VOICE_POSTS_TARGET} of their real posts`,
      hint: "The voice profile is only as good as the examples you give it.",
      href: "/app/clients",
      done: state.maxVoicePostsPerClient >= VOICE_POSTS_TARGET,
    },
    {
      key: "tone_quiz",
      label: "Answer the 5-question tone quiz",
      hint: "On the client form — captures what they'd never say.",
      href: "/app/clients",
      done: state.hasToneQuiz,
    },
    {
      key: "voice_spec",
      label: "Build the voice profile",
      hint: "One click in Voice training — then tweak anything it gets wrong.",
      href: "/app/clients",
      done: state.hasVoiceSpec,
    },
    {
      key: "generate_draft",
      label: "Generate a draft in their voice",
      hint: "Add a post idea, then “Generate in voice” — try 3 variants.",
      href: "/app/clients",
      done: state.hasAiDraft,
    },
    {
      key: "self_approve",
      label: "Send the approval link to your own phone and tap Approve",
      hint: "Send it to your own email first — feel exactly what your clients feel.",
      href: "/app/clients",
      done: state.approvalLinkSent && state.approvalDecided,
    },
  ];
}

export function isOnboardingComplete(state: OnboardingState): boolean {
  return buildChecklist(state).every((step) => step.done);
}

/**
 * Activation (SPEC §4.15/§4.16): an approval_link_sent event whose
 * client_email is a real address different from the user's own.
 */
export function isActivated(
  events: { name: string; meta: unknown }[],
  ownerEmail: string,
): boolean {
  const owner = ownerEmail.trim().toLowerCase();
  return events.some((event) => {
    if (event.name !== "approval_link_sent") return false;
    const meta = event.meta as { client_email?: unknown } | null;
    const email =
      typeof meta?.client_email === "string" ? meta.client_email : null;
    return Boolean(email && email.trim().toLowerCase() !== owner);
  });
}
