// Loaded lazily by src/lib/monitoring.ts. Named imports (not a namespace import) let the bundler keep Sentry's
// browser SDK in this chunk instead of the entry chunk, which statically imports the package via src/start.ts.
import { init, tanstackRouterBrowserTracingIntegration } from "@sentry/tanstackstart-react";
import type { AnyRouter } from "@tanstack/react-router";

export function initSentry(router: AnyRouter, dsn: string): void {
  init({
    dsn,
    environment: import.meta.env.MODE,
    tracesSampleRate: 0.1,
    // SDK v11 collects everything unless told otherwise; keep events to the error and its stack.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
    },
    integrations: [tanstackRouterBrowserTracingIntegration(router)],
  });
}
