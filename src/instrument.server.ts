// Sentry on the server. The sentryTanstackStart Vite plugin (vite.config.ts) bundles this file into the Nitro build
// and loads it when the server starts. Off unless SENTRY_DSN is set.
import * as Sentry from "@sentry/tanstackstart-react";

const dsn = process.env.SENTRY_DSN;
if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.VERCEL_ENV || process.env.NODE_ENV,
    tracesSampleRate: 0.1,
    // SDK v11 collects bodies, headers, cookies, user info and query data by default. Planner data (journal,
    // duas, prayer logs) is personal and religious, so keep events to the error, its stack and the route.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
      genAI: { inputs: false, outputs: false },
    },
    // console.warn/error (e.g. the error-mask middleware's log) as Sentry Logs.
    integrations: [Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] })],
  });
}
