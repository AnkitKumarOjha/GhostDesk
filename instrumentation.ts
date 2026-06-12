// Centralized server error capture (D5.6). Next calls onRequestError for
// uncaught errors in server components, route handlers, and server actions.
// This logs structured context now; to ship errors to Sentry's free tier,
// install @sentry/nextjs and forward `err` here (SENTRY_DSN in env).
export async function onRequestError(
  err: unknown,
  request: {
    path: string;
    method: string;
  },
): Promise<void> {
  const message = err instanceof Error ? err.message : String(err);
  console.error(
    `[onRequestError] ${request.method} ${request.path} — ${message}`,
    err instanceof Error ? err.stack : "",
  );
}

export async function register(): Promise<void> {
  // Reserved for Sentry/OTEL init when a DSN is configured.
}
