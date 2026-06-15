import { describe, expect, it } from "vitest";
import { AUTO_REPLY_DELAY_MS, shouldAutoReply } from "./chat";

type M = { sender: "user" | "admin" | "system"; createdAt: Date };
const now = new Date("2026-06-15T12:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);

const msg = (sender: M["sender"], ms: number): M => ({
  sender,
  createdAt: ago(ms),
});

describe("shouldAutoReply", () => {
  it("fires when the last user message is unanswered and old enough", () => {
    const messages: M[] = [
      msg("system", 60_000), // welcome
      msg("user", AUTO_REPLY_DELAY_MS + 1_000),
    ];
    expect(shouldAutoReply(messages, now)).toBe(true);
  });

  it("does not fire before the delay elapses", () => {
    const messages: M[] = [
      msg("system", 60_000),
      msg("user", AUTO_REPLY_DELAY_MS - 5_000),
    ];
    expect(shouldAutoReply(messages, now)).toBe(false);
  });

  it("does not fire when there are no user messages (welcome only)", () => {
    expect(shouldAutoReply([msg("system", 60_000)], now)).toBe(false);
  });

  it("does not fire again once an auto-reply already followed (one per message)", () => {
    const messages: M[] = [
      msg("user", AUTO_REPLY_DELAY_MS + 30_000),
      msg("system", AUTO_REPLY_DELAY_MS), // auto-reply already posted
    ];
    expect(shouldAutoReply(messages, now)).toBe(false);
  });

  it("does not fire when an admin already replied", () => {
    const messages: M[] = [
      msg("user", AUTO_REPLY_DELAY_MS + 30_000),
      msg("admin", 1_000),
    ];
    expect(shouldAutoReply(messages, now)).toBe(false);
  });

  it("fires again for a NEW unanswered user message after a prior auto-reply", () => {
    const messages: M[] = [
      msg("user", 120_000),
      msg("system", 100_000), // prior auto-reply
      msg("user", AUTO_REPLY_DELAY_MS + 1_000), // new question, unanswered
    ];
    expect(shouldAutoReply(messages, now)).toBe(true);
  });
});
