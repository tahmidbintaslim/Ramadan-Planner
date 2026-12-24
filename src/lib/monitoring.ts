// Browser monitoring: Sentry (errors) and Microsoft Clarity (heatmaps, session recordings). Each is off unless its
// build-time variable is set (VITE_SENTRY_DSN, VITE_CLARITY_PROJECT_ID); unset, the import is dropped from the
// bundle. Both load as their own chunks after start-up. CSP hosts are in vercel.json.
// Clarity records only the public marketing pages: the planner (journal, duas, prayer logs) is personal and
// religious data, so recording stops for the rest of the visit once the visitor goes anywhere else.
// Clarity sets cookies, so it loads only after the visitor allows it (src/lib/consent.ts). Sentry sets none.
import type { AnyRouter } from "@tanstack/react-router";
import { getConsentState, subscribeConsent } from "./consent";

const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN as string | undefined;
const CLARITY_ID = import.meta.env.VITE_CLARITY_PROJECT_ID as string | undefined;
const CLARITY_PAGES = new Set(["/", "/features", "/pricing", "/contact", "/privacy"]);

export function isClarityPage(pathname: string): boolean {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return CLARITY_PAGES.has(path);
}

type ClarityCall = (cmd: string, value?: unknown) => void;
const clarity: ClarityCall = (cmd, value) => (window as unknown as { clarity?: ClarityCall }).clarity?.(cmd, value);

let clarityOn = false;

export function startBrowserMonitoring(router: AnyRouter): void {
  if (SENTRY_DSN) void import("./sentry-client").then((m) => m.initSentry(router, SENTRY_DSN));
  if (CLARITY_ID && import.meta.env.PROD) {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1));
    idle(() => void loadClarity(CLARITY_ID));
    subscribeConsent(() => {
      if (getConsentState() === "granted") return void loadClarity(CLARITY_ID);
      clarity("consent", false); // erases its cookies
      stopClarity();
      clearClarityCookies();
    });
    router.subscribe("onResolved", ({ toLocation }) => {
      if (!isClarityPage(toLocation.pathname)) stopClarity();
    });
  }
}

function stopClarity(): void {
  if (!clarityOn) return;
  clarity("stop");
  clarityOn = false;
}

/** Cookies from an earlier visit, when Clarity itself is not loaded to erase them. */
function clearClarityCookies(): void {
  const labels = window.location.hostname.split(".");
  const domains = labels.map((_, i) => labels.slice(i).join("."));
  for (const name of ["_clck", "_clsk"]) {
    document.cookie = `${name}=; Max-Age=0; path=/`;
    for (const domain of domains) document.cookie = `${name}=; Max-Age=0; path=/; domain=${domain}`;
  }
}

const mayRecord = () => getConsentState() === "granted" && isClarityPage(window.location.pathname);

async function loadClarity(id: string): Promise<void> {
  if (clarityOn || !mayRecord()) return;
  const { default: Clarity } = await import("@microsoft/clarity");
  // The visitor may have left or changed their mind while the chunk loaded.
  if (clarityOn || !mayRecord()) return;
  Clarity.init(id);
  // Recording and its first-party cookies only; never advertising cookies.
  Clarity.consentV2({ ad_Storage: "denied", analytics_Storage: "granted" });
  clarityOn = true;
}
