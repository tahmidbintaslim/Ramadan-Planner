// Browser monitoring: Sentry (errors) and Microsoft Clarity (heatmaps, session recordings). Each is off unless its
// build-time variable is set (VITE_SENTRY_DSN, VITE_CLARITY_PROJECT_ID); unset, the import is dropped from the
// bundle. Both load as their own chunks after start-up. CSP hosts are in vercel.json.
// Clarity records only the public marketing pages: the planner (journal, duas, prayer logs) is personal and
// religious data, so recording stops for the rest of the visit once the visitor goes anywhere else.
import type { AnyRouter } from "@tanstack/react-router";

const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN as string | undefined;
const CLARITY_ID = import.meta.env.VITE_CLARITY_PROJECT_ID as string | undefined;
const CLARITY_PAGES = new Set(["/", "/features", "/pricing", "/contact", "/privacy"]);

export function isClarityPage(pathname: string): boolean {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return CLARITY_PAGES.has(path);
}

let clarityOn = false;

export function startBrowserMonitoring(router: AnyRouter): void {
  if (SENTRY_DSN) void import("./sentry-client").then((m) => m.initSentry(router, SENTRY_DSN));
  if (CLARITY_ID && import.meta.env.PROD) {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1));
    idle(() => void loadClarity(CLARITY_ID));
    router.subscribe("onResolved", ({ toLocation }) => {
      if (!clarityOn || isClarityPage(toLocation.pathname)) return;
      (window as unknown as { clarity?: (cmd: string) => void }).clarity?.("stop");
      clarityOn = false;
    });
  }
}

async function loadClarity(id: string): Promise<void> {
  if (!isClarityPage(window.location.pathname)) return;
  const { default: Clarity } = await import("@microsoft/clarity");
  Clarity.init(id);
  clarityOn = true;
}
