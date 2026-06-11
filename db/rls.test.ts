import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import * as schema from "./schema";

// RLS can't run against a live Supabase instance in unit tests, so this
// guards the contract instead: every table in db/schema.ts must have RLS
// enabled and at least one policy in the checked-in migration. Adding a
// table without RLS fails this test.

const rlsSql = readFileSync(
  join(__dirname, "migrations", "0001_rls.sql"),
  "utf8",
).toLowerCase();

const tableNames = Object.values(schema)
  .filter((value) => is(value, PgTable))
  .map((table) => getTableName(table as PgTable));

describe("RLS migration coverage", () => {
  it("schema exports the 17 tables from SPEC §7", () => {
    expect(tableNames).toHaveLength(17);
  });

  it.each(tableNames)("enables RLS on %s", (name) => {
    expect(rlsSql).toContain(`alter table "${name}" enable row level security`);
  });

  it.each(tableNames)("defines at least one policy on %s", (name) => {
    expect(rlsSql).toMatch(
      new RegExp(`create policy "[a-z_]+" on "${name}"`),
    );
  });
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
