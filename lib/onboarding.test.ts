import { describe, expect, it } from "vitest";
import {
  buildChecklist,
  isActivated,
  isOnboardingComplete,
  VOICE_POSTS_TARGET,
  type OnboardingState,
} from "./onboarding";

const fresh: OnboardingState = {
  clientCount: 0,
  maxVoicePostsPerClient: 0,
  hasToneQuiz: false,
  hasVoiceSpec: false,
  hasAiDraft: false,
  approvalLinkSent: false,
  approvalDecided: false,
};

const finished: OnboardingState = {
  clientCount: 2,
  maxVoicePostsPerClient: VOICE_POSTS_TARGET,
  hasToneQuiz: true,
  hasVoiceSpec: true,
  hasAiDraft: true,
  approvalLinkSent: true,
  approvalDecided: true,
};

describe("buildChecklist", () => {
  it("starts with every step pending and includes the self-approve step", () => {
    const steps = buildChecklist(fresh);
    expect(steps).toHaveLength(6);
    expect(steps.every((step) => !step.done)).toBe(true);
    expect(steps.map((step) => step.key)).toContain("self_approve");
    expect(
      steps.find((step) => step.key === "self_approve")?.label,
    ).toMatch(/your own phone/);
  });

  it("requires 10 posts on a single client, not spread across clients", () => {
    const steps = buildChecklist({
      ...fresh,
      clientCount: 3,
      maxVoicePostsPerClient: VOICE_POSTS_TARGET - 1,
    });
    expect(steps.find((step) => step.key === "paste_posts")?.done).toBe(false);
  });

  it("self-approve needs both a sent link and a decision", () => {
    expect(
      buildChecklist({ ...finished, approvalDecided: false }).find(
        (step) => step.key === "self_approve",
      )?.done,
    ).toBe(false);
    expect(
      buildChecklist(finished).find((step) => step.key === "self_approve")
        ?.done,
    ).toBe(true);
  });
});

describe("isOnboardingComplete", () => {
  it("is false until every step is done, then true", () => {
    expect(isOnboardingComplete(fresh)).toBe(false);
    expect(isOnboardingComplete({ ...finished, hasVoiceSpec: false })).toBe(
      false,
    );
    expect(isOnboardingComplete(finished)).toBe(true);
  });
});

describe("isActivated", () => {
  const owner = "Me@Example.com";

  it("fires only for approval links sent to someone else's email", () => {
    expect(
      isActivated(
        [{ name: "approval_link_sent", meta: { client_email: "client@x.com" } }],
        owner,
      ),
    ).toBe(true);
  });

  it("ignores links sent to the user's own email (case-insensitive)", () => {
    expect(
      isActivated(
        [
          {
            name: "approval_link_sent",
            meta: { client_email: "me@example.com" },
          },
        ],
        owner,
      ),
    ).toBe(false);
  });

  it("ignores other events, missing emails, and empty lists", () => {
    expect(
      isActivated([{ name: "signup", meta: { client_email: "c@x.com" } }], owner),
    ).toBe(false);
    expect(
      isActivated([{ name: "approval_link_sent", meta: {} }], owner),
    ).toBe(false);
    expect(isActivated([], owner)).toBe(false);
  });
});
