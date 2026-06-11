import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

// `npm run eval` — calls the real AI provider (SPEC §6.4). Kept out of the
// main `npm test` run, which only picks up *.test.ts files.
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "node",
    include: ["evals/**/*.eval.ts"],
    testTimeout: 240_000,
    hookTimeout: 240_000,
    // The pipeline evals share provider rate limits; run them one at a time.
    fileParallelism: false,
  },
});
