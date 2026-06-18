import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// Enums

// "free" is the unpaid signup default (added in migration 0013). The column
// default stays "solo" for historical reasons, but the bootstrap always sets
// plan explicitly to "free" — Postgres forbids using a freshly-added enum value
// (SET DEFAULT/UPDATE) in the same transaction that adds it, and drizzle runs
// all pending migrations in one transaction, so the default/backfill live in a
// separate one-off step (scripts/backfill-free-plan.ts). See DECISIONS.md.
export const planEnum = pgEnum("plan", ["free", "solo", "studio"]);

export const clientStatusEnum = pgEnum("client_status", [
  "active",
  "paused",
  "archived",
]);

export const voiceSpecSourceEnum = pgEnum("voice_spec_source", [
  "ai",
  "human",
  "flywheel",
]);

export const postStatusEnum = pgEnum("post_status", [
  "idea",
  "draft",
  "in_review",
  "approved",
  "published",
]);

export const approvalLinkStatusEnum = pgEnum("approval_link_status", [
  "active",
  "revoked",
  "decided",
]);

export const approvalDecisionEnum = pgEnum("approval_decision", [
  "approved",
  "changes",
]);

export const chatSenderEnum = pgEnum("chat_sender", ["user", "admin", "system"]);

export const chatStatusEnum = pgEnum("chat_status", ["open", "closed"]);

// Tables (SPEC §7 — complete, created once)

