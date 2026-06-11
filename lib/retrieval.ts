// Exemplar retrieval (SPEC §6.3): embed the brief, cosine-rank the client's
// past posts in app code (jsonb float arrays, N ≤ 50), take the top 3. With
// fewer than 5 past posts, use them all and flag low-data mode.
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { clientPosts } from "@/db/schema";
import { aiEmbed, type AiDeps } from "@/lib/ai";

export const EXEMPLAR_COUNT = 3;
export const LOW_DATA_THRESHOLD = 5;

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface Embeddable {
  text: string;
  embedding: number[] | null;
}

/**
 * Top-k items by cosine similarity to the query. Items without an embedding
 * rank last (similarity -1) so they only appear when there's nothing better.
 */
export function rankBySimilarity<T extends Embeddable>(
  query: number[],
  items: T[],
  k: number = EXEMPLAR_COUNT,
): T[] {
  return items
    .map((item) => ({
      item,
      score: item.embedding ? cosineSimilarity(query, item.embedding) : -1,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((entry) => entry.item);
}

export interface ExemplarResult {
  exemplars: string[];
  lowData: boolean;
}

/** Loads a client's past posts and returns the exemplars for the DRAFT pass. */
export async function retrieveExemplars(
  clientId: string,
  brief: string,
  opts: { workspaceId?: string | null } = {},
  deps?: AiDeps,
): Promise<ExemplarResult> {
  const rows = await getDb().query.clientPosts.findMany({
    where: eq(clientPosts.clientId, clientId),
    columns: { text: true, embedding: true },
  });

  const items: Embeddable[] = rows.map((row) => ({
    text: row.text,
    embedding: Array.isArray(row.embedding)
      ? (row.embedding as number[])
      : null,
  }));

  if (items.length < LOW_DATA_THRESHOLD) {
    return { exemplars: items.map((item) => item.text), lowData: true };
  }

  let queryEmbedding: number[] | null = null;
  try {
    queryEmbedding = await aiEmbed(brief, { workspaceId: opts.workspaceId }, deps);
  } catch (error) {
    console.error("brief embedding failed; using most recent posts:", error);
  }

  // Embedding unavailable (no key / quota): most recent posts still beat none.
  if (!queryEmbedding) {
    return {
      exemplars: items.slice(-EXEMPLAR_COUNT).map((item) => item.text),
      lowData: false,
    };
  }

  return {
    exemplars: rankBySimilarity(queryEmbedding, items).map((item) => item.text),
    lowData: false,
  };
}
