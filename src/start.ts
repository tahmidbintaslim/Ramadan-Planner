import { createCsrfMiddleware, createStart } from "@tanstack/react-start";
import { sentryGlobalFunctionMiddleware, sentryGlobalRequestMiddleware } from "@sentry/tanstackstart-react";
import { cspMiddleware } from "@/server/csp-middleware";
import { errorMaskMiddleware } from "@/server/error-mask-middleware";
import { clerkMiddleware } from "@clerk/tanstack-react-start/server";

/** Methods that must never change state, so they are not origin-checked on server routes. */
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * State-changing server routes that are called cross-site WITHOUT cookies and authenticate the request
 * themselves, so an origin check would only break them. Exact paths; anything else is checked.
 */
export const CSRF_EXEMPT_PATHS: ReadonlySet<string> = new Set([
  // Cron/scheduler entry point: shared-secret auth (Bearer CRON_SECRET / x-cron-secret), no session.
  "/api/push/dispatch",
  // Stripe donation webhook (src/server/api/stripe-webhook.ts): Stripe POSTs it cross-site with no cookies;
  // the `stripe-signature` HMAC over the raw body (STRIPE_WEBHOOK_SECRET) authenticates it, no session.
  // POST /api/donations/checkout and /api/donations/portal are NOT exempt: they are same-origin calls from
  // /support and stay origin-checked.
  "/api/stripe/webhook",
  // Reminder email unsubscribe (src/server/api/reminder-unsubscribe.ts): mail clients POST the RFC 8058
  // one-click cross-site with no cookies; the HMAC in the query string authenticates it, no session.
  "/api/reminders/unsubscribe",
  // Public MCP server (src/server/mcp.ts): AI clients POST it cross-site. Read-only public data; it never reads
  // the session, so there is nothing for a forged request to change or steal.
  "/mcp",
]);

/**
 * Which requests the CSRF middleware checks:
 *  - every server-function call (any method), as Start's own default does;
 *  - every other request whose method is not GET/HEAD/OPTIONS (the mutating /api/* routes such as
 *    POST /api/push/subscribe and POST/PATCH/DELETE /api/announcements), except CSRF_EXEMPT_PATHS.
 * The second rule is deliberately not limited to the "/api/" prefix: the router matches paths
 * case-insensitively, so a prefix test could be bypassed with "/API/...". An exemption is an exact,
 * case-sensitive match (one trailing slash ignored), so any spelling variant is checked (fail closed).
 */
export function needsCsrfCheck(ctx: { request: Request; handlerType: string }): boolean {
  if (ctx.handlerType === "serverFn") return true;
  if (SAFE_METHODS.has(ctx.request.method.toUpperCase())) return false;
  const path = new URL(ctx.request.url).pathname;
  const normalized = path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
  return !CSRF_EXEMPT_PATHS.has(normalized);
}

// Because this file exists, Start no longer adds its default CSRF check, so it is registered here.
// It MUST keep the exemptions above: unfiltered, it returns 403 to webhooks and cron callers.
// It runs first, so a cross-site request is rejected before Clerk looks at the session.
const csrfMiddleware = createCsrfMiddleware({ filter: needsCsrfCheck });

export const startInstance = createStart(() => ({
  requestMiddleware: [
    csrfMiddleware,
    cspMiddleware,
    // Reports request errors to Sentry (a no-op unless SENTRY_DSN is set, see src/instrument.server.ts).
    // After the CSRF check, which must stay first; its 403s are not errors.
    sentryGlobalRequestMiddleware,
    // Falls back to the Next.js-era env name so deployments that have not renamed it keep working.
    clerkMiddleware({
      publishableKey:
        process.env.CLERK_PUBLISHABLE_KEY ||
        process.env.VITE_CLERK_PUBLISHABLE_KEY ||
        process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    }),
  ],
  // Runs around every server function (outermost): masks unexpected error text, see error-mask-middleware.ts.
  // Sentry runs inside it, so it reports the original error before the mask replaces it.
  functionMiddleware: [errorMaskMiddleware, sentryGlobalFunctionMiddleware],
}));