// users.id mirrors the Supabase auth user id (set on first login, no default).
export const users = pgTable("users", {
  id: uuid("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const workspaces = pgTable("workspaces", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerUserId: uuid("owner_user_id")
    .notNull()
    .references(() => users.id),
  name: text("name").notNull(),
  plan: planEnum("plan").notNull().default("solo"),
  founding: boolean("founding").notNull().default(false),
  logoUrl: text("logo_url"),
  accentColor: text("accent_color"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const clients = pgTable("clients", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id),
  name: text("name").notNull(),
  roleHeadline: text("role_headline"),
  company: text("company"),
  linkedinUrl: text("linkedin_url"),
  email: text("email"),
  timezone: text("timezone"),
  cadencePerWeek: integer("cadence_per_week"),
  notes: text("notes"),
  // Tone quiz answers (SPEC §4.5); added in migration 0004.
  toneQuiz: jsonb("tone_quiz").$type<import("@/lib/tone-quiz").ToneQuiz>(),
  // Pending tune-up proposals awaiting accept/reject (SPEC §4.8); migration 0007.
  tuneUpProposals: jsonb("tune_up_proposals").$type<
    import("@/lib/ai/tune-up").TuneUpProposal[]
  >(),
  status: clientStatusEnum("status").notNull().default("active"),
  nudgesEnabled: boolean("nudges_enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const clientPosts = pgTable("client_posts", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id),
  text: text("text").notNull(),
  url: text("url"),
  perfNote: text("perf_note"),
  embedding: jsonb("embedding"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const voiceSpecs = pgTable("voice_specs", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id),
  version: integer("version").notNull(),
  spec: jsonb("spec").notNull().$type<import("@/lib/voice-spec").VoiceSpec>(),
  source: voiceSpecSourceEnum("source").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const posts = pgTable("posts", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id),
  status: postStatusEnum("status").notNull().default("idea"),
  brief: text("brief"),
  aiDraftText: text("ai_draft_text"),
  currentText: text("current_text"),
  sentText: text("sent_text"),
  // Voice-check notes for the chosen draft + unpicked variants (migration 0006).
  aiCritique: jsonb("ai_critique").$type<import("@/lib/ai/critique").Critique>(),
  aiVariants:
    jsonb("ai_variants").$type<import("@/lib/ai/generate").GeneratedVariant[]>(),
  scheduledFor: date("scheduled_for"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  charCount: integer("char_count"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const statusHistory = pgTable("status_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: uuid("post_id")
    .notNull()
    .references(() => posts.id),
  from: postStatusEnum("from"),
  to: postStatusEnum("to").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

export const approvalLinks = pgTable("approval_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: uuid("post_id")
    .notNull()
    .references(() => posts.id),
  token: text("token").notNull().unique(),
  status: approvalLinkStatusEnum("status").notNull().default("active"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  nudgesEnabled: boolean("nudges_enabled").notNull().default(true),
  // Snapshot of the post text reviewed via THIS link, so each approval round
  // keeps its own version for the client to compare against later.
  sentText: text("sent_text"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const approvals = pgTable("approvals", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: uuid("post_id")
    .notNull()
    .references(() => posts.id),
  approvalLinkId: uuid("approval_link_id")
    .notNull()
    .references(() => approvalLinks.id),
  decision: approvalDecisionEnum("decision").notNull(),
  decidedName: text("decided_name"),
  comment: text("comment"),
  decidedAt: timestamp("decided_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  userAgent: text("user_agent"),
});

export const postComments = pgTable("post_comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: uuid("post_id")
    .notNull()
    .references(() => posts.id),
  approvalId: uuid("approval_id").references(() => approvals.id),
  paragraphIndex: integer("paragraph_index"),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const nudges = pgTable("nudges", {
  id: uuid("id").primaryKey().defaultRandom(),
  approvalLinkId: uuid("approval_link_id")
    .notNull()
    .references(() => approvalLinks.id),
  n: integer("n").notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
});

export const editDiffs = pgTable("edit_diffs", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: uuid("post_id")
    .notNull()
    .references(() => posts.id),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id),
  rawDiff: text("raw_diff").notNull(),
  patternSummary: text("pattern_summary"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const metrics = pgTable("metrics", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: uuid("post_id")
    .notNull()
    .references(() => posts.id),
  impressions: integer("impressions"),
  reactions: integer("reactions"),
  comments: integer("comments"),
  reposts: integer("reposts"),
  dms: integer("dms"),
  leads: integer("leads"),
  meetings: integer("meetings"),
  enteredAt: timestamp("entered_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const reports = pgTable("reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id),
  month: date("month").notNull(),
  narrative: text("narrative"),
  shareToken: text("share_token").unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const events = pgTable("events", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").references(() => workspaces.id),
  name: text("name").notNull(),
  meta: jsonb("meta"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id),
  provider: text("provider").notNull(),
  externalId: text("external_id"),
  status: text("status"),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  // Added in migration 0009 for the admin revenue panel (D3).
  plan: text("plan"),
  customerId: text("customer_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const aiBlacklist = pgTable("ai_blacklist", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Unique so the seed migration (0005) can upsert idempotently.
  phrase: text("phrase").notNull().unique(),
  kind: text("kind"),
  active: boolean("active").notNull().default(true),
});

// Milestone D — new tables (not in SPEC §7; added via migrations).

// Raw billing webhook payloads (D2.3): idempotency by event id + audit trail.
// Server-only; never read by PostgREST.
export const paymentEvents = pgTable("payment_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Provider event id (Standard Webhooks webhook-id) — unique for idempotency.
  eventId: text("event_id").notNull().unique(),
  provider: text("provider").notNull().default("dodo"),
  type: text("type").notNull(),
  workspaceId: uuid("workspace_id").references(() => workspaces.id),
  payload: jsonb("payload").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Unclaimed subscriptions (D2): a purchase whose webhook carried no workspace
// id — e.g. a logged-out buyer from the landing page. Keyed by buyer email and
// reconciled into a real subscription on that email's next login. Holds buyer
// emails, so server-only access (no PostgREST): RLS on with no policy.
export const unclaimedSubscriptions = pgTable(
  "unclaimed_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Buyer email from the payment (lowercased) — the reconciliation key.
    email: text("email").notNull(),
    provider: text("provider").notNull().default("dodo"),
    // Provider subscription id — unique so re-deliveries upsert idempotently.
    externalId: text("external_id").unique(),
    plan: text("plan"),
    founding: boolean("founding").notNull().default(false),
    status: text("status"),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    customerId: text("customer_id"),
    payload: jsonb("payload"),
    // Set once a logging-in user with this email claims it.
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    claimedWorkspaceId: uuid("claimed_workspace_id").references(
      () => workspaces.id,
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("unclaimed_subscriptions_email_idx").on(table.email)],
);

// In-app notifications (D4.2): workspace-scoped bell feed. Server-only access
// (no PostgREST), so RLS is enabled with no policy (deny by default).
export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id),
  type: text("type").notNull(),
  title: text("title").notNull(),
  body: text("body"),
  href: text("href"),
  meta: jsonb("meta"),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Live support chat (Task 3). Server-only access (no PostgREST), so RLS is
// enabled with no policy. workspaceId is null for logged-out landing/approval
// visitors (identified by the unguessable conversation id + captured email).
export const chatConversations = pgTable("chat_conversations", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").references(() => workspaces.id),
  visitorEmail: text("visitor_email"),
  status: chatStatusEnum("status").notNull().default("open"),
  // Throttles the admin new-message alert to once per 5 min per conversation.
  adminNotifiedAt: timestamp("admin_notified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  lastMessageAt: timestamp("last_message_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const chatMessages = pgTable("chat_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  conversationId: uuid("conversation_id")
    .notNull()
    .references(() => chatConversations.id),
  sender: chatSenderEnum("sender").notNull(),
  body: text("body").notNull(),
  readByAdmin: boolean("read_by_admin").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Voice-demo leads from the landing page (D1.5). Feeds the founder's manual
// demo motion; no workspace relation since these are pre-signup prospects.
export const leads = pgTable("leads", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  linkedinUrl: text("linkedin_url"),
  source: text("source").notNull().default("landing"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
