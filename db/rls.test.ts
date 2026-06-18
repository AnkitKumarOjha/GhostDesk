import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import * as schema from "./schema";

// RLS can't run against a live Supabase instance in unit tests, so this
// guards the contract instead: every table must have RLS enabled in a
// checked-in migration. Workspace-scoped tables (SPEC §7) additionally carry
// a policy in 0001_rls.sql; server-only tables (Milestone D — written only by
// the table-owner server connection, never PostgREST) enable RLS with NO
// policy, which denies anon/authenticated by default.

const migrationsDir = join(__dirname, "migrations");
const allMigrations = readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .map((f) => readFileSync(join(migrationsDir, f), "utf8"))
  .join("\n")
  .toLowerCase();

const rlsSql = readFileSync(
  join(migrationsDir, "0001_rls.sql"),
  "utf8",
).toLowerCase();

// Tables accessed server-side only (no PostgREST policy needed).
const SERVER_ONLY_TABLES = new Set([
  "leads",
  "payment_events",
  "unclaimed_subscriptions",
  "notifications",
  "chat_conversations",
  "chat_messages",
]);

const tableNames = Object.values(schema)
  .filter((value) => is(value, PgTable))
  .map((table) => getTableName(table as PgTable));

const workspaceTables = tableNames.filter(
  (name) => !SERVER_ONLY_TABLES.has(name),
);

describe("RLS migration coverage", () => {
  it("schema exports the 17 SPEC §7 tables plus the Milestone D tables", () => {
    expect(workspaceTables).toHaveLength(17);
    expect(tableNames).toHaveLength(17 + SERVER_ONLY_TABLES.size);
  });

  it.each(tableNames)("enables RLS on %s (in some migration)", (name) => {
    expect(allMigrations).toContain(
      `alter table "${name}" enable row level security`,
    );
  });

  it.each(workspaceTables)("defines at least one policy on %s", (name) => {
    expect(rlsSql).toMatch(new RegExp(`create policy "[a-z_]+" on "${name}"`));
  });

  it.each([...SERVER_ONLY_TABLES])(
    "defines NO policy on server-only table %s (deny by default)",
    (name) => {
      expect(allMigrations).not.toMatch(
        new RegExp(`create policy "[a-z_]+" on "${name}"`),
      );
    },
  );
});

describe("clients table policy (detailed)", () => {
  const policyMatch = rlsSql.match(
    /create policy "clients_workspace_all" on "clients"([\s\S]*?);/,
  );
  const policy = policyMatch?.[1] ?? "";

  it("exists", () => {
    expect(policy).not.toBe("");
  });

  it("applies only to the authenticated role", () => {
    expect(policy).toContain("to authenticated");
    expect(policy).not.toContain("to anon");
  });

  it("scopes reads through workspace ownership", () => {
    expect(policy).toMatch(
      /using \(workspace_id in \(select public\.user_workspace_ids\(\)\)\)/,
    );
  });

  it("scopes writes through workspace ownership", () => {
    expect(policy).toMatch(
      /with check \(workspace_id in \(select public\.user_workspace_ids\(\)\)\)/,
    );
  });
});

describe("public token surface", () => {
  it("grants anon no policies anywhere", () => {
    expect(rlsSql).not.toContain("to anon");
    expect(rlsSql).not.toContain("to public");
  });
});
