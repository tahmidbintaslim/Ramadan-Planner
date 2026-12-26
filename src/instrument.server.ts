// Server errors to Sentry, started from src/server/nitro-plugin.ts. Errors only, no automatic instrumentation: the
// sentryTanstackStart Vite plugin made pg ignore DATABASE_URL, so every database call failed in production from
// 18 to 21 December 2026. Do not add it, or Sentry's default integrations, back.
import { captureConsoleIntegration, flush, init, type ErrorEvent } from "@sentry/tanstackstart-react";

/** Prisma prints the query, with what the person wrote in it, above its last line: only that line leaves. */
const lastLine = (text: string) =>
  text
    .trim()
    .split("\n")
    .at(-1)!
    .trim()
    .replace(/[^\s<>"',]+@[^\s<>"',]+\.[a-z]+/gi, "[email]")
    .replace(/\b(?:user_\w+|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\b/gi, "[id]");

/** Vercel may freeze the function once it has answered: this keeps it awake until the event is sent. */
function keepAwake() {
  type VercelContext = { get?: () => { waitUntil?: (p: Promise<unknown>) => void } | undefined };
  const context = (globalThis as Record<symbol, VercelContext | undefined>)[Symbol.for("@vercel/request-context")];
  context?.get?.()?.waitUntil?.(flush(2000));
}

/** Planner data (journal, duas, prayers) is personal: an event keeps the error's last line, its stack and the release. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  return {
    ...event,
    ...(event.message ? { message: lastLine(event.message) } : {}),
    exception: event.exception && {
      values: event.exception.values?.map((x) => ({ ...x, ...(x.value ? { value: lastLine(x.value) } : {}) })),
    },
    logentry: undefined,
    extra: undefined,
    request: undefined,
    user: undefined,
    breadcrumbs: undefined,
  };
}

export function startServerMonitoring(): void {
  const dsn = process.env.SENTRY_DSN || process.env.VITE_SENTRY_DSN;
  if (!dsn || process.env.VERCEL_ENV !== "production") return;
  init({
    dsn,
    environment: "production",
    defaultIntegrations: false,
    // Handlers catch their errors and log them with console.error: each becomes an event.
    integrations: [captureConsoleIntegration({ levels: ["error"] })],
    beforeSend: (event) => {
      keepAwake();
      return scrubEvent(event);
    },
  });
}
