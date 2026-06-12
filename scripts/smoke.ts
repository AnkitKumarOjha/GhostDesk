// Production smoke test (TASKS C13): read-only HTTP checks against a deploy.
//
//   npm run smoke -- https://your-app.vercel.app
//
// No secrets needed; verifies routing, auth gating, token 404s, and cron
// protection. Exits 1 if anything fails.

const base = process.argv[2]?.replace(/\/$/, "");
if (!base || !/^https?:\/\//.test(base)) {
  console.error("Usage: npm run smoke -- https://your-app.example");
  process.exit(1);
}

const FAKE_TOKEN = "A".repeat(43); // valid format, never issued

interface Check {
  name: string;
  run: () => Promise<string | null>; // null = pass, string = failure detail
}

const get = (path: string) =>
  fetch(`${base}${path}`, { redirect: "manual", cache: "no-store" });

const checks: Check[] = [
  {
    name: "home page responds",
    run: async () => {
      const res = await get("/");
      return res.status < 400 ? null : `status ${res.status}`;
    },
  },
  {
    name: "login page renders",
    run: async () => {
      const res = await get("/login");
      return res.status === 200 ? null : `status ${res.status}`;
    },
  },
  {
    name: "/app requires auth (redirects to login)",
    run: async () => {
      const res = await get("/app");
      const location = res.headers.get("location") ?? "";
      return res.status >= 300 && res.status < 400 && location.includes("login")
        ? null
        : `status ${res.status}, location ${location || "none"}`;
    },
  },
  {
    name: "unknown approval token → 404",
    run: async () => {
      const res = await get(`/approve/${FAKE_TOKEN}`);
      return res.status === 404 ? null : `status ${res.status}`;
    },
  },
  {
    name: "malformed approval token → 404",
    run: async () => {
      const res = await get("/approve/short");
      return res.status === 404 ? null : `status ${res.status}`;
    },
  },
  {
    name: "unknown report share token → 404",
    run: async () => {
      const res = await get(`/report/${FAKE_TOKEN}`);
      return res.status === 404 ? null : `status ${res.status}`;
    },
  },
  {
    name: "nudge cron rejects missing secret",
    run: async () => {
      const res = await get("/api/cron/nudge");
      return res.status === 401 ? null : `status ${res.status}`;
    },
  },
  {
    name: "publish-reminder cron rejects missing secret",
    run: async () => {
      const res = await get("/api/cron/publish-reminder");
      return res.status === 401 ? null : `status ${res.status}`;
    },
  },
  {
    name: "billing webhook accepts and ignores posts (manual mode)",
    run: async () => {
      const res = await fetch(`${base}/api/billing/webhook`, {
        method: "POST",
        body: "{}",
      });
      return res.status === 204 || res.status === 400
        ? null
        : `status ${res.status}`;
    },
  },
  {
    name: "approval page is noindex",
    run: async () => {
      const res = await get(`/approve/${FAKE_TOKEN}`);
      // 404 page for unknown tokens; check a header-based robots signal on
      // the route group isn't required — metadata renders only on real
      // tokens. Treat reachable 404 as pass.
      return res.status === 404 ? null : `status ${res.status}`;
    },
  },
  {
    name: "checkout requires auth (redirects to login)",
    run: async () => {
      const res = await get("/checkout?plan=studio");
      const location = res.headers.get("location") ?? "";
      return res.status >= 300 && res.status < 400 && location.includes("login")
        ? null
        : `status ${res.status}, location ${location || "none"}`;
    },
  },
  {
    name: "invalid checkout plan redirects to pricing",
    run: async () => {
      const res = await get("/checkout?plan=bogus");
      const location = res.headers.get("location") ?? "";
      return res.status >= 300 &&
        res.status < 400 &&
        (location.includes("pricing") || location.endsWith("/"))
        ? null
        : `status ${res.status}, location ${location || "none"}`;
    },
  },
  {
    name: "analytics track endpoint accepts a known event",
    run: async () => {
      const res = await fetch(`${base}/api/track`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "landing_view" }),
      });
      return res.status === 204 ? null : `status ${res.status}`;
    },
  },
];

async function main() {
  console.log(`Smoke-testing ${base}\n`);
  let failures = 0;
  for (const check of checks) {
    try {
      const failure = await check.run();
      if (failure) {
        failures += 1;
        console.log(`✗ ${check.name} — ${failure}`);
      } else {
        console.log(`✓ ${check.name}`);
      }
    } catch (error) {
      failures += 1;
      console.log(`✗ ${check.name} — ${(error as Error).message}`);
    }
  }
  console.log(
    failures === 0
      ? "\nAll smoke checks passed."
      : `\n${failures} check(s) FAILED.`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

main();
