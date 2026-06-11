import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// Lazy init so importing this module never requires DATABASE_URL (e.g. during
// `next build`). prepare:false is required for Supabase's transaction-mode
// pooler; the client is shared across dev hot reloads.
const globalForDb = globalThis as unknown as {
  drizzleDb?: PostgresJsDatabase<typeof schema>;
};

export function getDb(): PostgresJsDatabase<typeof schema> {
  if (globalForDb.drizzleDb) return globalForDb.drizzleDb;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }
  const client = postgres(url, { prepare: false });
  globalForDb.drizzleDb = drizzle(client, { schema });
  return globalForDb.drizzleDb;
}
