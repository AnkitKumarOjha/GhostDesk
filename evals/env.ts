// Minimal .env loader for the standalone eval runner (the Next app loads env
// itself; evals run under plain vitest). No deps, no overrides of real env.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function loadEnv(root = process.cwd()): void {
  for (const file of [".env.local", ".env"]) {
    const path = join(root, file);
    if (!existsSync(path)) continue;
    for (const line of readFileSync(path, "utf8").split("\n")) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!match) continue;
      const [, key, rawValue] = match;
      if (process.env[key] !== undefined) continue;
      process.env[key] = rawValue.replace(/^["']|["']$/g, "");
    }
  }
}
